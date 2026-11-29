import assert from "node:assert/strict";
import { test } from "node:test";
import nrf from "../protocols/nrf24l01/nrf24l01.js";
import spi from "../protocols/spi/spi.js";
import { decodeOn, spiBus, spiSelect, texts } from "./helpers.mjs";

const read = (bus, options = {}) => decodeOn(nrf, spi, bus, 1_000_000, { options });

test("registers written and read, with what they say, and STATUS with each command", () => {
  const bus = spiBus();
  spiSelect(bus, [[0x20, 0x0e], 0x0e]);
  spiSelect(bus, [[0x25, 0x0e], 76]);
  spiSelect(bus, [[0x26, 0x0e], 0x26]);
  spiSelect(bus, [[0x30, 0x0e], 0xe7, 0xe6, 0xe5, 0xe4, 0xe3]);
  spiSelect(bus, [[0x07, 0x4e], [0xff, 0x4e]]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), [
    "W_REGISTER CONFIG",
    "W_REGISTER RF_CH",
    "W_REGISTER RF_SETUP",
    "W_REGISTER TX_ADDR",
    "R_REGISTER STATUS",
  ]);
  assert.deepEqual(texts(result, "registers"), [
    "CONFIG ← 0x0E: power up, TX, CRC 2 bytes",
    "RF_CH ← 0x4C: channel 76, 2476 MHz",
    "RF_SETUP ← 0x26: 250 kbps, 0 dBm",
    "TX_ADDR ← 0xE3E4E5E6E7",
    "STATUS = 0x4E: RX_DR, RX empty",
  ]);
  assert.equal(texts(result, "status")[0], "RX empty");
  assert.equal(texts(result, "status")[4], "RX_DR, RX empty");
  assert.deepEqual(texts(result, "errors"), []);
});

test("payloads sent and received, as text when asked, and a payload too long", () => {
  const bus = spiBus();
  spiSelect(bus, [0xa0, 0x48, 0x69]);
  spiSelect(bus, [[0x60, 0x40], [0, 2]]);
  spiSelect(bus, [[0x61, 0x40], [0, 0x4f], [0, 0x6b]]);
  spiSelect(bus, [0xe1]);
  spiSelect(bus, [0xa0, ...Array(33).fill(0)]);
  const result = read(bus, { text: true });
  assert.deepEqual(texts(result, "commands"), ["W_TX_PAYLOAD: 2 bytes", "R_RX_PL_WID: 2 bytes", "R_RX_PAYLOAD: 2 bytes", "FLUSH_TX", "W_TX_PAYLOAD: 33 bytes"]);
  assert.deepEqual(texts(result, "payload").slice(0, 4), ["'H'", "'i'", "'O'", "'k'"]);
  assert.deepEqual(texts(result, "errors"), ["33 bytes: a payload holds 32"]);
  const received = result.outputs.find((output) => output.value.command === "R_RX_PAYLOAD");
  assert.deepEqual(received.value.payload, [0x4f, 0x6b]);
});
