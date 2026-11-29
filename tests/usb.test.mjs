import assert from "node:assert/strict";
import { test } from "node:test";
import usb from "../protocols/usb/usb.js";
import { Bus, decode, texts } from "./helpers.mjs";

const lsb = (value, count) => Array.from({ length: count }, (_, index) => Math.floor(value / 2 ** index) % 2);

/** CRC5 and CRC16 as a USB host sends them: over the bits LSB first, the result inverted, MSB first. */
function crc5(bits) {
  let crc = 0x1f;
  for (const bit of bits) {
    const top = ((crc >> 4) & 1) ^ bit;
    crc = (crc << 1) & 0x1f;
    if (top) crc ^= 0x05;
  }
  return Array.from({ length: 5 }, (_, index) => ((~crc >> (4 - index)) & 1));
}
function crc16(bits) {
  let crc = 0xffff;
  for (const bit of bits) {
    const top = ((crc >> 15) & 1) ^ bit;
    crc = (crc << 1) & 0xffff;
    if (top) crc ^= 0x8005;
  }
  return Array.from({ length: 16 }, (_, index) => ((~crc >> (15 - index)) & 1));
}

const pid = (value) => lsb(value | ((~value & 0xf) << 4), 8);
const token = (value, address, endpoint) => {
  const payload = [...lsb(address, 7), ...lsb(endpoint, 4)];
  return [...pid(value), ...payload, ...crc5(payload)];
};
const sof = (frame) => {
  const payload = lsb(frame, 11);
  return [...pid(0x5), ...payload, ...crc5(payload)];
};
const data = (value, bytes, spoil = false) => {
  const payload = bytes.flatMap((byte) => lsb(byte, 8));
  const crc = crc16(payload);
  if (spoil) payload[0] ^= 1;
  return [...pid(value), ...payload, ...crc];
};

/** Packets on D+ and D-: SYNC, bits stuffed and NRZI-coded from J, an EOP, and idle; `skew` makes D- a sample late. */
function wire(packets, { full, bit, skew = false }) {
  const level = (state) => (state === "SE0" ? [0, 0] : (state === "J") === full ? [1, 0] : [0, 1]);
  const bus = new Bus({ dp: level("J")[0], dm: level("J")[1] }).hold(bit * 20);
  let at = 0;
  const put = (state) => {
    const [dp, dm] = level(state);
    const next = at + bit;
    const length = Math.round(next) - Math.round(at);
    if (skew && bus.level.dp !== dp && bus.level.dm !== dm) bus.hold(1, { dp }).hold(length - 1, { dm });
    else bus.hold(length, { dp, dm });
    at = next;
  };
  for (const bits of packets) {
    let state = "J";
    let ones = 0;
    const send = (value) => {
      if (value === 0) state = state === "J" ? "K" : "J";
      put(state);
      ones = value === 1 ? ones + 1 : 0;
      if (ones === 6) {
        state = state === "J" ? "K" : "J";
        put(state);
        ones = 0;
      }
    };
    for (const value of [...lsb(0x80, 8), ...bits]) send(value);
    put("SE0");
    put("SE0");
    put("J");
    for (let index = 0; index < 10; index++) put("J");
  }
  return bus;
}

const setup = [0x80, 0x06, 0x00, 0x01, 0x00, 0x00, 0x40, 0x00];

test("USB full speed reads SOF, SETUP, DATA0 and ACK, the CRCs checked", () => {
  const bus = wire([sof(0x2a5), token(0xd, 0, 0), data(0x3, setup), [...pid(0x2)]], { full: true, bit: 8, skew: true });
  const result = decode(usb, bus, 96_000_000);
  assert.deepEqual(texts(result, "packets"), ["SOF 677", "SETUP 0.0", "DATA0 80 06 00 01 00 00 40 00", "ACK"]);
  assert.deepEqual(texts(result, "errors"), []);
  assert.ok(texts(result, "fields").includes("CRC16 ok"));
});

test("USB low speed reads IN and DATA1 with long runs of 1s, stuffed", () => {
  const bus = wire([token(0x9, 5, 1), data(0xb, [0xff, 0xff, 0x7e]), [...pid(0xa)]], { full: false, bit: 8 });
  const result = decode(usb, bus, 12_000_000);
  assert.deepEqual(texts(result, "packets"), ["IN 5.1", "DATA1 FF FF 7E", "NAK"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a USB packet whose CRC is wrong is said so", () => {
  const bus = wire([data(0x3, [1, 2, 3], true)], { full: true, bit: 8 });
  const result = decode(usb, bus, 96_000_000);
  assert.deepEqual(texts(result, "errors"), ["CRC16 wrong"]);
});
