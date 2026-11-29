import assert from "node:assert/strict";
import { test } from "node:test";
import onewire from "../protocols/onewire/onewire.js";
import { Bus, decode, texts } from "./helpers.mjs";

function crc8(bytes) {
  let crc = 0;
  for (const byte of bytes) {
    let value = byte;
    for (let bit = 0; bit < 8; bit++) {
      const mix = (crc ^ value) & 1;
      crc >>= 1;
      if (mix) crc ^= 0x8c;
      value >>= 1;
    }
  }
  return crc;
}

/** The bus at a million samples a second: a reset with a presence pulse, then bytes LSB first. */
function reset(bus, presence = true) {
  bus.hold(500, { owr: 0 }).hold(30, { owr: 1 });
  if (presence) bus.hold(120, { owr: 0 }).hold(330, { owr: 1 });
  else bus.hold(450, { owr: 1 });
}
function bytes(bus, values) {
  for (const value of values) {
    for (let bit = 0; bit < 8; bit++) {
      if ((value >> bit) & 1) bus.hold(5, { owr: 0 }).hold(60, { owr: 1 });
      else bus.hold(60, { owr: 0 }).hold(5, { owr: 1 });
    }
  }
}

test("1-Wire reads a reset, the presence pulse, Read ROM and its code, and a command", () => {
  const code = [0x28, 0xff, 0x64, 0x1e, 0x0f, 0x3a, 0x02];
  const bus = new Bus({ owr: 1 }).hold(100);
  reset(bus);
  bytes(bus, [0x33, ...code, crc8(code)]);
  reset(bus);
  bytes(bus, [0xcc, 0x44]);
  // No device answers this reset: that is known once the next slot begins.
  reset(bus, false);
  bytes(bus, [0xcc]);
  bus.hold(100);
  const result = decode(onewire, bus, 1_000_000);
  assert.deepEqual(texts(result, "resets"), ["Reset", "Presence", "Reset", "Presence", "Reset"]);
  assert.deepEqual(texts(result, "commands"), ["Read ROM", "ROM 28-023A0F1E64FF", "Skip ROM", "Convert T", "Skip ROM"]);
  assert.deepEqual(texts(result, "errors"), ["No presence pulse"]);
});

test("a ROM code whose CRC is wrong is said so", () => {
  const bus = new Bus({ owr: 1 }).hold(100);
  reset(bus);
  bytes(bus, [0x55, 0x28, 1, 2, 3, 4, 5, 6, 0x00]);
  bus.hold(100);
  const result = decode(onewire, bus, 1_000_000);
  assert.match(texts(result, "commands")[1], /CRC wrong/);
});
