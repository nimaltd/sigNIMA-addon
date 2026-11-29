import assert from "node:assert/strict";
import { test } from "node:test";
import ads from "../protocols/ads1115/ads1115.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

const read = (bus, options = {}) => decodeOn(ads, i2c, bus, 1_000_000, { options });

test("a single-shot conversion on AIN0 at ±4.096 V, waited for and read", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x48, false, [0x01, 0xc3, 0x83]);
  i2cTransfer(bus, 0x48, true, [0x43, 0x83]);
  i2cTransfer(bus, 0x48, true, [0xc3, 0x83]);
  i2cTransfer(bus, 0x48, false, [0x00], { stop: false });
  i2cTransfer(bus, 0x48, true, [0x40, 0x00]);
  const result = read(bus);
  assert.deepEqual(texts(result, "registers"), [
    "config ← 0xC383: start, AIN0, ±4.096 V, single-shot, 128 SPS",
    "config = 0x4383: AIN0, ±4.096 V, single-shot, 128 SPS, converting",
    "config = 0xC383: AIN0, ±4.096 V, single-shot, 128 SPS, idle",
    "conversion = 0x4000",
  ]);
  assert.deepEqual(texts(result, "values"), ["AIN0: 2.0480 V"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("an ADS1015's 12-bit result, negative, at the default range", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x49, false, [0x00], { stop: false });
  i2cTransfer(bus, 0x49, true, [0xf0, 0x00]);
  const result = read(bus, { chip: "ADS1015" });
  assert.deepEqual(texts(result, "values"), ["input: -0.2560 V (at ±2.048 V, the default)"]);
});
