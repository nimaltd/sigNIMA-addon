import assert from "node:assert/strict";
import { test } from "node:test";
import wiegand from "../protocols/wiegand/wiegand.js";
import { Bus, decode, texts } from "./helpers.mjs";

// At 100 kHz: 50 µs pulses, 2 ms apart, frames 50 ms apart.
function frame(bus, bits) {
  for (const bit of bits) bus.hold(5, { [bit ? "d1" : "d0"]: 0 }).hold(195, { [bit ? "d1" : "d0"]: 1 });
  return bus.hold(5000);
}
const binary = (value, count) => [...Array(count)].map((_, index) => (value >> (count - 1 - index)) & 1);
function h10301(facility, card) {
  const data = [...binary(facility, 8), ...binary(card, 16)];
  const even = data.slice(0, 12).filter(Boolean).length % 2;
  const odd = 1 - (data.slice(12).filter(Boolean).length % 2);
  return [even, ...data, odd];
}

test("a 26-bit card, a keypad key, and a card with a parity bit wrong", () => {
  const bus = new Bus({ d0: 1, d1: 1 }).hold(1000);
  frame(bus, h10301(123, 45678));
  // An 8-bit key: the key's inverse, then the key, 5.
  frame(bus, [1, 0, 1, 0, 0, 1, 0, 1]);
  const spoiled = h10301(1, 2);
  spoiled[0] ^= 1;
  frame(bus, spoiled);
  const result = decode(wiegand, bus, 100_000);
  assert.deepEqual(texts(result, "frames"), ["26-bit: facility 123, card 45678", "key 5", "26-bit: facility 1, card 2"]);
  assert.deepEqual(texts(result, "errors"), ["a parity bit is wrong"]);
});

test("a frame, then both lines low, as when a reader loses its power: the frame is still read", () => {
  const bus = new Bus({ d0: 1, d1: 1 }).hold(1000);
  for (const bit of h10301(5, 6)) bus.hold(5, { [bit ? "d1" : "d0"]: 0 }).hold(195, { [bit ? "d1" : "d0"]: 1 });
  bus.hold(5000, { d0: 0, d1: 0 });
  const result = decode(wiegand, bus, 100_000);
  assert.deepEqual(texts(result, "frames"), ["26-bit: facility 5, card 6"]);
  assert.deepEqual(texts(result, "errors"), ["D0 and D1 low together"]);
});
