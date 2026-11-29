import assert from "node:assert/strict";
import { test } from "node:test";
import dmx from "../protocols/dmx512/dmx512.js";
import { Bus, decode, texts, uartBytes } from "./helpers.mjs";

// At 1 MHz: 4 samples a bit at 250 kbaud.
function packet(bus, slots, { breakUs = 176, mab = 12 } = {}) {
  bus.hold(breakUs, { rx: 0 }).hold(mab, { rx: 1 });
  uartBytes(bus, "rx", [0x00, ...slots], { bit: 4, stop: 2 });
  return bus.hold(200);
}

test("two packets of dimmer data, and a MAB too short", () => {
  const bus = new Bus({ rx: 1 }).hold(100);
  packet(bus, [255, 0, 128]);
  packet(bus, [10, 20], { mab: 4 });
  const result = decode(dmx, bus, 1_000_000);
  assert.deepEqual(texts(result, "packets"), ["Break 176 µs, MAB 12.0 µs", "Break 176 µs, MAB 4.0 µs"]);
  assert.deepEqual(texts(result, "slots"), ["start code 0x00: dimmer data", "1: 255", "2: 0", "3: 128", "start code 0x00: dimmer data", "1: 10", "2: 20"]);
  assert.deepEqual(texts(result, "errors"), ["MAB of 4.0 µs: 8 µs at least"]);
});
