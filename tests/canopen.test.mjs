import assert from "node:assert/strict";
import { test } from "node:test";
import can from "../protocols/can/can.js";
import canopen from "../protocols/canopen/canopen.js";
import { canFrames, decodeOn, texts } from "./helpers.mjs";

/** Frames on a CAN bus at 500 kbit/s, read by CAN, then by CANopen on what it found. */
const read = (frames) => decodeOn(canopen, can, canFrames(frames.map(([id, data]) => ({ id, data }))), 10_000_000, { underOptions: { rate: 500000 } });

test("NMT, boot-up and heartbeat, SYNC, a PDO and an emergency", () => {
  const result = read([
    [0x000, [0x01, 0x00]],
    [0x705, [0x00]],
    [0x705, [0x05]],
    [0x080, []],
    [0x185, [0x37, 0x06]],
    [0x085, [0x10, 0x81, 0x11, 0, 0, 0, 0, 0]],
  ]);
  assert.deepEqual(texts(result, "messages"), [
    "NMT Start, all nodes",
    "Boot-up node 5",
    "Heartbeat node 5: operational",
    "SYNC",
    "TPDO1 node 5: 37 06",
    "EMCY node 5: error 0x8110, register 0x11",
  ]);
  assert.deepEqual(texts(result, "errors"), ["node 5: emergency 0x8110"]);
});

test("SDOs: an expedited write and read, a device name, and an abort", () => {
  const result = read([
    [0x605, [0x2b, 0x17, 0x10, 0x00, 0xe8, 0x03, 0, 0]],
    [0x585, [0x60, 0x17, 0x10, 0x00, 0, 0, 0, 0]],
    [0x605, [0x40, 0x08, 0x10, 0x00, 0, 0, 0, 0]],
    [0x585, [0x43, 0x08, 0x10, 0x00, 0x4d, 0x4f, 0x54, 0x52]],
    [0x605, [0x40, 0x00, 0x20, 0x01, 0, 0, 0, 0]],
    [0x585, [0x80, 0x00, 0x20, 0x01, 0x00, 0x00, 0x02, 0x06]],
  ]);
  assert.deepEqual(texts(result, "sdo"), [
    "write 0x1017:0 Producer heartbeat time ← 0x03E8",
    "written 0x1017:0 Producer heartbeat time",
    "read 0x1008:0 Device name",
    "0x1008:0 Device name = 0x52544F4D 'MOTR'",
    "read 0x2000:1 manufacturer",
    "abort 0x2000:1 manufacturer: object does not exist",
  ]);
  assert.deepEqual(texts(result, "errors"), ["SDO node 5: object does not exist"]);
});
