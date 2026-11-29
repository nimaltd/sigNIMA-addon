import assert from "node:assert/strict";
import { test } from "node:test";
import mpu from "../protocols/mpu6050/mpu6050.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

const read = (bus) => decodeOn(mpu, i2c, bus, 1_000_000);
const be16 = (value) => [(value >> 8) & 0xff, value & 0xff];

test("WHO_AM_I, waking it, full scales, and a burst of samples", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x68, false, [0x75], { stop: false });
  i2cTransfer(bus, 0x68, true, [0x68]);
  i2cTransfer(bus, 0x68, false, [0x6b, 0x00]);
  i2cTransfer(bus, 0x68, false, [0x1b, 0x08, 0x10]);
  i2cTransfer(bus, 0x68, false, [0x3b], { stop: false });
  // 1 g on Z at ±8 g is 4096; 0 °C on an MPU-6050 is -12420; 65.5 counts are 1 °/s at ±500.
  i2cTransfer(bus, 0x68, true, [...be16(0), ...be16(-2048 & 0xffff), ...be16(4096), ...be16(-12420 & 0xffff), ...be16(655), ...be16(0), ...be16(-131 & 0xffff)]);
  const result = read(bus);
  assert.deepEqual(texts(result, "registers"), [
    "WHO_AM_I = 0x68: MPU-6050",
    "PWR_MGMT_1 ← 0x00: awake, internal clock",
    "GYRO_CONFIG ← 0x08: gyro ±500 °/s",
    "ACCEL_CONFIG ← 0x10: accel ±8 g",
    "ACCEL_XOUT_H to GYRO_ZOUT_L: 14 bytes",
  ]);
  assert.deepEqual(texts(result, "motion"), ["accel 0.000, -0.500, 1.000 g, 0.0 °C, gyro 10.0, 0.0, -2.0 °/s"]);
  assert.deepEqual(texts(result, "errors"), []);
});
