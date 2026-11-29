import assert from "node:assert/strict";
import { test } from "node:test";
import ps2 from "../protocols/ps2/ps2.js";
import { Bus, decode, texts } from "./helpers.mjs";

// At 1 MHz: a 12 kHz clock, 40 µs low and high.
const parity = (value) => {
  let ones = 0;
  for (let bit = 0; bit < 8; bit++) ones += (value >> bit) & 1;
  return ones % 2 === 0 ? 1 : 0;
};

/** A byte from the device: DATA set while CLK is high, read as it falls. */
function device(bus, value, { spoil = false } = {}) {
  const bits = [0, ...[0, 1, 2, 3, 4, 5, 6, 7].map((bit) => (value >> bit) & 1), parity(value) ^ (spoil ? 1 : 0), 1];
  for (const bit of bits) bus.hold(20, { data: bit }).hold(40, { clk: 0 }).hold(20, { clk: 1 });
  return bus.hold(20, { data: 1 }).hold(500);
}

/** A byte from the host: CLK held low, DATA low, then the device clocks it in, reading as CLK rises, and ACKs. */
function host(bus, value) {
  bus.hold(120, { clk: 0 }).hold(10, { data: 0 }).hold(40, { clk: 1 });
  const bits = [...[0, 1, 2, 3, 4, 5, 6, 7].map((bit) => (value >> bit) & 1), parity(value), 1];
  for (const bit of bits) bus.hold(40, { clk: 0 }).hold(5, { data: bit }).hold(35, { clk: 1 });
  // The device's ACK: DATA low through one more clock.
  return bus.hold(10, { data: 0 }).hold(40, { clk: 0 }).hold(40, { clk: 1 }).hold(10, { data: 1 }).hold(500);
}

test("a keyboard: self-test, a key pressed and released, an extended key, and the host's LEDs command", () => {
  const bus = new Bus({ clk: 1, data: 1 }).hold(200);
  device(bus, 0xaa);
  device(bus, 0x1c);
  device(bus, 0xf0);
  device(bus, 0x1c);
  device(bus, 0xe0);
  device(bus, 0x75);
  host(bus, 0xed);
  device(bus, 0xfa);
  device(bus, 0x29, { spoil: true });
  const result = decode(ps2, bus, 1_000_000);
  assert.deepEqual(texts(result, "keys"), ["A pressed", "A released", "Up pressed", "Space pressed"]);
  assert.deepEqual(texts(result, "bytes"), [
    "0xAA Self-test passed",
    "0x1C",
    "0xF0 release",
    "0x1C",
    "0xE0 extended",
    "0x75",
    "host 0xED Set LEDs",
    "0xFA ACK",
    "0x29",
  ]);
  assert.deepEqual(texts(result, "errors"), ["parity wrong"]);
});

test("a mouse's movement packet", () => {
  const bus = new Bus({ clk: 1, data: 1 }).hold(200);
  device(bus, 0x09 | 0x20);
  device(bus, 5);
  device(bus, 0xfe);
  const result = decode(ps2, bus, 1_000_000, { device: "mouse" });
  assert.deepEqual(texts(result, "keys"), ["x +5, y -2, left"]);
});
