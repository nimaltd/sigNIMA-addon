import assert from "node:assert/strict";
import { test } from "node:test";
import dshot from "../protocols/dshot/dshot.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** A frame: 11 bits of throttle, the telemetry bit, the CRC; each bit high for 3/4 or 3/8 of it. */
function frame(bus, throttle, { telemetry = 0, bit = 40, inverted = false, spoil = false } = {}) {
  const data = (throttle << 1) | telemetry;
  let crc = (data ^ (data >> 4) ^ (data >> 8)) & 15;
  if (inverted) crc = ~crc & 15;
  if (spoil) crc ^= 1;
  const value = (data << 4) | crc;
  const on = inverted ? 0 : 1;
  for (let index = 15; index >= 0; index--) {
    const high = (value >> index) & 1 ? bit * 0.75 : bit * 0.375;
    bus.hold(high, { signal: on }).hold(bit - high, { signal: 1 - on });
  }
  return bus.hold(bit * 30, { signal: 1 - on });
}

test("DShot600 at 24 MHz: throttle, a command, the telemetry bit, and a CRC that is wrong", () => {
  // 1.667 µs a bit at 24 MHz: 40 samples.
  const bus = new Bus({ signal: 0 }).hold(200);
  frame(bus, 1048);
  frame(bus, 0);
  frame(bus, 10, { telemetry: 1 });
  frame(bus, 2047, { spoil: true });
  const result = decode(dshot, bus, 24_000_000);
  assert.deepEqual(texts(result, "frames"), ["DShot600 throttle 1048 (50.0 %)", "DShot600 disarmed", "DShot600 command 10: 3D mode on, telemetry asked", "DShot600 throttle 2047 (100.0 %)"]);
  assert.equal(texts(result, "errors").length, 1);
  assert.match(texts(result, "errors")[0], /^CRC \d+, not \d+$/);
});

test("bidirectional DShot300: inverted, its CRC inverted", () => {
  const bus = new Bus({ signal: 1 }).hold(200);
  frame(bus, 548, { bit: 80, inverted: true });
  bus.hold(2000);
  const result = decode(dshot, bus, 24_000_000, { bidirectional: true });
  assert.deepEqual(texts(result, "frames"), ["DShot300 throttle 548 (25.0 %)"]);
  assert.deepEqual(texts(result, "errors"), []);
});
