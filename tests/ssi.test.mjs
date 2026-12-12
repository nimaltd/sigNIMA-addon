import assert from "node:assert/strict";
import { test } from "node:test";
import ssi from "../protocols/ssi.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** One read at 500 kHz of a 10 MHz capture: the first fall latches, and each rise puts out the next bit; one clock more than bits. */
function read(bus, bits) {
  bus.hold(10, { clk: 0 });
  for (const bit of bits) bus.hold(2, { clk: 1 }).hold(8, { data: bit }).hold(10, { clk: 0 });
  return bus.hold(2, { clk: 1 }).hold(200, { data: 0 }).hold(200, { data: 1 });
}
const word = (value, size) => Array.from({ length: size }, (_, at) => Math.floor(value / 2 ** (size - 1 - at)) % 2);
const gray = (value) => value ^ (value >> 1);
const idle = () => new Bus({ clk: 1, data: 1 }).hold(200);
const run = (bus, options) => decode(ssi, bus, 10_000_000, options);

test("a single-turn encoder in Gray code, read twice", () => {
  const result = run(read(read(idle(), word(gray(4711), 13)), word(gray(4712), 13)));
  assert.deepEqual(texts(result, "position"), ["4711 (207.026°)", "4712 (207.070°)"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("turns, binary and status bits; Gray code runs over turns and position", () => {
  const whole = 5 * 8192 + 4096;
  assert.deepEqual(texts(run(read(idle(), word(gray(whole), 25)), { turns: 12 }), "position"), ["turn 5, 4096 (180.000°)"]);
  const linear = run(read(idle(), [...word(1234, 13), 1, 0]), { code: "binary", extra: 2, encoder: "linear" });
  assert.deepEqual(texts(linear, "position"), ["1234, status 10"]);
});

test("a read with too few clocks is told, and one the capture begins inside is left out", () => {
  assert.deepEqual(texts(run(read(read(idle(), word(0, 10)), word(0, 13))), "errors"), ["11 of 13 bits: too few clocks"]);
  assert.deepEqual(texts(run(read(read(new Bus({ clk: 1, data: 1 }).hold(5), word(99, 13)), word(gray(7), 13))), "position"), ["7 (0.308°)"]);
});
