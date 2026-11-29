import assert from "node:assert/strict";
import { test } from "node:test";
import oled from "../protocols/ssd1306/ssd1306.js";
import i2c from "../protocols/i2c/i2c.js";
import { decodeOn, i2cBus, i2cTransfer, texts } from "./helpers.mjs";

const read = (bus) => decodeOn(oled, i2c, bus, 1_000_000);

test("set up with a command stream, and data placed by page and column", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x3c, false, [0x00, 0xae, 0xa8, 0x3f, 0x8d, 0x14, 0x20, 0x00, 0x21, 0x00, 0x7f, 0x22, 0x00, 0x07, 0xaf]);
  i2cTransfer(bus, 0x3c, false, [0x40, 0xff, 0x81, 0x81, 0xff]);
  i2cTransfer(bus, 0x3c, false, [0x80, 0xb2, 0x80, 0x10, 0x80, 0x04, 0x40, 0x7e]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), [
    "display off",
    "multiplex 64 lines",
    "charge pump on",
    "addressing: horizontal",
    "columns 0 to 127",
    "pages 0 to 7",
    "display on",
    "page 2",
    "column high nibble 0",
    "column low nibble 4",
  ]);
  assert.deepEqual(texts(result, "data"), ["4 bytes from page 0, column 0", "1 byte from page 2, column 4"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a command cut short, and another address left out", () => {
  const bus = i2cBus();
  i2cTransfer(bus, 0x3c, false, [0x00, 0x81]);
  i2cTransfer(bus, 0x68, false, [0x00, 0xae]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), ["contrast 0"]);
  assert.deepEqual(texts(result, "errors"), ["0x81 takes 1 parameter, and 0 came"]);
});
