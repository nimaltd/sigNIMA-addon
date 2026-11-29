import assert from "node:assert/strict";
import { test } from "node:test";
import enc from "../protocols/enc28j60/enc28j60.js";
import spi from "../protocols/spi/spi.js";
import { decodeOn, spiBus, spiSelect, texts } from "./helpers.mjs";

const read = (bus) => decodeOn(enc, spi, bus, 1_000_000);

test("banks, a MAC register past its dummy byte, and a PHY register written", () => {
  const bus = spiBus();
  spiSelect(bus, [0xff]);
  // ECON1 bank 3, then EREVID, then MAADR1 with its dummy byte.
  spiSelect(bus, [0x9f, 0x03]);
  spiSelect(bus, [0x12, [0, 0x06]]);
  spiSelect(bus, [0x04, [0, 0xaa], [0, 0x02]]);
  // Bank 2: MIREGADR = PHCON2, MIWRL, MIWRH.
  spiSelect(bus, [0xbf, 0x01]);
  spiSelect(bus, [0x54, 0x10]);
  spiSelect(bus, [0x56, 0x00]);
  spiSelect(bus, [0x57, 0x01]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), [
    "SRC: system reset",
    "BFS ECON1",
    "RCR EREVID",
    "RCR MAADR1",
    "BFC ECON1",
    "WCR MIREGADR",
    "WCR MIWRL",
    "WCR MIWRH",
  ]);
  assert.deepEqual(texts(result, "registers"), [
    "ECON1 bits set: 0x03",
    "EREVID = 0x06: revision 6",
    "MAADR1 = 0x02",
    "ECON1 bits cleared: 0x01",
    "MIREGADR ← 0x10: PHCON2",
    "MIWRL ← 0x00",
    "MIWRH ← 0x01",
    "PHCON2 ← 0x0100",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a frame written to the buffer, and a receive header read", () => {
  const bus = spiBus();
  const frame = [0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02, 0x11, 0x22, 0x33, 0x44, 0x55, 0x08, 0x06, 0x00, 0x01];
  spiSelect(bus, [0x7a, ...frame]);
  spiSelect(bus, [0x3a, [0, 0x34], [0, 0x12], [0, 0x40], [0, 0x00], [0, 0x80], [0, 0x00]]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), ["WBM: 17 bytes", "RBM: 6 bytes"]);
  assert.deepEqual(texts(result, "buffer"), [
    "Ethernet: 02:11:22:33:44:55 → ff:ff:ff:ff:ff:ff, ARP",
    "next packet at 0x1234, 64 bytes, received OK",
  ]);
});
