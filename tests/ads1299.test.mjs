import assert from "node:assert/strict";
import { test } from "node:test";
import ads1299 from "../protocols/ads1299/ads1299.js";
import spi from "../protocols/spi/spi.js";
import { run } from "../tools/engine.ts";
import { Bus, decode, texts } from "./helpers.mjs";

/** One selection of the chip in SPI mode 1: each bit set as SCK rises and read as it falls, MSB first. */
function select(bus, pairs) {
  bus.hold(10, { cs: 0 });
  for (const [mosi, miso] of pairs) {
    for (let bit = 7; bit >= 0; bit--) {
      bus.hold(2, { sck: 1 }).hold(3, { mosi: (mosi >> bit) & 1, miso: (miso >> bit) & 1 }).hold(5, { sck: 0 });
    }
  }
  bus.hold(5).hold(20, { cs: 1 });
}

/** A data frame's words on MISO, with zeros on MOSI: the status, then each channel. */
function frame(status, codes) {
  const words = [status, ...codes.map((code) => code & 0xffffff)];
  return words.flatMap((word) => [(word >> 16) & 0xff, (word >> 8) & 0xff, word & 0xff].map((byte) => [0, byte]));
}

/** SPI first, as sigNIMA runs it, then the ADS1299 on what it found. */
function decodeBus(bus, options = {}) {
  const words = decode(spi, bus, 1_000_000, { mode: 1 });
  const result = run(ads1299, { signals: {}, samplerate: 1_000_000, samples: bus.at, options, input: words.outputs });
  if (result.problem) throw new Error(result.problem);
  return result;
}

const idle = () => new Bus({ sck: 0, cs: 1, mosi: 0, miso: 0 }).hold(20);

test("commands, and registers written and read, with what they say", () => {
  const bus = idle();
  select(bus, [[0x11, 0]]);
  select(bus, [[0x45, 0], [0x00, 0], [0x00, 0]]);
  select(bus, [[0x20, 0], [0x01, 0], [0, 0x3e], [0, 0x96]]);
  select(bus, [[0x08, 0]]);
  const result = decodeBus(bus);
  assert.deepEqual(texts(result, "commands"), ["SDATAC", "WREG CH1SET", "RREG ID to CONFIG1", "START"]);
  assert.deepEqual(texts(result, "registers"), [
    "CH1SET ← 0x00: on, gain 1, normal",
    "ID = 0x3E: ADS1299, 8 channels",
    "CONFIG1 = 0x96: 250 SPS, daisy chain",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a data frame: the status, and each channel in µV at its own gain", () => {
  const bus = idle();
  // CH1 at gain 1, the others at 24, as after a reset.
  select(bus, [[0x11, 0]]);
  select(bus, [[0x45, 0], [0x00, 0], [0x00, 0]]);
  select(bus, [[0x10, 0]]);
  select(bus, frame(0xc00000, [256, -1, 0x7fffff, 0, 0, 0, 0, 0]));
  select(bus, frame(0xc01005, [0, 0, 0, 0, 0, 0, 0, -0x800000]));
  const result = decodeBus(bus);
  assert.deepEqual(texts(result, "commands"), ["SDATAC", "WREG CH1SET", "RDATAC"]);
  assert.deepEqual(texts(result, "status"), ["leads on, GPIO 0x0", "lead off: CH1, GPIO 0x5"]);
  assert.deepEqual(texts(result, "ch1"), ["137.33 µV", "0.00 µV"]);
  assert.deepEqual(texts(result, "ch2"), ["-0.02 µV", "0.00 µV"]);
  assert.deepEqual(texts(result, "ch3"), ["187.500 mV", "0.00 µV"]);
  assert.deepEqual(texts(result, "ch8"), ["0.00 µV", "-187.500 mV"]);
  assert.deepEqual(texts(result, "errors"), []);
  // A decoder on top gets each frame's codes and voltages.
  const frames = result.outputs.filter((output) => output.value.codes);
  assert.equal(frames.length, 2);
  assert.deepEqual(frames[0].value.codes, [256, -1, 0x7fffff, 0, 0, 0, 0, 0]);
});

test("a 4-channel chip, as its ID says, and a short frame is said to be short", () => {
  const bus = idle();
  select(bus, [[0x11, 0]]);
  select(bus, [[0x20, 0], [0x00, 0], [0, 0x3c]]);
  select(bus, [[0x10, 0]]);
  select(bus, frame(0xc00000, [1, 2, 3, 4]));
  select(bus, frame(0xc00000, [1, 2]));
  const result = decodeBus(bus);
  assert.deepEqual(texts(result, "registers"), ["ID = 0x3C: ADS1299, 4 channels"]);
  assert.equal(texts(result, "ch4").length, 1);
  assert.deepEqual(texts(result, "ch5"), []);
  assert.deepEqual(texts(result, "errors"), ["a data frame of 9 bytes, not 15"]);
});

test("the gain chosen holds, whatever CHnSET says, and RDATA reads one frame", () => {
  const bus = idle();
  select(bus, [[0x11, 0]]);
  select(bus, [[0x45, 0], [0x00, 0], [0x00, 0]]);
  select(bus, [[0x12, 0], ...frame(0xc00000, [256, 0, 0, 0, 0, 0, 0, 0])]);
  const result = decodeBus(bus, { gain: "24" });
  assert.deepEqual(texts(result, "commands"), ["SDATAC", "WREG CH1SET", "RDATA"]);
  assert.deepEqual(texts(result, "ch1"), ["5.72 µV"]);
});
