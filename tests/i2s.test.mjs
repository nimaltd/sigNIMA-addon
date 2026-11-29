import assert from "node:assert/strict";
import { test } from "node:test";
import i2s from "../protocols/i2s/i2s.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** Words, MSB first, 16 bits each, on a 10-sample clock: data and WS change as SCK falls, read as it rises. */
function stream(words, lead) {
  const bits = [];
  for (const { channel, value } of words) {
    for (let bit = 15; bit >= 0; bit--) bits.push({ channel, bit: (value >> bit) & 1 });
  }
  const bus = new Bus({ sck: 0, ws: 0, sd: 0 }).hold(10);
  bits.forEach((item, index) => {
    // In I2S the word select leads the data by a clock.
    const ws = lead ? (bits[index + 1] ?? item).channel : item.channel;
    bus.hold(5, { sck: 0, ws, sd: item.bit }).hold(5, { sck: 1 });
  });
  return bus.hold(10, { sck: 0 });
}

const words = [
  { channel: 1, value: 0 },
  { channel: 0, value: 0x1234 },
  { channel: 1, value: 0xfffe },
  { channel: 0, value: 0x7fff },
  { channel: 1, value: 0x8000 },
  { channel: 0, value: 0 },
];

test("I2S reads left and right samples, the word select a clock ahead", () => {
  const result = decode(i2s, stream(words, true), 1_000_000);
  assert.deepEqual(texts(result, "left"), ["4660", "32767"]);
  assert.deepEqual(texts(result, "right"), ["-2", "-32768"]);
});

test("left-justified reads them with the word select changing with the MSB", () => {
  const result = decode(i2s, stream(words, false), 1_000_000, { format: "left-justified", show: "hex" });
  assert.deepEqual(texts(result, "left"), ["0x1234", "0x7FFF"]);
  assert.deepEqual(texts(result, "right"), ["0xFFFE", "0x8000"]);
});
