import assert from "node:assert/strict";
import { test } from "node:test";
import sht from "../protocols/sht3x/sht3x.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

function crc8(bytes) {
  let crc = 0xff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x80 ? ((crc << 1) ^ 0x31) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}
const word = (value) => [value >> 8, value & 0xff, crc8([value >> 8, value & 0xff])];
const read = (bus, options = {}) => decodeOn(sht, i2c, bus, 1_000_000, { options });

test("an SHT31: a single shot and its result, with the CRC checked", () => {
  // Sensirion's own example: 0xBEEF has the CRC 0x92.
  assert.equal(crc8([0xbe, 0xef]), 0x92);
  const bus = i2cBus();
  i2cTransfer(bus, 0x44, false, [0x24, 0x00]);
  i2cTransfer(bus, 0x44, true, [...word(0x6666), ...word(0x8000)]);
  i2cTransfer(bus, 0x44, false, [0xf3, 0x2d]);
  i2cTransfer(bus, 0x44, true, [...word(0x8010)]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), ["measure, high repeatability", "read status"]);
  assert.deepEqual(texts(result, "values"), ["25.00 °C, 50.0 %RH", "status 0x8010: alert, reset seen"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("an SHT40: one-byte commands, and a word with a wrong CRC", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x44, false, [0xfd]);
  i2cTransfer(bus, 0x44, true, [...word(0x6666), 0x80, 0x00, 0x00]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), ["measure, high precision"]);
  assert.deepEqual(texts(result, "values"), ["25.00 °C, 56.5 %RH"]);
  assert.deepEqual(texts(result, "errors"), [`CRC 0x00, not 0x${crc8([0x80, 0]).toString(16).toUpperCase()}`]);
});
