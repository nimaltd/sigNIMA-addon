import assert from "node:assert/strict";
import { test } from "node:test";
import bme from "../protocols/bme280/bme280.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

const read = (bus) => decodeOn(bme, i2c, bus, 1_000_000);
const le16 = (value) => [value & 0xff, (value >> 8) & 0xff];

/** Bosch's own example: T1 27504, T2 26435, T3 -1000, P1 36477 ... P9 6000. */
const calibration = [
  ...le16(27504), ...le16(26435), ...le16(-1000 & 0xffff),
  ...le16(36477), ...le16(-10685 & 0xffff), ...le16(3024), ...le16(2855), ...le16(140), ...le16(-7 & 0xffff), ...le16(15500), ...le16(-14600 & 0xffff), ...le16(6000),
];

test("the ID and settings, then a measurement with Bosch's example calibration", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x76, false, [0xd0], { stop: false });
  i2cTransfer(bus, 0x76, true, [0x58]);
  i2cTransfer(bus, 0x76, false, [0x88], { stop: false });
  i2cTransfer(bus, 0x76, true, calibration);
  i2cTransfer(bus, 0x76, false, [0xf4, 0x27, 0xf5, 0xa0]);
  // adc_P 415148 and adc_T 519888, as in the datasheet: 25.08 °C and 1006.53 hPa.
  i2cTransfer(bus, 0x76, false, [0xf7], { stop: false });
  i2cTransfer(bus, 0x76, true, [415148 >> 12, (415148 >> 4) & 0xff, (415148 & 15) << 4, 519888 >> 12, (519888 >> 4) & 0xff, (519888 & 15) << 4]);
  const result = read(bus);
  assert.deepEqual(texts(result, "registers"), [
    "id = 0x58: BMP280",
    "calib00 to calib23: 24 bytes",
    "ctrl_meas ← 0x27: temperature x1, pressure x1, normal mode",
    "config ← 0xA0: standby 1000 ms, filter off",
    "press_msb to temp_xlsb: 6 bytes",
  ]);
  assert.deepEqual(texts(result, "measurements"), ["25.08 °C, 1006.53 hPa"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("humidity with a BME280's calibration, and raw values when there is none", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x77, false, [0xf7], { stop: false });
  i2cTransfer(bus, 0x77, true, [0x65, 0x5a, 0xc0, 0x7e, 0xed, 0x00, 0x6e, 0x8f]);
  i2cTransfer(bus, 0x77, false, [0x88], { stop: false });
  i2cTransfer(bus, 0x77, true, [...calibration, 0x00, 75]);
  i2cTransfer(bus, 0x77, false, [0xe1], { stop: false });
  i2cTransfer(bus, 0x77, true, [...le16(362), 0, 0x13, 0x29, 0x03, 30]);
  i2cTransfer(bus, 0x77, false, [0xf7], { stop: false });
  i2cTransfer(bus, 0x77, true, [0x65, 0x5a, 0xc0, 0x7e, 0xed, 0x00, 0x6e, 0x8f]);
  const result = read(bus);
  const measured = texts(result, "measurements");
  assert.match(measured[0], /^raw T \d+, P \d+, H 28303: no calibration read in this capture$/);
  assert.match(measured[1], /^-?\d+\.\d\d °C, \d+\.\d\d hPa, \d+\.\d %RH$/);
});
