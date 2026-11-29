import assert from "node:assert/strict";
import { test } from "node:test";
import expander from "../protocols/io-expander/io-expander.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

const read = (bus, options = {}) => decodeOn(expander, i2c, bus, 1_000_000, { options });

test("a PCF8574 set and read, and a PCF8574A's address", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x20, false, [0x0f]);
  i2cTransfer(bus, 0x3f, true, [0xf1]);
  const result = read(bus);
  assert.deepEqual(texts(result, "pins"), ["set P7-P0 00001111", "read P7-P0 11110001"]);
});

test("an MCP23017: directions and pull-ups written, then its pins read", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x20, false, [0x00, 0x00, 0xff]);
  i2cTransfer(bus, 0x20, false, [0x0d, 0xff]);
  i2cTransfer(bus, 0x20, false, [0x14, 0xa5]);
  i2cTransfer(bus, 0x20, false, [0x13], { stop: false });
  i2cTransfer(bus, 0x20, true, [0x7f]);
  const result = read(bus, { chip: "MCP23017" });
  assert.deepEqual(texts(result, "registers"), [
    "IODIRA ← 0x00: all outputs",
    "IODIRB ← 0xFF: all inputs",
    "GPPUB ← 0xFF: pins 11111111",
    "OLATA ← 0xA5: pins 10100101",
    "GPIOB = 0x7F: pins 01111111",
  ]);
  assert.deepEqual(texts(result, "pins"), ["OLATA 10100101", "GPIOB 01111111"]);
  assert.deepEqual(texts(result, "errors"), []);
});
