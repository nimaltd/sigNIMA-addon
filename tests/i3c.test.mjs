import assert from "node:assert/strict";
import { test } from "node:test";
import i3c from "../protocols/i3c/i3c.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** An I3C bus, driven bit by bit: SDA set while SCL is low, read as it rises. */
class Wire {
  constructor() {
    this.bus = new Bus({ scl: 1, sda: 1 }).hold(10);
  }
  start() {
    this.bus.hold(3, { sda: 1, scl: 1 }).hold(3, { sda: 0 }).hold(3, { scl: 0 });
    return this;
  }
  repeated() {
    this.bus.hold(3, { sda: 1 }).hold(3, { scl: 1 }).hold(3, { sda: 0 }).hold(3, { scl: 0 });
    return this;
  }
  stop() {
    this.bus.hold(3, { sda: 0 }).hold(3, { scl: 1 }).hold(3, { sda: 1 }).hold(10);
    return this;
  }
  bits(values) {
    for (const bit of values) this.bus.hold(2, { sda: bit }).hold(3, { scl: 1 }).hold(2, { scl: 0 });
    return this;
  }
  byte(value, ninth) {
    return this.bits([...[7, 6, 5, 4, 3, 2, 1, 0].map((bit) => (value >> bit) & 1), ninth]);
  }
  address(address, read, ack = true) {
    return this.byte((address << 1) | (read ? 1 : 0), ack ? 0 : 1);
  }
}
const parity = (value) => {
  let ones = 0;
  for (let bit = 0; bit < 8; bit++) ones += (value >> bit) & 1;
  return ones % 2 === 0 ? 1 : 0;
};
const write = (wire, value, spoil = false) => wire.byte(value, parity(value) ^ (spoil ? 1 : 0));

test("a broadcast CCC, a direct GETPID, private writes, and an I2C device on the same bus", () => {
  const wire = new Wire();
  write(wire.start().address(0x7e, false), 0x00);
  write(wire, 0x01).stop();
  write(wire.start().address(0x7e, false), 0x8d);
  wire.repeated().address(0x08, true);
  [0x01, 0x23, 0x45, 0x67, 0x89].forEach((value) => wire.byte(value, 1));
  wire.byte(0xab, 0).stop();
  write(wire.start().address(0x08, false), 0xaa);
  write(wire, 0x55, true).stop();
  wire.start().address(0x50, false).byte(0x10, 0).stop();
  const result = decode(i3c, wire.bus, 1_000_000, { i2c: "0x50" });
  assert.deepEqual(texts(result, "ccc"), ["ENEC", "GETPID"]);
  assert.deepEqual(texts(result, "address"), ["Write broadcast 0x7E", "Write broadcast 0x7E", "Read 0x08", "Write 0x08", "Write 0x50"]);
  assert.deepEqual(texts(result, "data"), ["0x01", "0x01 (more)", "0x23 (more)", "0x45 (more)", "0x67 (more)", "0x89 (more)", "0xAB (end)", "0xAA", "0x55", "0x10 ACK"]);
  assert.deepEqual(texts(result, "errors"), ["T-bit 0: the parity of 0x55 is wrong"]);
});

test("ENTDAA: a target's PID, BCR and DCR, and the dynamic address it gets", () => {
  const wire = new Wire();
  write(wire.start().address(0x7e, false), 0x07);
  wire.repeated().address(0x7e, true);
  const id = (0x123456789abcn << 16n) | (0x07n << 8n) | 0x00n;
  const bits = [];
  for (let bit = 63n; bit >= 0n; bit--) bits.push(Number((id >> bit) & 1n));
  const given = 0x09;
  const addressBits = [6, 5, 4, 3, 2, 1, 0].map((bit) => (given >> bit) & 1);
  const ones = addressBits.filter(Boolean).length;
  wire.bits([...bits, ...addressBits, ones % 2 === 0 ? 1 : 0, 0]);
  wire.repeated().address(0x7e, true, false).stop();
  const result = decode(i3c, wire.bus, 1_000_000);
  assert.deepEqual(texts(result, "ccc"), ["ENTDAA", "PID 0x123456789ABC, BCR 0x07, DCR 0x00", "dynamic address 0x09"]);
  assert.deepEqual(texts(result, "address"), ["Write broadcast 0x7E", "Read broadcast 0x7E", "Read broadcast 0x7E, NACK"]);
  assert.deepEqual(texts(result, "errors"), []);
});
