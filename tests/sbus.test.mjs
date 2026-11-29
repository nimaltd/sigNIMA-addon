import assert from "node:assert/strict";
import { test } from "node:test";
import sbus from "../protocols/sbus/sbus.js";
import uart from "../protocols/uart/uart.js";
import { Bus, decodeOn, texts, uartBytes } from "./helpers.mjs";

/** A frame: 0x0F, 16 channels of 11 bits packed LSB first, flags, footer. */
function frame(channels, flags = 0) {
  const data = new Array(22).fill(0);
  channels.forEach((value, channel) => {
    for (let bit = 0; bit < 11; bit++) if (value & (1 << bit)) data[Math.floor((channel * 11 + bit) / 8)] |= 1 << ((channel * 11 + bit) % 8);
  });
  return [0x0f, ...data, flags, 0x00];
}

test("two frames: sticks at their middle and ends, then failsafe", () => {
  // 100000 baud at 1 MHz: 10 samples a bit; inverted, even parity, 2 stop bits.
  const bus = new Bus({ rx: 0 }).hold(500);
  const sticks = [992, 992, 172, 1811, ...new Array(12).fill(992)];
  uartBytes(bus, "rx", frame(sticks), { parity: "even", stop: 2, invert: true });
  bus.hold(3000);
  uartBytes(bus, "rx", frame(sticks, 0x0c | 0x01), { parity: "even", stop: 2, invert: true });
  bus.hold(500);
  const options = { baud: 100_000, parity: "even", stop: 2, invert: true };
  const result = decodeOn(sbus, uart, bus, 1_000_000, { underOptions: options });
  assert.deepEqual(texts(result, "frames"), ["CH17 0, CH18 0", "frame lost, failsafe, CH17 1, CH18 0"]);
  assert.equal(texts(result, "channels")[0].split(" ").slice(0, 4).join(" "), "1:992 2:992 3:172 4:1811");
  assert.deepEqual(texts(result, "errors"), ["failsafe: the receiver lost the transmitter"]);
  const inMicros = decodeOn(sbus, uart, bus, 1_000_000, { underOptions: options, options: { show: "µs" } });
  assert.equal(texts(inMicros, "channels")[0].split(" ").slice(0, 4).join(" "), "1:1500 2:1500 3:988 4:2012");
});
