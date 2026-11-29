import assert from "node:assert/strict";
import { test } from "node:test";
import smbus from "../protocols/smbus/smbus.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

function crc8(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}
const read = (bus, options = {}) => decodeOn(smbus, i2c, bus, 1_000_000, { options });

test("PMBus: VOUT_MODE, READ_VOUT in LINEAR16, READ_IOUT in LINEAR11 with its PEC, and MFR_ID", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x40, false, [0x20], { stop: false });
  i2cTransfer(bus, 0x40, true, [0x17]);
  // 0x17: exponent -9; 6144 / 512 = 12 V.
  i2cTransfer(bus, 0x40, false, [0x8b], { stop: false });
  i2cTransfer(bus, 0x40, true, [0x00, 0x18]);
  // LINEAR11: exponent -2, mantissa 10: 2.5 A; then its PEC.
  const iout = [0x0a, 0xf0];
  const pec = crc8([0x80, 0x8c, 0x81, ...iout]);
  i2cTransfer(bus, 0x40, false, [0x8c], { stop: false });
  i2cTransfer(bus, 0x40, true, [...iout, pec]);
  i2cTransfer(bus, 0x40, false, [0x99], { stop: false });
  i2cTransfer(bus, 0x40, true, [3, 0x41, 0x43, 0x4d]);
  const result = read(bus, { commands: "PMBus" });
  assert.deepEqual(texts(result, "transactions"), [
    "Read byte VOUT_MODE = 0x17",
    "Read word READ_VOUT = 0x1800",
    "Read word READ_IOUT = 0xF00A",
    "Block read MFR_ID: 3 bytes",
  ]);
  assert.deepEqual(texts(result, "values"), ["LINEAR, exponent -9", "12.000 V", "2.500 A", "PEC right", "'ACM'"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a Smart Battery's voltage and charge, a send byte, and a PEC that is wrong", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x0b, false, [0x09], { stop: false });
  i2cTransfer(bus, 0x0b, true, [0x68, 0x2e]);
  i2cTransfer(bus, 0x0b, false, [0x0d], { stop: false });
  i2cTransfer(bus, 0x0b, true, [0x55, 0x00]);
  i2cTransfer(bus, 0x0b, false, [0x03]);
  i2cTransfer(bus, 0x0b, false, [0x01, 0x34, 0x12, 0x00]);
  const result = read(bus, { commands: "Smart Battery", pec: "on" });
  assert.deepEqual(texts(result, "transactions").slice(0, 2), ["Read byte Voltage = 0x68", "Read byte RelativeStateOfCharge = 0x55"]);
  const plain = read(bus, { commands: "Smart Battery", pec: "off" });
  assert.deepEqual(texts(plain, "values").slice(0, 2), ["11880 mV", "85 %"]);
  assert.ok(texts(plain, "transactions").includes("Send byte: BatteryMode"));
  assert.ok(texts(result, "errors").length >= 1);
});
