import assert from "node:assert/strict";
import { test } from "node:test";
import jtag from "../protocols/jtag/jtag.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** Clocks of 10 samples: TMS, TDI and TDO change as TCK falls, and are read as it rises. */
function clocks(steps) {
  const bus = new Bus({ tck: 0, tms: 1, tdi: 0, tdo: 0 }).hold(10);
  for (const [tms, tdi = 0, tdo = 0] of steps) bus.hold(5, { tck: 0, tms, tdi, tdo }).hold(5, { tck: 1 });
  return bus.hold(10, { tck: 0 });
}

const lsb = (value, count) => Array.from({ length: count }, (_, index) => Math.floor(value / 2 ** index) % 2);

test("JTAG follows the TAP, and reads IR and DR in and out", () => {
  const ir = lsb(0xe, 4);
  const irOut = lsb(0x1, 4);
  const dr = lsb(0x4ba00477, 32);
  const steps = [
    [0],
    // To Shift-IR: Select-DR, Select-IR, Capture-IR, Shift-IR.
    [1],
    [1],
    [0],
    [0],
    ...ir.map((bit, index) => [index === 3 ? 1 : 0, bit, irOut[index]]),
    [1],
    [0],
    // To Shift-DR, and an IDCODE out.
    [1],
    [0],
    [0],
    ...dr.map((bit, index) => [index === 31 ? 1 : 0, 0, bit]),
    [1],
    [0],
  ];
  const result = decode(jtag, clocks(steps), 1_000_000);
  assert.deepEqual(texts(result, "ir"), ["0xE, out 0x1 (4 bits)"]);
  assert.deepEqual(texts(result, "tdo"), ["0x4BA00477 (32 bits)"]);
  assert.deepEqual(texts(result, "tdi"), ["0x00000000 (32 bits)"]);
  const states = texts(result, "states");
  assert.deepEqual(states.slice(0, 6), ["Test-Logic-Reset", "Run-Test/Idle", "Select-DR-Scan", "Select-IR-Scan", "Capture-IR", "Shift-IR"]);
  assert.ok(states.includes("Update-DR"));
});
