import assert from "node:assert/strict";
import { test } from "node:test";
import sd from "../protocols/sd-spi/sd-spi.js";
import spi from "../protocols/spi/spi.js";
import { decodeOn, spiBus, spiSelect, texts } from "./helpers.mjs";

function crc16(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

/** A command from the host, the card quiet, 0xFF. */
const command = (index, argument = 0, crc = 0xff) =>
  [0x40 | index, argument >>> 24, (argument >> 16) & 0xff, (argument >> 8) & 0xff, argument & 0xff, crc].map((byte) => [byte, 0xff]);
/** Bytes from the card, the host sending 0xFF. */
const card = (...bytes) => bytes.map((byte) => [0xff, byte]);
/** Bytes from the host, the card quiet. */
const host = (...bytes) => bytes.map((byte) => [byte, 0xff]);
const withCrc = (bytes, crc = crc16(bytes)) => [...bytes, crc >> 8, crc & 0xff];

const read = (bus) => decodeOn(sd, spi, bus, 1_000_000);

test("starting a card: CMD0, CMD8, ACMD41 and the OCR", () => {
  const bus = spiBus();
  spiSelect(bus, [...command(0, 0, 0x95), ...card(0xff, 0x01)]);
  spiSelect(bus, [...command(8, 0x1aa, 0x87), ...card(0xff, 0x01, 0x00, 0x00, 0x01, 0xaa)]);
  spiSelect(bus, [...command(55), ...card(0xff, 0x01), ...command(41, 0x40000000), ...card(0xff, 0x00)]);
  spiSelect(bus, [...command(58), ...card(0xff, 0x00, 0xc0, 0xff, 0x80, 0x00)]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), [
    "CMD0 GO_IDLE_STATE",
    "CMD8 SEND_IF_COND: 2.7-3.6 V, check 0xAA",
    "CMD55 APP_CMD",
    "ACMD41 SD_SEND_OP_COND: SDHC/SDXC allowed",
    "CMD58 READ_OCR",
  ]);
  assert.deepEqual(texts(result, "responses"), [
    "R1 0x01: idle",
    "R7: idle, 2.7-3.6 V accepted, check 0xAA",
    "R1 0x01: idle",
    "R1 0x00: ready",
    "R3: ready, OCR 0xC0FF8000: powered up, SDHC/SDXC",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a block read, the CSD, and a block written and accepted", () => {
  const data = [0xde, 0xad, 0xbe, 0xef];
  const csd = [0x40, 0x0e, 0x00, 0x32, 0x5b, 0x59, 0x00, 0x00, 0x3b, 0x37, 0x7f, 0x80, 0x0a, 0x40, 0x00, 0x01];
  const bus = spiBus();
  spiSelect(bus, [...command(16, 4), ...card(0xff, 0x00)]);
  spiSelect(bus, [...command(17, 0x800), ...card(0xff, 0x00, 0xff, 0xff, 0xfe, ...withCrc(data))]);
  spiSelect(bus, [...command(9), ...card(0xff, 0x00, 0xff, 0xfe, ...withCrc(csd))]);
  spiSelect(bus, [...command(24, 0x801), ...card(0xff, 0x00), ...host(0xff, 0xfe, ...withCrc([1, 2, 3, 4])), ...card(0xe5, 0x00, 0x00, 0xff)]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), [
    "CMD16 SET_BLOCKLEN: 4 bytes",
    "CMD17 READ_SINGLE_BLOCK 0x00000800",
    "CMD9 SEND_CSD",
    "CSD 2.0: 7.9 GB, SDHC/SDXC",
    "CMD24 WRITE_BLOCK 0x00000801",
  ]);
  assert.deepEqual(texts(result, "responses"), [
    "R1 0x00: ready",
    "R1 0x00: ready",
    "Data block: 4 bytes, CRC right",
    "R1 0x00: ready",
    "CSD: 16 bytes, CRC right",
    "R1 0x00: ready",
    "Data block written: 4 bytes, CRC right",
    "Data accepted",
    "Busy",
  ]);
  assert.deepEqual(texts(result, "data").slice(0, 4), ["0xDE", "0xAD", "0xBE", "0xEF"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a read with a CRC that is wrong, a multiple read stopped by CMD12, and an illegal command", () => {
  const bus = spiBus();
  spiSelect(bus, [...command(16, 2), ...card(0xff, 0x00)]);
  spiSelect(bus, [...command(17, 1), ...card(0xff, 0x00, 0xfe, ...withCrc([5, 6], 0x1234))]);
  spiSelect(bus, [
    ...command(18, 2),
    ...card(0xff, 0x00, 0xfe, ...withCrc([1, 2]), 0xff, 0xfe, ...withCrc([3, 4]), 0xff),
    ...command(12),
    ...card(0x00, 0xff, 0x00, 0x00, 0xff),
  ]);
  spiSelect(bus, [...command(5), ...card(0xff, 0x05)]);
  const result = read(bus);
  const responses = texts(result, "responses");
  assert.ok(responses.includes("Data block: 2 bytes, CRC wrong"));
  assert.equal(responses.filter((text) => text === "Data block: 2 bytes, CRC right").length, 2);
  assert.ok(texts(result, "commands").includes("CMD12 STOP_TRANSMISSION"));
  assert.deepEqual(texts(result, "errors"), ["CRC16 0x1234, not " + `0x${crc16([5, 6]).toString(16).toUpperCase().padStart(4, "0")}`, "CMD5: illegal command"]);
});
