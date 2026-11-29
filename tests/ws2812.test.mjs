import assert from "node:assert/strict";
import { test } from "node:test";
import ws2812 from "../protocols/ws2812/ws2812.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** LEDs as the wire carries them, at 100 MHz: GRB, MSB first, 0.4 or 0.8 µs high in each 1.25 µs. */
function leds(bus, colours) {
  for (const [red, green, blue] of colours) {
    for (const value of [green, red, blue]) {
      for (let bit = 7; bit >= 0; bit--) {
        const one = (value >> bit) & 1;
        bus.hold(one ? 80 : 40, { din: 1 }).hold(one ? 45 : 85, { din: 0 });
      }
    }
  }
}

test("WS2812 reads each LED's colour, and the latch", () => {
  const bus = new Bus({ din: 0 }).hold(100);
  leds(bus, [
    [0xff, 0x00, 0x80],
    [0x12, 0x34, 0x56],
  ]);
  bus.hold(6000, { din: 0 });
  leds(bus, [[0x01, 0x02, 0x03]]);
  bus.hold(100, { din: 0 });
  const result = decode(ws2812, bus, 100_000_000);
  assert.deepEqual(texts(result, "leds"), ["0 #FF0080", "1 #123456", "0 #010203"]);
  assert.deepEqual(texts(result, "latches"), ["Latch, 2 LEDs"]);
  assert.deepEqual(texts(result, "errors"), []);
  assert.deepEqual(result.outputs[0].value, { led: 0, red: 0xff, green: 0, blue: 0x80, white: undefined });
});
