import assert from "node:assert/strict";
import { test } from "node:test";
import ir from "../protocols/ir-remote/ir-remote.js";
import { Bus, decode, texts } from "./helpers.mjs";

// At 100 kHz, 10 µs a sample. A receiver module's output: low during a burst.
const us = (value) => value / 10;

function nec(bus, address, command, { leader = 9000 } = {}) {
  const value = (address | ((~address & 0xff) << 8) | (command << 16) | ((~command & 0xff) << 24)) >>> 0;
  bus.hold(us(leader), { ir: 0 }).hold(us(4500), { ir: 1 });
  for (let bit = 0; bit < 32; bit++) bus.hold(us(562), { ir: 0 }).hold(us((value >>> bit) & 1 ? 1687 : 562), { ir: 1 });
  return bus.hold(us(562), { ir: 0 }).hold(us(40000), { ir: 1 });
}

function rc5(bus, toggle, address, command) {
  const bits = [1, command & 0x40 ? 0 : 1, toggle, ...[4, 3, 2, 1, 0].map((n) => (address >> n) & 1), ...[5, 4, 3, 2, 1, 0].map((n) => (command >> n) & 1)];
  for (const bit of bits) {
    // A 1: space, then burst; a 0: burst, then space.
    bus.hold(us(889), { ir: bit ? 1 : 0 }).hold(us(889), { ir: bit ? 0 : 1 });
  }
  return bus.hold(us(30000), { ir: 1 });
}

test("NEC codes, a repeat, and Samsung's leader", () => {
  const bus = new Bus({ ir: 1 }).hold(us(10000));
  nec(bus, 0x00, 0x45);
  bus.hold(us(9000), { ir: 0 }).hold(us(2250), { ir: 1 }).hold(us(562), { ir: 0 }).hold(us(40000), { ir: 1 });
  nec(bus, 0x07, 0x02, { leader: 4500 });
  const result = decode(ir, bus, 100_000);
  assert.deepEqual(texts(result, "codes"), ["NEC: address 0x00, command 0x45", "NEC repeat", "Samsung: address 0x07, command 0x02"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("RC5 codes with their toggle bit", () => {
  const bus = new Bus({ ir: 1 }).hold(us(10000));
  rc5(bus, 0, 5, 12);
  rc5(bus, 1, 0, 70);
  const result = decode(ir, bus, 100_000, { protocol: "RC5" });
  assert.deepEqual(texts(result, "codes"), ["RC5: address 5, command 12, toggle 0", "RC5: address 0, command 70, toggle 1"]);
  assert.deepEqual(texts(result, "errors"), []);
});
