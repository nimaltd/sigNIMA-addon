import assert from "node:assert/strict";
import { test } from "node:test";
import mdio from "../protocols/mdio/mdio.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** A frame: a preamble of ones, then each bit set while MDC is low and read as it rises. */
function frame(bus, bits) {
  const all = [...Array(32).fill(1), ...bits];
  for (const bit of all) bus.hold(4, { mdc: 0, mdio: bit }).hold(4, { mdc: 1 });
  return bus.hold(4, { mdc: 0, mdio: 1 }).hold(40);
}
const field = (value, count) => [...Array(count)].map((_, index) => (value >> (count - 1 - index)) & 1);
const c22 = (read, phy, register, data, ta = read ? [1, 0] : [1, 0]) => [0, 1, ...(read ? [1, 0] : [0, 1]), ...field(phy, 5), ...field(register, 5), ...ta, ...field(data, 16)];

test("clause 22: a write to BMCR, a read of BMSR, and a read nobody answered", () => {
  const bus = new Bus({ mdc: 0, mdio: 1 }).hold(20);
  frame(bus, c22(false, 1, 0, 0x1200));
  frame(bus, c22(true, 1, 1, 0x796d, [1, 0]));
  frame(bus, c22(true, 7, 2, 0xffff, [1, 1]));
  const result = decode(mdio, bus, 1_000_000);
  assert.deepEqual(texts(result, "frames"), [
    "Write PHY 1 BMCR ← 0x1200: auto-negotiation, restart auto-negotiation",
    "Read PHY 1 BMSR = 0x796D: link up, auto-negotiation done",
    "Read PHY 7 PHYID1: no answer",
  ]);
  assert.deepEqual(texts(result, "errors"), ["no PHY answered at address 7"]);
});

test("clause 45: an address frame, then a read", () => {
  const bus = new Bus({ mdc: 0, mdio: 1 }).hold(20);
  frame(bus, [0, 0, 0, 0, ...field(2, 5), ...field(1, 5), 1, 0, ...field(0x0007, 16)]);
  frame(bus, [0, 0, 1, 1, ...field(2, 5), ...field(1, 5), 1, 0, ...field(0x8000, 16)]);
  const result = decode(mdio, bus, 1_000_000);
  assert.deepEqual(texts(result, "frames"), ["Address port 2 MMD 1 register 0x0007", "Read port 2 MMD 1 = 0x8000"]);
});
