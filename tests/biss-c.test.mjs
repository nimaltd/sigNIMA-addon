import assert from "node:assert/strict";
import { test } from "node:test";
import biss from "../protocols/biss-c.js";
import { Bus, decode, texts } from "./helpers.mjs";

// Answers of real encoders, 64 bits of SLO on 64 clocks of MA, from RLS's application note E201D02.
const LINEAR_32 = "c0040030320ffac0";
const TURNS_16_19 = "c0010000c3298dc0";
const ROTARY_19 = "c0014328ff300000";

/** One read at 1 MHz of a 20 MHz capture: each bit stands from a little after one rise of MA to a little after the next. */
function read(bus, answer, clocks = 64) {
  const bits = [...answer].flatMap((digit) => [3, 2, 1, 0].map((bit) => (parseInt(digit, 16) >> bit) & 1));
  for (const bit of bits.slice(0, clocks)) bus.hold(3).hold(7, { slo: bit }).hold(10, { ma: 0 }).hold(0, { ma: 1 });
  return bus.hold(400, { ma: 1 }).hold(400, { slo: 1 });
}
const idle = () => new Bus({ ma: 1, slo: 1 }).hold(400);
const run = (bus, options) => decode(biss, bus, 20_000_000, options);

test("real encoders' positions are read, their CRCs right", () => {
  const rotary = run(read(read(idle(), ROTARY_19), ROTARY_19));
  assert.deepEqual(texts(rotary, "position"), ["275087 (188.887°)", "275087 (188.887°)"]);
  assert.deepEqual(texts(rotary, "errors"), []);
  const turns = run(read(idle(), TURNS_16_19), { turns: 16 });
  assert.deepEqual(texts(turns, "position"), ["turn 1, 275096 (188.893°)"]);
  assert.deepEqual(texts(turns, "errors"), []);
  const linear = run(read(idle(), LINEAR_32), { bits: 32, encoder: "linear" });
  assert.deepEqual(texts(linear, "position"), ["1579271"]);
  assert.deepEqual(linear.outputs[0].value, { position: 1579271, turn: null, error: false, warning: false, ok: true });
});

test("the wrong number of bits, a cut frame and a silent encoder are told", () => {
  assert.deepEqual(texts(run(read(idle(), ROTARY_19), { bits: 18 }), "errors"), ["CRC 0x39, not 0x19: are the position bits right?"]);
  assert.deepEqual(texts(run(read(read(idle(), ROTARY_19, 30), ROTARY_19)), "errors"), ["13 of 27 bits: too few clocks on MA"]);
  assert.deepEqual(texts(run(read(read(idle(), "ffffffffffffffff"), ROTARY_19)), "errors"), ["No answer: SLO stayed high"]);
});

test("a capture that begins inside a frame waits for the next", () => {
  const bus = read(read(new Bus({ ma: 1, slo: 1 }), ROTARY_19.slice(2) + "00"), ROTARY_19);
  assert.deepEqual(texts(run(bus), "position"), ["275087 (188.887°)"]);
});
