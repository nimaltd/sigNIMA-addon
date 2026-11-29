import assert from "node:assert/strict";
import { test } from "node:test";
import lcd from "../protocols/hd44780/hd44780.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** One E pulse with a nibble on D4 to D7, or a byte on D0 to D7. */
function pulse(bus, rs, value, eight = false) {
  const lines = eight
    ? Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((bit) => [`d${bit}`, (value >> bit) & 1]))
    : { d4: value & 1, d5: (value >> 1) & 1, d6: (value >> 2) & 1, d7: (value >> 3) & 1 };
  return bus.hold(5, { rs, ...lines }).hold(5, { e: 1 }).hold(5, { e: 0 }).hold(40);
}
const byte4 = (bus, rs, value) => pulse(pulse(bus, rs, value >> 4), rs, value & 15);

test("4 bits: the start-up nibbles, set up, the cursor moved, and text", () => {
  const bus = new Bus({ rs: 0, e: 0, d4: 0, d5: 0, d6: 0, d7: 0 }).hold(20);
  pulse(bus, 0, 0x3);
  pulse(bus, 0, 0x3);
  pulse(bus, 0, 0x3);
  pulse(bus, 0, 0x2);
  byte4(bus, 0, 0x28);
  byte4(bus, 0, 0x0c);
  byte4(bus, 0, 0x01);
  byte4(bus, 0, 0xc4);
  for (const character of "Hi!") byte4(bus, 1, character.charCodeAt(0));
  byte4(bus, 0, 0x80);
  const result = decode(lcd, bus, 1_000_000);
  assert.deepEqual(texts(result, "instructions"), [
    "function set: 8-bit, 1 line, 5x8 dots (8-bit start-up)",
    "function set: 8-bit, 1 line, 5x8 dots (8-bit start-up)",
    "function set: 8-bit, 1 line, 5x8 dots (8-bit start-up)",
    "function set: 4-bit, 1 line, 5x8 dots (8-bit start-up)",
    "function set: 4-bit, 2 lines, 5x8 dots",
    "display on, cursor off, blink off",
    "clear display",
    "cursor to line 2, column 5",
    "cursor to line 1, column 1",
  ]);
  assert.deepEqual(texts(result, "characters"), ["'H'", "'i'", "'!'"]);
  assert.deepEqual(texts(result, "text"), ['"Hi!"']);
});

test("8 bits, a custom character, and the busy flag read", () => {
  const bus = new Bus({ rs: 0, rw: 0, e: 0, d0: 0, d1: 0, d2: 0, d3: 0, d4: 0, d5: 0, d6: 0, d7: 0 }).hold(20);
  pulse(bus, 0, 0x38, true);
  bus.hold(5, { rw: 1 });
  pulse(bus, 0, 0x85, true);
  bus.hold(5, { rw: 0 });
  pulse(bus, 0, 0x94, true);
  pulse(bus, 1, 0x01, true);
  pulse(bus, 0, 0x01, true);
  const result = decode(lcd, bus, 1_000_000, { columns: 20 });
  assert.deepEqual(texts(result, "instructions"), [
    "function set: 8-bit, 2 lines, 5x8 dots",
    "busy flag: busy, address 0x05",
    "cursor to line 3, column 1",
    "clear display",
  ]);
  assert.deepEqual(texts(result, "characters"), ["[1]"]);
  assert.deepEqual(texts(result, "text"), ['"[1]"']);
});
