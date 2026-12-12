import assert from "node:assert/strict";
import { test } from "node:test";
import can from "../protocols/can.js";
import uds from "../protocols/uds.js";
import { run } from "../tools/engine.ts";
import { ascii, canFrames, decodeOn, texts } from "./helpers.mjs";

const read = (frames, options) =>
  decodeOn(uds, can, canFrames(frames.map(([id, ...data]) => ({ id, ext: id > 0x7ff, data }))), 10_000_000, { underOptions: { rate: 500000 }, options });

test("a VIN asked for by OBD-II comes in three frames, put back together", () => {
  const vin = ascii("WVWZZZ1JZXW000001");
  const result = read([
    [0x7df, 0x02, 0x09, 0x02, 0, 0, 0, 0, 0],
    [0x7e8, 0x10, 0x14, 0x49, 0x02, 0x01, ...vin.slice(0, 3)],
    [0x7e0, 0x30, 0x00, 0x0a, 0, 0, 0, 0, 0],
    [0x7e8, 0x21, ...vin.slice(3, 10)],
    [0x7e8, 0x22, ...vin.slice(10)],
  ]);
  assert.deepEqual(texts(result, "messages"), ["0x7DF asks: Vehicle information, VIN", '0x7E8 answers: Vehicle information, VIN "WVWZZZ1JZXW000001"']);
  assert.deepEqual(texts(result, "frames"), ["single, 2 bytes", "first of 20 bytes", "flow control: go on, all frames, 10 ms apart", "consecutive 1", "consecutive 2"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("live data in its units, and trouble codes", () => {
  const result = read([
    [0x7e0, 0x03, 0x01, 0x0c, 0x05],
    [0x7e8, 0x06, 0x41, 0x0c, 0x1a, 0xf8, 0x05, 0x7b, 0xaa],
    [0x7e8, 0x06, 0x41, 0x00, 0x18, 0x00, 0x00, 0x01],
    [0x7e8, 0x06, 0x41, 0x01, 0x82, 0x00, 0x00, 0x00],
    [0x7e8, 0x06, 0x43, 0x02, 0x03, 0x01, 0xc1, 0x23],
    [0x7e8, 0x07, 0x59, 0x02, 0xff, 0x01, 0x71, 0x16, 0x09],
  ]);
  assert.deepEqual(texts(result, "messages"), [
    "0x7E0 asks: Current data, engine, coolant",
    "0x7E8 answers: Current data, engine 1726.0 rpm, coolant 83 °C",
    "0x7E8 answers: Current data, has PIDs 0x04, 0x05, 0x20",
    "0x7E8 answers: Current data, MIL on, 2 codes",
    "0x7E8 answers: Stored codes, P0301, U0123",
    "0x7E8 answers: Read trouble codes, P0171-16 (failing, confirmed)",
  ]);
});

test("UDS on 29-bit IDs: a session, a seed, a refusal, and an answer still to come", () => {
  const result = read([
    [0x18da10f1, 0x02, 0x10, 0x03],
    [0x18daf110, 0x06, 0x50, 0x03, 0x00, 0x32, 0x01, 0xf4],
    [0x18da10f1, 0x02, 0x27, 0x01],
    [0x18daf110, 0x04, 0x67, 0x01, 0xab, 0xcd],
    [0x18daf110, 0x03, 0x7f, 0x27, 0x35],
    [0x18daf110, 0x03, 0x7f, 0x31, 0x78],
    [0x18da10f1, 0x03, 0x22, 0xf1, 0x90],
  ]);
  assert.deepEqual(texts(result, "messages"), [
    "0x18DA10F1 asks: Session control, extended",
    "0x18DAF110 answers: Session control, extended, 00 32 01 F4",
    "0x18DA10F1 asks: Security access, level 1, asks for a seed",
    "0x18DAF110 answers: Security access, level 1 seed AB CD",
    "0x18DAF110 refuses Security access: invalid key (0x35)",
    "0x18DAF110 on Routine control: answer pending (0x78)",
    "0x18DA10F1 asks: Read data, VIN (0xF190)",
  ]);
  assert.deepEqual(texts(result, "errors"), ["0x18DAF110 refuses Security access: invalid key (0x35)"]);
});

test("other IDs are left alone unless named, and a lost frame is told", () => {
  const frames = [
    [0x612, 0x10, 0x0a, 0x62, 0xf1, 0x8c, 1, 2, 3],
    [0x612, 0x22, 4, 5, 6, 7],
    [0x123, 0x02, 0x3e, 0x00],
  ];
  assert.deepEqual(texts(read(frames), "frames"), []);
  assert.deepEqual(texts(read(frames, { ids: "0x612" }), "errors"), ["0x612: frame 2 came, not 1", "0x612: message cut short, 6 of 10 bytes"]);
  assert.throws(() => read(frames, { ids: "engine" }), /not a CAN ID/);
});

test("CAN FD's single frames say their size in a second byte", () => {
  const data = [0x00, 0x0b, 0x62, 0xf1, 0x89, ...ascii("V1.2.345"), 0xaa, 0xaa, 0xaa];
  const result = run(uds, { signals: {}, samplerate: 1, samples: 10, input: [{ start: 0, end: 9, value: { kind: "frame", id: 0x7e8, ext: false, rtr: false, fd: true, data } }] });
  assert.deepEqual(texts(result, "messages"), ['0x7E8 answers: Read data, ECU software version (0xF189) "V1.2.345"']);
});
