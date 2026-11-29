import assert from "node:assert/strict";
import { test } from "node:test";
import tmc from "../protocols/tmc2209/tmc2209.js";
import uart from "../protocols/uart/uart.js";
import { Bus, decodeOn, texts, uartBytes } from "./helpers.mjs";

function crc8(bytes) {
  let crc = 0;
  for (let byte of bytes) {
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc >> 7) ^ (byte & 1)) ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
      byte >>= 1;
    }
  }
  return crc;
}
const withCrc = (bytes) => [...bytes, crc8(bytes)];
const be32 = (value) => [value >>> 24, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];

test("a write, a read request, the driver's reply, and a CRC that is wrong", () => {
  const bus = new Bus({ rx: 1 }).hold(100);
  // IHOLD 8/32, IRUN 31/32, hold delay 1.
  uartBytes(bus, "rx", withCrc([0x05, 0x00, 0x90, ...be32(0x00011f07)]));
  bus.hold(200);
  uartBytes(bus, "rx", withCrc([0x05, 0x00, 0x6c]));
  bus.hold(200);
  // CHOPCONF: 16 microsteps, interpolated, TOFF 3.
  uartBytes(bus, "rx", withCrc([0x05, 0xff, 0x6c, ...be32(0x14000053)]));
  bus.hold(200);
  uartBytes(bus, "rx", [0x05, 0x00, 0x06, 0x00]);
  bus.hold(100);
  const result = decodeOn(tmc, uart, bus, 1_000_000, { underOptions: { baud: 100_000 } });
  assert.deepEqual(texts(result, "datagrams"), ["Write IHOLD_IRUN, driver 0", "Read CHOPCONF, driver 0", "Reply CHOPCONF", "Read IOIN, driver 0"]);
  assert.deepEqual(texts(result, "registers"), [
    "IHOLD_IRUN ← 0x00011F07: hold 8/32, run 32/32, hold delay 1",
    "CHOPCONF = 0x14000053: 16 microsteps, interpolate to 256, TOFF 3, HSTRT 5, HEND 0",
  ]);
  assert.equal(texts(result, "errors").length, 1);
});
