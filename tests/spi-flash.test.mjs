import assert from "node:assert/strict";
import { test } from "node:test";
import flash from "../protocols/spi-flash/spi-flash.js";
import spi from "../protocols/spi/spi.js";
import { decodeOn, spiBus, spiSelect, texts } from "./helpers.mjs";

const read = (bus, options = {}) => decodeOn(flash, spi, bus, 1_000_000, { options });

test("the JEDEC ID, a status read while busy, and write enable", () => {
  const bus = spiBus();
  spiSelect(bus, [0x9f, [0, 0xef], [0, 0x40], [0, 0x18]]);
  spiSelect(bus, [0x06]);
  spiSelect(bus, [0x05, [0, 0x03], [0, 0x02]]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), ["JEDEC ID", "WRITE ENABLE", "READ STATUS 1"]);
  assert.deepEqual(texts(result, "status"), [
    "Winbond, type 0x40, 16 MB",
    "SR1 0x03: BUSY, WEL",
    "SR1 0x02: ready, WEL",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a read, a page program and an erase, each with its address", () => {
  const bus = spiBus();
  spiSelect(bus, [0x03, 0x00, 0x10, 0x00, [0, 0xde], [0, 0xad]]);
  spiSelect(bus, [0x02, 0x00, 0x01, 0x00, 0x11, 0x22, 0x33]);
  spiSelect(bus, [0x20, 0x00, 0x20, 0x00]);
  spiSelect(bus, [0x0b, 0x01, 0x02, 0x03, 0xff, [0, 0x5a]]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), [
    "READ: 2 bytes from 0x001000",
    "PAGE PROGRAM: 3 bytes at 0x000100",
    "SECTOR ERASE 4 KB at 0x002000",
    "FAST READ: 1 byte from 0x010203",
  ]);
  assert.deepEqual(texts(result, "address"), ["0x001000", "0x000100", "0x002000", "0x010203"]);
  assert.deepEqual(texts(result, "data"), ["0xDE", "0xAD", "0x11", "0x22", "0x33", "0x5A"]);
  const program = result.outputs.find((output) => output.value.command === 0x02);
  assert.deepEqual(program.value, { command: 0x02, name: "PAGE PROGRAM", address: 0x100, data: [0x11, 0x22, 0x33] });
});

test("4-byte addresses after ENTER 4-BYTE, a program past its page's end, and an unknown command", () => {
  const bus = spiBus();
  spiSelect(bus, [0xb7]);
  spiSelect(bus, [0x03, 0x01, 0x00, 0x00, 0x00, [0, 1]]);
  spiSelect(bus, [0xe9]);
  spiSelect(bus, [0x02, 0x00, 0x00, 0xff, 0x01, 0x02]);
  spiSelect(bus, [0x42]);
  const result = read(bus);
  assert.deepEqual(texts(result, "address"), ["0x01000000", "0x0000FF"]);
  assert.deepEqual(texts(result, "errors"), [
    "2 bytes from 255 in a page of 256: the end wraps to the page's start",
    "0x42 is not a command this decoder knows",
  ]);
});
