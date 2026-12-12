import assert from "node:assert/strict";
import { test } from "node:test";
import swo from "../protocols/swo.js";
import { ascii, Bus, decode, texts, uartBytes } from "./helpers.mjs";

const RATE = 20_000_000;
const SYNC = [0, 0, 0, 0, 0, 0x80];
/** Text as ITM_SendChar writes it: a one-byte packet a character, on a port. */
const said = (text, port = 0) => ascii(text).flatMap((byte) => [(port << 3) | 1, byte]);
const uart = (bytes) => decode(swo, uartBytes(new Bus({ swo: 1 }).hold(50), "swo", bytes).hold(50), RATE);

test("printf on port 0 and another port come as lines", () => {
  const result = uart([...SYNC, ...said("Hi"), ...said("x=1\n", 2), ...said(" 5\r\n")]);
  assert.deepEqual(texts(result, "text"), ["port 2: x=1", "Hi 5"]);
  assert.deepEqual(texts(result, "ports").slice(0, 3), ["0: 'H'", "0: 'i'", "2: 'x'"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("the DWT's packets, timestamps and an overflow", () => {
  const result = uart([
    0x0e, 0x0f, 0x10, 0xc0, 0xe4, 0x03, 0x0e, 0x0f, 0x20, 0x30, 0x0e, 0x20, 0x11,
    0x17, 0x34, 0x12, 0x00, 0x08, 0x15, 0x00, 0x8f, 0x78, 0x56, 0x34, 0x12, 0x47, 0x10, 0x00, 0x00, 0x08, 0x05, 0x20, 0x70, 0x0a, 0x34, 0x12,
  ]);
  assert.deepEqual(texts(result, "trace"), [
    "SysTick entered", "SysTick left", "IRQ 272 entered", "PC 0x08001234", "asleep", "watch 0: wrote 0x12345678", "watch 0: PC 0x08000010", "counters wrapped: cycle",
  ]);
  assert.deepEqual(texts(result, "time"), ["+484", "+3"]);
  assert.deepEqual(texts(result, "errors"), ["Overflow: the chip lost some packets"]);
  assert.deepEqual(texts(result, "ports"), ["1: 0x1234"]);
});

test("a sync puts a reader that lost its place back in step", () => {
  // A 4-byte packet that lost two of its bytes takes the sync's first zeros for them.
  const result = uart([0x03, 0x11, 0x22, ...SYNC, ...said("ok\n")]);
  assert.deepEqual(texts(result, "text"), ["ok"]);
});

/** Bytes after one start bit: a 1 is high then low, a 0 low then high, and the line rests low. */
function manchester(bus, bytes, half) {
  const bits = [1, ...bytes.flatMap((byte) => [0, 1, 2, 3, 4, 5, 6, 7].map((bit) => (byte >> bit) & 1))];
  for (const bit of bits) bus.hold(half, { swo: bit }).hold(half, { swo: 1 - bit });
  return bus.hold(half * 6, { swo: 0 });
}

test("Manchester's bytes are the same, at a rate 3 % off too", () => {
  const bytes = said("Hi!\n");
  for (const half of [10, 9.7]) {
    const bus = new Bus({ swo: 0 }).hold(50);
    // Each bit is 200 samples, and the sample rate said makes the decoder expect 200, then 194.
    for (let at = 0; at < bytes.length; at += 8) manchester(bus, bytes.slice(at, at + 8), 100);
    const result = decode(swo, bus, half * 2 * 1_000_000 * 10, { baud: 1_000_000, encoding: "Manchester" });
    assert.deepEqual(texts(result, "text"), ["Hi!"]);
    assert.deepEqual(texts(result, "errors"), []);
  }
});
