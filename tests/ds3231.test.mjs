import assert from "node:assert/strict";
import { test } from "node:test";
import rtc from "../protocols/ds3231/ds3231.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

const read = (bus, options = {}) => decodeOn(rtc, i2c, bus, 1_000_000, { options });

test("the time set, then read back with the temperature", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x68, false, [0x00, 0x56, 0x37, 0x21, 0x01, 0x29, 0x11, 0x26]);
  i2cTransfer(bus, 0x68, false, [0x00], { stop: false });
  i2cTransfer(bus, 0x68, true, [0x58, 0x37, 0x21, 0x01, 0x29, 0x11, 0x26]);
  i2cTransfer(bus, 0x68, false, [0x0e], { stop: false });
  i2cTransfer(bus, 0x68, true, [0x1c, 0x88, 0x00, 0x19, 0x40]);
  const result = read(bus);
  assert.deepEqual(texts(result, "time"), ["Set to 2026-11-29 Sun 21:37:56", "2026-11-29 Sun 21:37:58", "25.25 °C"]);
  assert.deepEqual(texts(result, "registers"), [
    "control = 0x1C: INT",
    "status = 0x88: oscillator stopped, 32 kHz on",
    "aging = 0x00: aging 0",
    "temperature MSB = 0x19",
    "temperature LSB = 0x40",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a DS1307 in 12-hour mode with its clock halted", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x68, false, [0x00], { stop: false });
  i2cTransfer(bus, 0x68, true, [0x80, 0x15, 0x69, 0x03, 0x01, 0x02, 0x24, 0x10]);
  const result = read(bus, { chip: "DS1307" });
  assert.deepEqual(texts(result, "time"), ["2024-02-01 Tue 09:15:00 PM, clock halted"]);
  assert.deepEqual(texts(result, "registers"), ["control = 0x10: SQW 1 Hz"]);
});
