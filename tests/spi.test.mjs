import assert from "node:assert/strict";
import { test } from "node:test";
import spi from "../protocols/spi/spi.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** A byte in mode 0: each bit set while SCK is low, and read as it rises. */
function byte(bus, mosi) {
  for (let bit = 7; bit >= 0; bit--) bus.hold(3, { sck: 0, mosi: (mosi >> bit) & 1 }).hold(5, { sck: 1 });
  bus.hold(3, { sck: 0 });
}

test("words while the chip is selected, and none from clocks while it is not", () => {
  // The capture starts with the chip selected already.
  const bus = new Bus({ sck: 0, cs: 0, mosi: 0 }).hold(5);
  byte(bus, 0xa5);
  bus.hold(10, { cs: 1 });
  byte(bus, 0xff);
  bus.hold(10, { cs: 0 });
  byte(bus, 0x3c);
  bus.hold(10, { cs: 1 }).hold(10);
  const result = decode(spi, bus, 1_000_000);
  assert.deepEqual(texts(result, "mosi"), ["0xA5", "0x3C"]);
  assert.deepEqual(texts(result, "errors"), []);
});
