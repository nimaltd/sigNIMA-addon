import assert from "node:assert/strict";
import { test } from "node:test";
import max from "../protocols/max7219/max7219.js";
import spi from "../protocols/spi/spi.js";
import { decodeOn, spiBus, spiSelect, texts } from "./helpers.mjs";

const read = (bus) => decodeOn(max, spi, bus, 1_000_000);

test("one chip: set up, then digits in Code B", () => {
  const bus = spiBus();
  spiSelect(bus, [0x0c, 0x01]);
  spiSelect(bus, [0x09, 0xff]);
  spiSelect(bus, [0x0a, 0x08]);
  spiSelect(bus, [0x0b, 0x07]);
  spiSelect(bus, [0x01, 0x04]);
  spiSelect(bus, [0x02, 0x82]);
  const result = read(bus);
  assert.deepEqual(texts(result, "registers"), [
    "shutdown ← off: normal operation",
    "decode mode ← Code B on all digits",
    "intensity ← 8 (17/32)",
    "scan limit ← digits 0 to 7",
    "digit 0 ← '4'",
    "digit 1 ← '2' with DP",
  ]);
  assert.deepEqual(texts(result, "digits"), ["4", "2."]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("two chips in a chain, segments without decoding, and an odd byte", () => {
  const bus = spiBus();
  spiSelect(bus, [0x01, 0x3c, 0x01, 0x81]);
  spiSelect(bus, [0x0f, 0x01, 0x05]);
  const result = read(bus);
  assert.deepEqual(texts(result, "registers"), [
    "chip 2: digit 0 ← segments 00111100",
    "chip 1: digit 0 ← segments 10000001",
    "display test on",
  ]);
  assert.deepEqual(texts(result, "errors"), ["3 bytes: each chip takes 2"]);
});
