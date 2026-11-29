import assert from "node:assert/strict";
import { test } from "node:test";
import sdio from "../protocols/sdio/sdio.js";
import { Bus, decode, texts } from "./helpers.mjs";

function crc7(bits) {
  let crc = 0;
  for (const bit of bits) {
    const top = ((crc >> 6) & 1) ^ bit;
    crc = (crc << 1) & 0x7f;
    if (top) crc ^= 0x09;
  }
  return crc;
}
function crc16(bits) {
  let crc = 0;
  for (const bit of bits) {
    const top = ((crc >> 15) & 1) ^ bit;
    crc = (crc << 1) & 0xffff;
    if (top) crc ^= 0x1021;
  }
  return crc;
}
const field = (value, count) => [...Array(count)].map((_, index) => Math.floor(value / 2 ** (count - 1 - index)) % 2);
const token = (host, index, value, crc = true) => {
  const head = [0, host ? 1 : 0, ...field(index, 6), ...field(value >>> 0, 32)];
  return [...head, ...(crc ? field(crc7(head), 7) : [1, 1, 1, 1, 1, 1, 1]), 1];
};

/** A card's lines, clock by clock: CMD and DAT0 to DAT3, idle high. */
class Card {
  constructor(clocks) {
    this.cmd = new Array(clocks).fill(1);
    this.dat = [0, 1, 2, 3].map(() => new Array(clocks).fill(1));
    this.at = 10;
  }
  send(bits, gap = 8) {
    bits.forEach((bit, index) => (this.cmd[this.at + index] = bit));
    this.at += bits.length + gap;
    return this;
  }
  /** A data block on four lines: the start bit, nibbles, each line's CRC16, and the end bit. */
  block(bytes, at = this.at) {
    const streams = [[], [], [], []];
    for (const byte of bytes) for (const nibble of [byte >> 4, byte & 15]) for (let line = 0; line < 4; line++) streams[line].push((nibble >> line) & 1);
    for (let line = 0; line < 4; line++) {
      const bits = [0, ...streams[line], ...field(crc16(streams[line]), 16), 1];
      bits.forEach((bit, index) => (this.dat[line][at + index] = bit));
    }
    this.at = Math.max(this.at, at + streams[0].length + 18 + 4);
    return this;
  }
  bus() {
    const bus = new Bus({ clk: 0, cmd: 1, dat0: 1, dat1: 1, dat2: 1, dat3: 1 });
    for (let clock = 0; clock < this.cmd.length; clock++) {
      bus.hold(2, { clk: 0, cmd: this.cmd[clock], dat0: this.dat[0][clock], dat1: this.dat[1][clock], dat2: this.dat[2][clock], dat3: this.dat[3][clock] }).hold(2, { clk: 1 });
    }
    return bus;
  }
}

test("start-up: CMD0, CMD8 and R7, ACMD41 and R3, CMD2 and the CID, CMD3 and R6", () => {
  const card = new Card(900);
  card.send(token(true, 0, 0));
  card.send(token(true, 8, 0x1aa)).send(token(false, 8, 0x1aa));
  card.send(token(true, 55, 0)).send(token(false, 55, 0x120));
  card.send(token(true, 41, 0x40ff8000)).send(token(false, 0x3f, 0xc0ff8000, false));
  const cid = [0x03, 0x53, 0x44, 0x53, 0x55, 0x30, 0x38, 0x47, 0x80, 0x12, 0x34, 0x56, 0x78, 0x01, 0x23, 0x01];
  card.send(token(true, 2, 0)).send([0, 0, 1, 1, 1, 1, 1, 1, ...cid.flatMap((byte) => field(byte, 8))]);
  card.send(token(true, 3, 0)).send(token(false, 3, 0xaaaa0500));
  const result = decode(sdio, card.bus(), 1_000_000);
  assert.deepEqual(texts(result, "commands"), [
    "CMD0 GO_IDLE_STATE",
    "CMD8 SEND_IF_COND 0x000001AA",
    "CMD55 APP_CMD",
    "ACMD41 SD_SEND_OP_COND 0x40FF8000",
    "CMD2 ALL_SEND_CID",
    "CMD3 SEND_RELATIVE_ADDR",
  ]);
  assert.deepEqual(texts(result, "responses"), [
    "R7: 2.7-3.6 V accepted, check 0xAA",
    "R1 0x00000120: idle, ready for data, app command",
    "R3 OCR 0xC0FF8000: powered up, SDHC/SDXC",
    "R2 CID: maker 0x03, product 'SU08G', serial 0x12345678",
    "R6: RCA 0xAAAA, ident",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a block read and a block written on four lines, with their CRC16s and the card's CRC status", () => {
  const card = new Card(500);
  card.send(token(true, 17, 0)).send(token(false, 17, 0x900), 0);
  card.block([0xde, 0xad, 0xbe, 0xef]);
  card.send(token(true, 24, 1)).send(token(false, 24, 0x900), 4);
  card.block([1, 2, 3, 4]);
  // The CRC status, 010, then busy.
  [0, 0, 1, 0, 1, 0, 0, 0, 0, 0].forEach((bit, index) => (card.dat[0][card.at + index] = bit));
  card.at += 20;
  const result = decode(sdio, card.bus(), 1_000_000, { block: 4 });
  assert.deepEqual(texts(result, "data"), ["Read: 4 bytes, CRC right", "Written: 4 bytes, CRC right"]);
  assert.deepEqual(texts(result, "responses"), ["R1 0x00000900: tran, ready for data", "R1 0x00000900: tran, ready for data", "CRC status: data accepted", "Busy"]);
  assert.deepEqual(result.outputs.find((output) => output.value.data)?.value.data, [0xde, 0xad, 0xbe, 0xef]);
  assert.deepEqual(texts(result, "errors"), []);
});
