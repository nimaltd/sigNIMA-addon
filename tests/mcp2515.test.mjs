import assert from "node:assert/strict";
import { test } from "node:test";
import mcp from "../protocols/mcp2515/mcp2515.js";
import spi from "../protocols/spi/spi.js";
import { decodeOn, spiBus, spiSelect, texts } from "./helpers.mjs";

const read = (bus) => decodeOn(mcp, spi, bus, 1_000_000);

test("reset, configuration through registers, and a mode change", () => {
  const bus = spiBus();
  spiSelect(bus, [0xc0]);
  spiSelect(bus, [0x02, 0x28, 0x05, 0xb1, 0x00]);
  spiSelect(bus, [0x02, 0x0f, 0x00]);
  spiSelect(bus, [0x03, 0x0e, [0, 0x00]]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), ["RESET", "WRITE CNF3 to CNF1", "WRITE CANCTRL", "READ CANSTAT"]);
  assert.deepEqual(texts(result, "registers"), [
    "CNF3 ← 0x05",
    "CNF2 ← 0xB1",
    "CNF1 ← 0x00: SJW 1 TQ, BRP 0",
    "CANCTRL ← 0x00: request normal",
    "CANSTAT = 0x00: normal mode",
  ]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("a standard frame loaded and sent, and an extended one received", () => {
  const bus = spiBus();
  // LOAD TX BUFFER 0 from SIDH: ID 0x123, 3 bytes.
  spiSelect(bus, [0x40, 0x123 >> 3, (0x123 & 7) << 5, 0, 0, 3, 0x11, 0x22, 0x33]);
  spiSelect(bus, [0x81]);
  // READ RX BUFFER 0 from SIDH: ID 0x18DAF110, extended, 2 bytes.
  const id = 0x18daf110;
  const sid = Math.floor(id / 2 ** 18);
  const eid = id % 2 ** 18;
  spiSelect(bus, [0x90, [0, sid >> 3], [0, ((sid & 7) << 5) | 0x08 | (eid >> 16)], [0, (eid >> 8) & 0xff], [0, eid & 0xff], [0, 2], [0, 0xab], [0, 0xcd]]);
  spiSelect(bus, [0xa0, [0, 0x09]]);
  spiSelect(bus, [0x05, 0x2c, 0x01, 0x00]);
  const result = read(bus);
  assert.deepEqual(texts(result, "commands"), ["LOAD TX BUFFER 0", "RTS TX buffer 0", "READ RX BUFFER 0", "READ STATUS", "BIT MODIFY CANINTF"]);
  assert.deepEqual(texts(result, "frames"), ["TX buffer 0: ID 0x123, 3 bytes: 11 22 33", "RX buffer 0: ID 0x18DAF110 (ext), 2 bytes: AB CD"]);
  assert.ok(texts(result, "registers").includes("status 0x09: RX0IF TX0IF"));
  assert.ok(texts(result, "registers").includes("CANINTF: bits 0x01 ← 0x00"));
  const received = result.outputs.find((output) => output.value.buffer === "RX buffer 0");
  assert.equal(received.value.id, 0x18daf110);
  assert.deepEqual(received.value.data, [0xab, 0xcd]);
});
