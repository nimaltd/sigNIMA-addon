import assert from "node:assert/strict";
import { test } from "node:test";
import pd from "../protocols/usb-pd/usb-pd.js";
import { Bus, decode, texts } from "./helpers.mjs";

// 4b5b codes, written b4..b0, as the spec's table lists them; sent bit 0 first.
const CODES = [0x1e, 0x09, 0x14, 0x15, 0x0a, 0x0b, 0x0e, 0x0f, 0x12, 0x13, 0x16, 0x17, 0x1a, 0x1b, 0x1c, 0x1d];
const K = { "Sync-1": 0x18, "Sync-2": 0x11, "Sync-3": 0x06, "RST-1": 0x07, "RST-2": 0x19, EOP: 0x0d };

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return ~crc >>> 0;
}

const fiveBits = (code) => [0, 1, 2, 3, 4].map((bit) => (code >> bit) & 1);

/** A message's bits: preamble, SOP, the bytes as nibbles, low first, the CRC, EOP. */
function messageBits(header, objects, { ordered = ["Sync-1", "Sync-1", "Sync-1", "Sync-2"], spoil = false } = {}) {
  const bytes = [header & 0xff, header >> 8];
  for (const object of objects) bytes.push(object & 0xff, (object >>> 8) & 0xff, (object >>> 16) & 0xff, object >>> 24);
  const crc = crc32(bytes) ^ (spoil ? 1 : 0);
  bytes.push(crc & 0xff, (crc >>> 8) & 0xff, (crc >>> 16) & 0xff, crc >>> 24);
  const bits = [];
  for (let index = 0; index < 64; index++) bits.push(index % 2);
  for (const name of ordered) bits.push(...fiveBits(K[name]));
  for (const byte of bytes) bits.push(...fiveBits(CODES[byte & 15]), ...fiveBits(CODES[byte >> 4]));
  bits.push(...fiveBits(K.EOP));
  return bits;
}

/** BMC: a change at every bit's start, and in its middle for a 1. `ui` samples a bit. */
function bmc(bus, bits, ui = 20) {
  let level = bus.level.cc;
  for (const bit of bits) {
    level ^= 1;
    if (bit) bus.hold(ui / 2, { cc: level }).hold(ui / 2, { cc: (level ^= 1) });
    else bus.hold(ui, { cc: level });
  }
  return bus.hold(ui, { cc: level ^ 1 }).hold(ui * 20, { cc: 0 });
}

test("source capabilities, a request, and GoodCRC and Accept", () => {
  // 6 MHz: 20 samples a bit at 300 kbit/s.
  const bus = new Bus({ cc: 0 }).hold(200);
  const fixed5v3a = (1 << 29) | ((5 / 0.05) << 10) | 300;
  const fixed9v2a = ((9 / 0.05) << 10) | 200;
  // 21 V and 3.3 V in 100 mV steps, 3 A in 50 mA steps.
  const pps = (3 << 30) | (210 << 17) | (33 << 8) | 60;
  bmc(bus, messageBits(0x2161 | (3 << 12), [fixed5v3a, fixed9v2a, pps >>> 0]));
  bmc(bus, messageBits(0x0041, []));
  bmc(bus, messageBits(0x1042, [((2 << 28) | (200 << 10) | 200) >>> 0]));
  bmc(bus, messageBits(0x0163, []));
  const result = decode(pd, bus, 6_000_000);
  assert.deepEqual(texts(result, "messages"), [
    "SOP Source_Capabilities: Source, DFP, PD 2.0, ID 0",
    "SOP GoodCRC: Sink, UFP, PD 2.0, ID 0",
    "SOP Request: Sink, UFP, PD 2.0, ID 0",
    "SOP Accept: Source, DFP, PD 2.0, ID 0",
  ]);
  assert.deepEqual(texts(result, "objects"), [
    "PDO 1: Fixed 5 V 3 A, dual role",
    "PDO 2: Fixed 9 V 2 A",
    "PDO 3: PPS 3.3 V to 21 V, 3 A",
    "Request PDO 2: 2 A operating, 2 A max",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("SOP' to a cable, a hard reset, and a CRC that is wrong", () => {
  const bus = new Bus({ cc: 0 }).hold(200);
  bmc(bus, messageBits(0x018f, [], { ordered: ["Sync-1", "Sync-1", "Sync-3", "Sync-3"] }));
  const reset = [];
  for (let index = 0; index < 64; index++) reset.push(index % 2);
  for (const name of ["RST-1", "RST-1", "RST-1", "RST-2"]) reset.push(...fiveBits(K[name]));
  bmc(bus, reset);
  bmc(bus, messageBits(0x0041, [], { spoil: true }));
  const result = decode(pd, bus, 6_000_000);
  assert.deepEqual(texts(result, "messages"), ["SOP' Data_Reset_Complete: Cable plug, PD 3.x, ID 0", "Hard Reset", "SOP GoodCRC: Sink, UFP, PD 2.0, ID 0"]);
  assert.equal(texts(result, "errors").length, 1);
  assert.match(texts(result, "errors")[0], /^CRC-32 0x[0-9A-F]{8}, not 0x[0-9A-F]{8}$/);
});
