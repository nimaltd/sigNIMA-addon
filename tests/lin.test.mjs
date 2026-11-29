import assert from "node:assert/strict";
import { test } from "node:test";
import lin from "../protocols/lin/lin.js";
import { Bus, decode, texts, uartBytes } from "./helpers.mjs";

// 19200 bit/s at 1 MHz: 52 samples a bit.
const BIT = 1_000_000 / 19200;

function protect(id) {
  const bit = (n) => (id >> n) & 1;
  return id | ((bit(0) ^ bit(1) ^ bit(2) ^ bit(4)) << 6) | ((1 ^ bit(1) ^ bit(3) ^ bit(4) ^ bit(5)) << 7);
}
function checksum(bytes) {
  let sum = 0;
  for (const byte of bytes) {
    sum += byte;
    if (sum > 0xff) sum -= 0xff;
  }
  return ~sum & 0xff;
}

/** A frame: a break of 13 bits, the delimiter, sync, PID, and the response if any. */
function frame(bus, id, data = null, { classic = false, spoil = false } = {}) {
  bus.hold(13 * BIT, { rx: 0 }).hold(BIT, { rx: 1 });
  uartBytes(bus, "rx", [0x55, protect(id)], { bit: BIT });
  if (data) {
    bus.hold(3 * BIT);
    const sum = checksum(classic ? data : [protect(id), ...data]);
    uartBytes(bus, "rx", [...data, spoil ? sum ^ 1 : sum], { bit: BIT, gap: BIT / 2 });
  }
  return bus.hold(60 * BIT);
}

test("frames with enhanced and classic checksums, and a header with no response", () => {
  const bus = new Bus({ rx: 1 }).hold(100);
  frame(bus, 0x10, [0x01, 0x02, 0x03, 0x04]);
  frame(bus, 0x3c, [0x7f, 0x06, 0xb2, 0x00, 0xff, 0xff, 0xff, 0xff], { classic: true });
  frame(bus, 0x21);
  const result = decode(lin, bus, 1_000_000);
  assert.deepEqual(texts(result, "frames"), ["ID 0x10: 01 02 03 04", "ID 0x3C: 7F 06 B2 00 FF FF FF FF", "ID 0x21: header, no response"]);
  assert.deepEqual(texts(result, "fields").filter((text) => text.startsWith("PID") || text.startsWith("Checksum")), [
    "PID 0x50: ID 0x10",
    `Checksum 0x${checksum([0x50, 1, 2, 3, 4]).toString(16).toUpperCase()} (enhanced)`,
    "PID 0x3C: ID 0x3C",
    `Checksum 0x${checksum([0x7f, 0x06, 0xb2, 0x00, 0xff, 0xff, 0xff, 0xff]).toString(16).toUpperCase().padStart(2, "0")} (classic)`,
    `PID 0x${protect(0x21).toString(16).toUpperCase()}: ID 0x21`,
  ]);
  assert.deepEqual(texts(result, "errors"), []);
  assert.equal(Math.round(result.outputs[0].value.baud), 19231);
});

test("a wrong checksum, and a parity bit flipped", () => {
  const bus = new Bus({ rx: 1 }).hold(100);
  frame(bus, 0x05, [0xaa], { spoil: true });
  bus.hold(13 * BIT, { rx: 0 }).hold(BIT, { rx: 1 });
  uartBytes(bus, "rx", [0x55, protect(0x05) ^ 0x40], { bit: BIT });
  bus.hold(60 * BIT);
  const result = decode(lin, bus, 1_000_000);
  const errors = texts(result, "errors");
  assert.equal(errors.length, 2);
  assert.match(errors[0], /^checksum 0x[0-9A-F]{2}, not 0x[0-9A-F]{2} \(or 0x[0-9A-F]{2}, classic\)$/);
  assert.equal(errors[1], `PID 0x${(protect(5) ^ 0x40).toString(16).toUpperCase()}: its parity should make it 0x${protect(5).toString(16).toUpperCase()}`);
});
