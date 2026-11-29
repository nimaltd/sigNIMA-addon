import assert from "node:assert/strict";
import { test } from "node:test";
import dht from "../protocols/dht/dht.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** A reading as the line carries it, at a million samples a second: the host's start, the answer, 40 bits. */
function reading(bus, bytes, startUs = 1100) {
  bus.hold(startUs, { data: 0 }).hold(30, { data: 1 });
  bus.hold(80, { data: 0 }).hold(80, { data: 1 });
  for (const byte of bytes) {
    for (let bit = 7; bit >= 0; bit--) bus.hold(50, { data: 0 }).hold((byte >> bit) & 1 ? 70 : 27, { data: 1 });
  }
  bus.hold(50, { data: 0 }).hold(2000, { data: 1 });
}

test("DHT22 reads humidity and a temperature below zero", () => {
  // 65.2 %RH, -10.1 °C, and the sum.
  const bytes = [0x02, 0x8c, 0x80, 0x65];
  const bus = new Bus({ data: 1 }).hold(500);
  reading(bus, [...bytes, bytes.reduce((sum, byte) => sum + byte, 0) & 0xff]);
  const result = decode(dht, bus, 1_000_000);
  assert.deepEqual(texts(result, "readings"), ["65.2 %RH, -10.1 °C"]);
  assert.deepEqual(texts(result, "phases"), ["Start", "Answer"]);
  assert.equal(texts(result, "bits").length, 40);
  assert.deepEqual(texts(result, "errors"), []);
});

test("DHT11 reads whole numbers, and says a wrong checksum", () => {
  const bus = new Bus({ data: 1 }).hold(500);
  reading(bus, [45, 0, 23, 4, 72], 20000);
  reading(bus, [45, 0, 23, 4, 0], 20000);
  const result = decode(dht, bus, 1_000_000, { model: "DHT11" });
  assert.deepEqual(texts(result, "readings"), ["45.0 %RH, 23.4 °C", "45.0 %RH, 23.4 °C (checksum wrong)"]);
  assert.deepEqual(texts(result, "errors"), ["Checksum 0x0, not 0x48"]);
});
