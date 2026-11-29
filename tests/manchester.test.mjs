import assert from "node:assert/strict";
import { test } from "node:test";
import manchester from "../protocols/manchester/manchester.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** Bytes, MSB first, as IEEE 802.3 Manchester at 10 kbit/s and a million samples a second: a 1 rises in its middle. */
function frame(bus, values) {
  for (const value of values) {
    for (let bit = 7; bit >= 0; bit--) {
      const one = (value >> bit) & 1;
      bus.hold(50, { data: one ? 0 : 1 }).hold(50, { data: one ? 1 : 0 });
    }
  }
  bus.hold(500, { data: 0 });
}

test("Manchester reads words, the middles found from two changes a bit apart", () => {
  const bus = new Bus({ data: 0 }).hold(300);
  frame(bus, [0xa5, 0x3c]);
  // A frame that starts with two 0s: its first change is between bits, not a middle.
  frame(bus, [0x3c, 0x0f]);
  const result = decode(manchester, bus, 1_000_000);
  assert.deepEqual(texts(result, "words"), ["0xA5", "0x3C", "0x3C", "0x0F"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("G. E. Thomas reads the same changes the other way round", () => {
  const bus = new Bus({ data: 0 }).hold(300);
  frame(bus, [0xa5]);
  const result = decode(manchester, bus, 1_000_000, { convention: "0 (G. E. Thomas)" });
  assert.deepEqual(texts(result, "words"), ["0x5A"]);
});
