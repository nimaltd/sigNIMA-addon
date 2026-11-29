import assert from "node:assert/strict";
import { test } from "node:test";
import sx from "../protocols/sx127x/sx127x.js";
import spi from "../protocols/spi/spi.js";
import { decodeOn, spiBus, spiSelect, texts } from "./helpers.mjs";

const read = (bus, options = {}) => decodeOn(sx, spi, bus, 1_000_000, { options });

test("LoRa set up: mode, 868 MHz, bandwidth and spreading factor, and the version read", () => {
  const bus = spiBus();
  spiSelect(bus, [[0x42, 0], [0, 0x12]]);
  spiSelect(bus, [0x81, 0x80]);
  // 868 MHz: 868e6 * 2^19 / 32e6 = 0xD90000.
  spiSelect(bus, [0x86, 0xd9, 0x00, 0x00]);
  spiSelect(bus, [0x9d, 0x72, 0x74]);
  spiSelect(bus, [0x81, 0x81]);
  const result = read(bus);
  assert.deepEqual(texts(result, "registers"), [
    "RegVersion = 0x12: SX1276/77/78/79",
    "RegOpMode ← 0x80: LoRa, SLEEP, HF",
    "RegFrfMsb ← 0xD9",
    "RegFrfMid ← 0x00",
    "RegFrfLsb ← 0x00",
    "RegModemConfig1 ← 0x72: BW 125 kHz, CR 4/5, explicit header",
    "RegModemConfig2 ← 0x74: SF 7, CRC on",
    "RegOpMode ← 0x81: LoRa, STDBY, HF",
  ]);
  assert.deepEqual(texts(result, "radio"), ["SLEEP", "868.000 MHz", "STDBY"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a payload into the FIFO, as text, and the IRQ flags after a bad packet", () => {
  const bus = spiBus();
  spiSelect(bus, [0x81, 0x80]);
  spiSelect(bus, [0x80, 0x48, 0x69]);
  spiSelect(bus, [[0x12, 0], [0, 0x60]]);
  const result = read(bus, { text: true });
  assert.deepEqual(texts(result, "fifo"), ["'H'", "'i'"]);
  assert.ok(texts(result, "registers").includes("FIFO write: 2 bytes"));
  assert.ok(texts(result, "registers").includes("RegIrqFlags = 0x60: PayloadCrcError RxDone"));
  assert.deepEqual(texts(result, "errors"), ["payload CRC error"]);
});
