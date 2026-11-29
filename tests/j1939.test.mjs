import assert from "node:assert/strict";
import { test } from "node:test";
import can from "../protocols/can/can.js";
import j1939 from "../protocols/j1939/j1939.js";
import { canFrames, decodeOn, texts } from "./helpers.mjs";

/** A 29-bit ID: priority, PGN and source. */
const idOf = (priority, pgn, source, destination = 0xff) => {
  const pf = (pgn >> 8) & 0xff;
  const ps = pf >= 240 ? pgn & 0xff : destination;
  return priority * 2 ** 26 + ((pgn >> 16) & 3) * 2 ** 24 + pf * 2 ** 16 + ps * 2 ** 8 + source;
};
// 250 kbit/s, as J1939 runs: 40 samples a bit at 10 MHz.
const read = (frames) => decodeOn(j1939, can, canFrames(frames.map(([id, data]) => ({ id, ext: true, data })), 40), 10_000_000, { underOptions: { rate: 250000 } });

test("engine speed, coolant, a request, and DM1 put back together from a BAM", () => {
  const dm1 = [0x40, 0xff, 0x6e, 0x00, 0x03, 0x01, 0xbe, 0x00, 0x00, 0x02];
  const result = read([
    [idOf(3, 61444, 0x00), [0xff, 0xff, 0x82, 0x40, 0x38, 0xff, 0xff, 0xff]],
    [idOf(6, 65262, 0x00), [0x7d, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]],
    [idOf(6, 59904, 0xf9, 0x00), [0xee, 0xfe, 0x00]],
    [idOf(7, 60416, 0x00), [32, dm1.length, 0, 2, 0xff, 0xca, 0xfe, 0x00]],
    [idOf(7, 60160, 0x00), [1, ...dm1.slice(0, 7)]],
    [idOf(7, 60160, 0x00), [2, ...dm1.slice(7), 0xff, 0xff, 0xff, 0xff]],
  ]);
  assert.deepEqual(texts(result, "messages").slice(0, 3), [
    "PGN 61444 EEC1, 0x00 → all, priority 3",
    "PGN 65262 ET1, 0x00 → all, priority 6",
    "PGN 59904 Request, 0xF9 → 0x00, priority 6",
  ]);
  assert.ok(texts(result, "messages").includes("PGN 65226 DM1: 10 bytes put back together"));
  assert.deepEqual(texts(result, "values"), [
    "engine 1800.0 rpm, torque 5 %",
    "coolant 85 °C",
    "asks for PGN 65262 ET1",
    "BAM: PGN 65226 DM1, 10 bytes in 2 packets",
    "packet 1 of 2",
    "packet 2 of 2",
    "lamps: MIL; SPN 110 FMI 3 (voltage high), 1 time; SPN 190 FMI 0 (above normal, most severe), 2 times",
  ]);
});
