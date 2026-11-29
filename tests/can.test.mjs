import assert from "node:assert/strict";
import { test } from "node:test";
import can from "../protocols/can/can.js";
import { Bus, decode, texts } from "./helpers.mjs";

function crc15(bits) {
  let crc = 0;
  for (const bit of bits) {
    const top = ((crc >> 14) & 1) ^ bit;
    crc = (crc << 1) & 0x7fff;
    if (top) crc ^= 0x4599;
  }
  return crc;
}

function push(bits, value, count) {
  for (let index = count - 1; index >= 0; index--) bits.push(Math.floor(value / 2 ** index) % 2);
}

/** Stuffs bits as a CAN controller does: after five equal bits, one the other way. `places` gets where each bit went. */
function stuff(bits, places = []) {
  const out = [];
  let same = 0;
  let previous = -1;
  for (const bit of bits) {
    places.push(out.length);
    out.push(bit);
    same = bit === previous ? same + 1 : 1;
    previous = bit;
    if (same === 5) {
      out.push(1 - bit);
      previous = 1 - bit;
      same = 1;
    }
  }
  return out;
}

/** A classic frame's bits on the wire, from SOF to EOF; `spoil` flips a data bit after the CRC is worked out. */
function classic({ id, ext = false, rtr = false, data = [], dlc = data.length, spoil = false }) {
  const bits = [0];
  if (ext) {
    push(bits, Math.floor(id / 2 ** 18), 11);
    bits.push(1, 1);
    push(bits, id % 2 ** 18, 18);
    bits.push(rtr ? 1 : 0, 0, 0);
  } else {
    push(bits, id, 11);
    bits.push(rtr ? 1 : 0, 0, 0);
  }
  push(bits, dlc, 4);
  if (!rtr) for (const byte of data) push(bits, byte, 8);
  const crc = crc15(bits);
  if (spoil) bits[bits.length - 1] ^= 1;
  push(bits, crc, 15);
  return [...stuff(bits), 1, 0, 1, 1, 1, 1, 1, 1, 1, 1];
}

/** Bits on the line, `length` samples each, with idle between. */
function line(frames, length) {
  const bus = new Bus({ rx: 1 }).hold(length * 12);
  let at = 0;
  for (const bits of frames) {
    for (const bit of bits) {
      // A bit time that is not a whole number of samples: the decoder finds the timing again at each change.
      const next = at + length;
      bus.hold(Math.round(next) - Math.round(at), { rx: bit });
      at = next;
    }
    bus.hold(length * 5, { rx: 1 });
  }
  return bus;
}

test("CAN reads standard, extended and remote frames, stuff bits taken out and the CRC checked", () => {
  const bus = line(
    [
      classic({ id: 0x123, data: [0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88] }),
      classic({ id: 0x1abcdef0, ext: true, data: [0xde, 0xad] }),
      classic({ id: 0x7ff, rtr: true, dlc: 2 }),
      // Long runs of zeros and ones, for many stuff bits.
      classic({ id: 0x000, data: [0x00, 0xff, 0x00] }),
    ],
    20.2,
  );
  const result = decode(can, bus, 10_000_000);
  assert.deepEqual(texts(result, "frames"), [
    "0x123 [8] 11 22 33 44 55 66 77 88",
    "0x1ABCDEF0 [2] DE AD",
    "remote 0x7FF [2]",
    "0x000 [3] 00 FF 00",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
  assert.ok(texts(result, "fields").includes("ACK"));
  assert.deepEqual(result.outputs[1].value, { kind: "frame", id: 0x1abcdef0, ext: true, rtr: false, fd: false, data: [0xde, 0xad] });
});

test("a CAN frame whose CRC is wrong is said so", () => {
  const bus = line([classic({ id: 0x42, data: [1, 2, 3], spoil: true })], 20);
  const result = decode(can, bus, 10_000_000);
  assert.deepEqual(texts(result, "errors"), ["CRC wrong"]);
});

test("CAN FD reads its data at the data rate after BRS", () => {
  // 500 kbit/s and 2 Mbit/s at 40 MHz: 80 and 20 samples a bit, sampled at 75 %.
  const data = Array.from({ length: 12 }, (_, index) => index * 17);
  const head = [0];
  push(head, 0x0ab, 11);
  head.push(0, 0, 1, 0, 1, 0);
  push(head, 9, 4);
  for (const byte of data) push(head, byte, 8);
  const places = [];
  const stuffed = stuff(head, places);
  // The CRC field: a fixed stuff bit before every four bits, the stuff count's and parity's four first.
  const crc = 0x1abcd;
  const field = [];
  const counted = [0, 1, 1, 0];
  for (let index = 0; index < 21; index++) push(counted, 0, 0);
  const crcBits = [];
  push(crcBits, crc, 17);
  const bits = [...counted, ...crcBits];
  bits.forEach((bit, index) => {
    if (index % 4 === 0) field.push(1 - (field.at(-1) ?? stuffed.at(-1)));
    field.push(bit);
  });
  const bus = new Bus({ rx: 1 }).hold(80 * 12);
  // BRS comes after SOF, the ID, RRS, IDE, FDF and res: its time changes at its sample point.
  const brs = places[1 + 11 + 4];
  stuffed.forEach((bit, index) => {
    let length = 80;
    if (index > brs) length = 20;
    else if (index === brs) length = 60 + 5;
    bus.hold(length, { rx: bit });
  });
  for (const bit of field) bus.hold(20, { rx: bit });
  // The CRC delimiter's time changes back at its sample point.
  bus.hold(15 + 20, { rx: 1 });
  bus.hold(80, { rx: 0 }).hold(80 * 12, { rx: 1 });
  const result = decode(can, bus, 40_000_000);
  assert.deepEqual(texts(result, "frames"), [`FD 0x0AB [12] ${data.map((byte) => byte.toString(16).toUpperCase().padStart(2, "0")).join(" ")}`]);
  assert.ok(texts(result, "fields").includes("BRS"));
  assert.ok(texts(result, "fields").includes("CRC-17 0x1ABCD"));
  assert.deepEqual(texts(result, "errors"), []);
});
