import assert from "node:assert/strict";
import { test } from "node:test";
import i2c from "../protocols/i2c/i2c.js";
import { decode, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

test("a write, a random read with a repeated start, and no error from the clock each stop and start has", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x50, false, [0x01, 0x02]);
  i2cTransfer(bus, 0x50, false, [0x01], { stop: false });
  i2cTransfer(bus, 0x50, true, [0xaa]);
  const result = decode(i2c, bus, 1_000_000);
  assert.deepEqual(texts(result, "control"), ["Start", "Stop", "Start", "Repeated start", "Stop"]);
  assert.deepEqual(texts(result, "address"), ["Write 0x50", "Write 0x50", "Read 0x50"]);
  assert.deepEqual(texts(result, "data"), ["0x01", "0x02", "0x01", "0xAA"]);
  assert.deepEqual(texts(result, "ack"), ["ACK", "ACK", "ACK", "ACK", "ACK", "ACK", "NACK"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a byte cut short by a stop is said to be", () => {
  const bus = i2cBus();
  bus.hold(5, { sda: 0 }).hold(5, { scl: 0 });
  for (const bit of [1, 0, 1, 0]) bus.hold(3, { sda: bit }).hold(5, { scl: 1 }).hold(2, { scl: 0 });
  bus.hold(3, { sda: 0 }).hold(3, { scl: 1 }).hold(5, { sda: 1 });
  const result = decode(i2c, bus, 1_000_000);
  assert.deepEqual(texts(result, "errors"), ["4 bits, then a stop"]);
});
