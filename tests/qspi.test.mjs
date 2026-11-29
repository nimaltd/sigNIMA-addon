import assert from "node:assert/strict";
import { test } from "node:test";
import qspi from "../protocols/qspi/qspi.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** Bits, MSB first, `lines` at a time: one line on IO0 (or IO1 for data in), two on IO1 IO0, four on IO3 to IO0. */
function transfers(value, bits, lines, line = "io0") {
  const out = [];
  for (let at = bits - lines; at >= 0; at -= lines) {
    const pins = {};
    if (lines === 1) pins[line] = Math.floor(value / 2 ** at) % 2;
    else {
      const names = lines === 2 ? ["io0", "io1"] : ["io0", "io1", "io2", "io3"];
      names.forEach((name, index) => (pins[name] = Math.floor(value / 2 ** (at + index)) % 2));
    }
    out.push(pins);
  }
  return out;
}

/** A transaction in mode 0: CS low, each transfer set while SCK is low and read as it rises; with `dtr`, those marked go on both edges. */
function transaction(bus, steps) {
  bus.hold(10, { cs: 0 });
  // Data changes a little after each edge, and is steady at the next one.
  for (const step of steps) {
    if (step.double) {
      bus.hold(3, { sck: 0 }).hold(2, step.pins).hold(3, { sck: 1 }).hold(2, step.second ?? {});
    } else {
      bus.hold(3, { sck: 0 }).hold(2, step).hold(5, { sck: 1 });
    }
  }
  bus.hold(5, { sck: 0 }).hold(20, { cs: 1 });
}

const idle = () => new Bus({ sck: 0, cs: 1, io0: 0, io1: 0, io2: 0, io3: 0 }).hold(20);
const dummy = (count) => Array.from({ length: count }, () => ({}));

test("QSPI reads flash commands in their phases: JEDEC ID, Quad I/O read, Write enable, Quad page program", () => {
  const bus = idle();
  transaction(bus, [...transfers(0x9f, 8, 1), ...transfers(0xef4018, 24, 1, "io1")]);
  transaction(bus, [
    ...transfers(0xeb, 8, 1),
    ...transfers(0x001000, 24, 4),
    ...transfers(0xa0, 8, 4),
    ...dummy(4),
    ...transfers(0xdeadbeef, 32, 4),
  ]);
  transaction(bus, transfers(0x06, 8, 1));
  transaction(bus, [...transfers(0x32, 8, 1), ...transfers(0x000100, 24, 1), ...transfers(0x0102, 16, 4)]);
  const result = decode(qspi, bus, 1_000_000);
  assert.deepEqual(texts(result, "command"), ["0x9F JEDEC ID", "0xEB Quad I/O read", "0x06 Write enable", "0x32 Quad page program"]);
  assert.deepEqual(texts(result, "address"), ["0x001000", "0x000100"]);
  assert.deepEqual(texts(result, "mode"), ["M 0xA0"]);
  assert.deepEqual(texts(result, "dummy"), ["4 dummy"]);
  assert.deepEqual(texts(result, "data"), ["0xEF", "0x40", "0x18", "0xDE", "0xAD", "0xBE", "0xEF", "0x01", "0x02"]);
  assert.deepEqual(texts(result, "errors"), []);
});

test("QSPI reads fixed phases with DTR: both edges after the command", () => {
  const bus = idle();
  // The address and data go two transfers a clock: the first as SCK rises, the second as it falls.
  const pairs = (list) => {
    const out = [];
    for (let index = 0; index < list.length; index += 2) out.push({ double: true, pins: list[index], second: list[index + 1] });
    return out;
  };
  transaction(bus, [...transfers(0xed, 8, 1), ...pairs(transfers(0x123456, 24, 4)), ...dummy(2), ...pairs(transfers(0xcafe, 16, 4))]);
  const result = decode(qspi, bus, 1_000_000, {
    frame: "fixed phases",
    dtr: "yes",
    addressLines: 4,
    addressBytes: 3,
    dummyCycles: 2,
    dataLines: 4,
  });
  assert.deepEqual(texts(result, "command"), ["0xED"]);
  assert.deepEqual(texts(result, "address"), ["0x123456"]);
  assert.deepEqual(texts(result, "data"), ["0xCA", "0xFE"]);
});

test("QSPI in QPI mode reads every phase on four lines", () => {
  const bus = idle();
  transaction(bus, [...transfers(0x0b, 8, 4), ...transfers(0x000040, 24, 4), ...dummy(2), ...transfers(0x5a, 8, 4)]);
  const result = decode(qspi, bus, 1_000_000, { qpi: "yes", dummyCycles: 2 });
  assert.deepEqual(texts(result, "command"), ["0x0B Fast read"]);
  assert.deepEqual(texts(result, "address"), ["0x000040"]);
  assert.deepEqual(texts(result, "data"), ["0x5A"]);
});
