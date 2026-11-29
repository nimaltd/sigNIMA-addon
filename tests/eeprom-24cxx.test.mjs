import assert from "node:assert/strict";
import { test } from "node:test";
import eeprom from "../protocols/eeprom-24cxx/eeprom-24cxx.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

const read = (bus, options = {}) => decodeOn(eeprom, i2c, bus, 1_000_000, { options });

test("a page written, polling while it writes, a random read and a current-address read", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x50, false, [0x01, 0x00, 0x11, 0x22, 0x33]);
  // Polling: the chip says NACK to its address while it writes.
  bus.hold(10, { sda: 1, scl: 1 }).hold(5, { sda: 0 }).hold(5, { scl: 0 });
  for (let bit = 7; bit >= 0; bit--) bus.hold(3, { sda: (0xa0 >> bit) & 1 }).hold(5, { scl: 1 }).hold(2, { scl: 0 });
  bus.hold(3, { sda: 1 }).hold(5, { scl: 1 }).hold(2, { scl: 0 }).hold(3, { sda: 0 }).hold(3, { scl: 1 }).hold(5, { sda: 1 });
  i2cTransfer(bus, 0x50, false, [0x01, 0x00], { stop: false });
  i2cTransfer(bus, 0x50, true, [0x11, 0x22]);
  i2cTransfer(bus, 0x50, true, [0x33]);
  const result = read(bus);
  assert.deepEqual(texts(result, "operations"), [
    "Write 3 bytes at 0x0100",
    "No answer: busy with a write cycle",
    "Read 2 bytes from 0x0100",
    "Read 1 byte from 0x0102",
  ]);
  assert.deepEqual(texts(result, "data"), ["0x11", "0x22", "0x33", "0x11", "0x22", "0x33"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("one address byte, as a 24C02's, learned from a random read; other chips left out", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x50, false, [0x10, 0xab]);
  i2cTransfer(bus, 0x3c, false, [0x00, 0xaf]);
  i2cTransfer(bus, 0x50, false, [0x10], { stop: false });
  i2cTransfer(bus, 0x50, true, [0xab]);
  const result = read(bus);
  assert.deepEqual(texts(result, "operations"), ["Write 1 byte at 0x10", "Read 1 byte from 0x10"]);
});
