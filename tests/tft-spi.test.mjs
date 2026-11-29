import assert from "node:assert/strict";
import { test } from "node:test";
import tft from "../protocols/tft-spi/tft-spi.js";
import spi from "../protocols/spi/spi.js";
import { decodeOn, spiBus, spiSelect, texts } from "./helpers.mjs";

const cmd = (code) => ({ mosi: code, dc: 0 });
const data = (...bytes) => bytes.map((byte) => ({ mosi: byte, dc: 1 }));
const read = (bus) => decodeOn(tft, spi, bus, 1_000_000, { pins: ["dc"] });

test("set up, a window and pixels written, with CS low throughout", () => {
  const bus = spiBus({ dc: 1 });
  spiSelect(bus, [
    cmd(0x01),
    cmd(0x11),
    cmd(0x3a),
    ...data(0x55),
    cmd(0x36),
    ...data(0x48),
    cmd(0x2a),
    ...data(0x00, 0x00, 0x00, 0xef),
    cmd(0x2b),
    ...data(0x00, 0x10, 0x01, 0x3f),
    cmd(0x2c),
    ...data(0xf8, 0x00, 0x07, 0xe0),
    cmd(0x29),
  ]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), [
    "SWRESET",
    "SLPOUT",
    "COLMOD: 16 bits a pixel",
    "MADCTL: MX BGR",
    "CASET: columns 0 to 239",
    "RASET: rows 16 to 319",
    "RAMWR: 2 pixels",
    "DISPON",
  ]);
  assert.deepEqual(texts(result, "pixels"), ["0xF800", "0x07E0"]);
  assert.deepEqual(texts(result, "parameters"), ["0x55", "0x48", "0x00 0x00 0x00 0xEF", "0x00 0x10 0x01 0x3F"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("18-bit pixels, CS raised between bytes, and data with no command", () => {
  const bus = spiBus({ dc: 1 });
  spiSelect(bus, data(0x12));
  spiSelect(bus, [cmd(0x3a)]);
  spiSelect(bus, data(0x66));
  spiSelect(bus, [cmd(0x2c)]);
  spiSelect(bus, data(0xfc, 0x00, 0x00));
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), ["COLMOD: 18 bits a pixel", "RAMWR: 1 pixel"]);
  assert.deepEqual(texts(result, "pixels"), ["#FC0000"]);
  assert.deepEqual(texts(result, "errors"), ["data with no command before it"]);
});
