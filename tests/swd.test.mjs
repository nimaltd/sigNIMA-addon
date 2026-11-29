import assert from "node:assert/strict";
import { test } from "node:test";
import swd from "../protocols/swd/swd.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** Bits on SWDIO, a clock each of 10 samples, changing as SWCLK falls and read as it rises. */
function line(bits) {
  const bus = new Bus({ swclk: 1, swdio: 0 }).hold(10);
  for (const bit of bits) bus.hold(5, { swclk: 0, swdio: bit }).hold(5, { swclk: 1 });
  return bus.hold(10);
}

const lsb = (value, count) => Array.from({ length: count }, (_, index) => Math.floor(value / 2 ** index) % 2);
const parity = (bits) => bits.reduce((sum, bit) => sum ^ bit, 0);

function request(ap, read, address) {
  const a2 = (address >> 2) & 1;
  const a3 = (address >> 3) & 1;
  return [1, ap, read, a2, a3, ap ^ read ^ a2 ^ a3, 0, 1];
}

function transfer(ap, read, address, ack, data) {
  const bits = [...request(ap, read, address), 1, ...lsb(ack, 3)];
  if (ack !== 1) return [...bits, 1, 0, 0];
  const word = [...lsb(data, 32), parity(lsb(data, 32))];
  return read ? [...bits, ...word, 1, 0, 0] : [...bits, 1, ...word, 0, 0];
}

test("SWD reads line resets, the switch from JTAG, requests, ACKs and data, and names the registers", () => {
  const ones = Array(60).fill(1);
  const bits = [
    ...ones,
    ...lsb(0xe79e, 16),
    ...ones,
    0,
    0,
    ...transfer(0, 1, 0x0, 1, 0x2ba01477),
    ...transfer(0, 0, 0x8, 1, 0x000000f0),
    ...transfer(1, 1, 0xc, 1, 0x24770011),
    ...transfer(0, 1, 0x4, 2, 0),
  ];
  const result = decode(swd, line(bits), 10_000_000);
  assert.deepEqual(texts(result, "resets"), ["Line reset", "JTAG to SWD", "Line reset"]);
  assert.deepEqual(texts(result, "requests"), ["Read DP IDCODE", "Write DP SELECT", "Read AP0 IDR", "Read DP CTRL/STAT"]);
  assert.deepEqual(texts(result, "acks"), ["OK", "OK", "OK", "WAIT"]);
  assert.deepEqual(texts(result, "data"), ["0x2BA01477", "0x000000F0", "0x24770011"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("SWD says a data parity that is wrong", () => {
  const good = transfer(0, 1, 0x0, 1, 0x12345678);
  // Flip the parity bit, which follows the 8 request, 1 turnaround, 3 ACK and 32 data bits.
  good[8 + 1 + 3 + 32] ^= 1;
  const result = decode(swd, line([0, 0, ...good]), 10_000_000);
  assert.deepEqual(texts(result, "errors"), ["Parity wrong"]);
});
