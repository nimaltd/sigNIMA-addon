import assert from "node:assert/strict";
import { test } from "node:test";
import midi from "../protocols/midi/midi.js";
import uart from "../protocols/uart/uart.js";
import { Bus, decodeOn, texts, uartBytes } from "./helpers.mjs";

test("notes with running status, a controller, a program, pitch bend, a clock inside a message, and SysEx", () => {
  // 31250 baud at 1 MHz: 32 samples a bit.
  const bus = new Bus({ rx: 1 }).hold(100);
  uartBytes(bus, "rx", [0x90, 60, 100, 64, 90, 60, 0, 0xb0, 64, 127, 0xc1, 4, 0xe0, 0x00, 0xf8, 0x40, 0xf0, 0x43, 0x10, 0x4c, 0xf7, 0x45], { bit: 32 });
  bus.hold(100);
  const result = decodeOn(midi, uart, bus, 1_000_000, { underOptions: { baud: 31250 } });
  assert.deepEqual(texts(result, "messages"), [
    "Ch 1: Note on C4, velocity 100",
    "Ch 1: Note on E4, velocity 90",
    "Ch 1: Note off C4",
    "Ch 1: Control 64 sustain = 127",
    "Ch 2: Program 5",
    "Clock",
    "Ch 1: Pitch bend 0",
    "SysEx Yamaha: 3 bytes",
  ]);
  assert.deepEqual(texts(result, "errors"), ["data 0x45 with no status before it"]);
});
