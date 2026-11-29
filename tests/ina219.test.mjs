import assert from "node:assert/strict";
import { test } from "node:test";
import ina from "../protocols/ina219/ina219.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

const read = (bus, options = {}) => decodeOn(ina, i2c, bus, 1_000_000, { options });

test("an INA219: configured, calibrated, then shunt, bus, current and power read", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x40, false, [0x00, 0x39, 0x9f]);
  // 4096 with 0.1 Ω: 100 µA a count.
  i2cTransfer(bus, 0x40, false, [0x05, 0x10, 0x00]);
  i2cTransfer(bus, 0x40, false, [0x01], { stop: false });
  i2cTransfer(bus, 0x40, true, [0x03, 0xe8]);
  i2cTransfer(bus, 0x40, false, [0x02], { stop: false });
  i2cTransfer(bus, 0x40, true, [0x5d, 0xc2]);
  i2cTransfer(bus, 0x40, false, [0x04], { stop: false });
  i2cTransfer(bus, 0x40, true, [0x03, 0xe8]);
  i2cTransfer(bus, 0x40, false, [0x03], { stop: false });
  i2cTransfer(bus, 0x40, true, [0x00, 0xfa]);
  const result = read(bus);
  assert.deepEqual(texts(result, "registers").slice(0, 2), [
    "configuration ← 0x399F: bus 32 V, shunt ±320 mV, mode 7",
    "calibration ← 0x1000: current LSB 100.0 µA",
  ]);
  assert.deepEqual(texts(result, "values"), [
    "shunt voltage: 10.0 mV, 100.0 mA through 0.1 Ω",
    "bus voltage: 12.000 V, ready",
    "current: 100.0 mA",
    "power: 500.0 mW",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("an INA226's bus voltage and maker, and a read with no register", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x45, true, [0x00, 0x00]);
  i2cTransfer(bus, 0x45, false, [0x02], { stop: false });
  i2cTransfer(bus, 0x45, true, [0x0f, 0xa0]);
  i2cTransfer(bus, 0x45, false, [0xfe], { stop: false });
  i2cTransfer(bus, 0x45, true, [0x54, 0x49]);
  const result = read(bus, { chip: "INA226" });
  assert.deepEqual(texts(result, "values"), ["bus voltage: 5.000 V", "TI"]);
  assert.deepEqual(texts(result, "errors"), ["a read with no register written before it"]);
});
