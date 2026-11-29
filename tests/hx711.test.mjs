import assert from "node:assert/strict";
import { test } from "node:test";
import hx711 from "../protocols/hx711/hx711.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** A reading: DOUT low for ready, then 24 bits set as PD_SCK rises and read as it falls, then the extra pulses. */
function reading(bus, value, pulses = 25, { ready = true } = {}) {
  if (ready) bus.hold(20, { dout: 0 });
  for (let index = 0; index < pulses; index++) {
    const bit = index < 24 ? (value >> (23 - index)) & 1 : 1;
    bus.hold(1, { sck: 1 }).hold(1, { dout: bit }).hold(1).hold(2, { sck: 0 });
  }
  return bus.hold(1, { dout: 1 }).hold(500);
}

test("readings, the gain each chooses, a weight, power down, and a read too early", () => {
  // At 1 MHz: 3 µs high, 2 µs low.
  const bus = new Bus({ sck: 0, dout: 1 }).hold(100);
  reading(bus, 100_000, 25);
  reading(bus, -50_000 & 0xffffff, 26);
  reading(bus, 0, 27);
  bus.hold(100, { sck: 1 }).hold(100, { sck: 0 });
  reading(bus, 1, 25, { ready: false });
  const result = decode(hx711, bus, 1_000_000, { offset: 0, scale: 100, unit: "g" });
  assert.deepEqual(texts(result, "readings"), [
    "100000, 1000.00 g; next: A at gain 128",
    "-50000, -500.00 g; next: B at gain 32",
    "0, 0.00 g; next: A at gain 64",
    "Power down",
    "1, 0.01 g; next: A at gain 128",
  ]);
  assert.deepEqual(texts(result, "errors"), ["read before DOUT said the conversion was ready"]);
});

test("a reading, then PD_SCK held high at once for power-down: the reading is still read", () => {
  const bus = new Bus({ sck: 0, dout: 1 }).hold(100);
  bus.hold(20, { dout: 0 });
  for (let index = 0; index < 25; index++) {
    const bit = index < 24 ? (1234 >> (23 - index)) & 1 : 1;
    bus.hold(1, { sck: 1 }).hold(1, { dout: bit }).hold(1).hold(2, { sck: 0 });
  }
  bus.hold(1, { dout: 1, sck: 1 }).hold(200).hold(50, { sck: 0 });
  const result = decode(hx711, bus, 1_000_000);
  assert.deepEqual(texts(result, "readings"), ["1234; next: A at gain 128", "Power down"]);
  assert.deepEqual(texts(result, "errors"), []);
});
