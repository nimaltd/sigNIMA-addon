import assert from "node:assert/strict";
import { test } from "node:test";
import quadrature from "../protocols/quadrature/quadrature.js";
import { Bus, decode, texts } from "./helpers.mjs";

/** Turns the encoder: `steps` quarter steps, up with A leading, down with B leading. */
function turn(bus, steps, every = 100) {
  const up = [[1, 0], [1, 1], [0, 1], [0, 0]];
  let place = up.findIndex(([a, b]) => a === bus.level.a && b === bus.level.b);
  for (let step = 0; step < Math.abs(steps); step++) {
    place = (place + (steps > 0 ? 1 : 3)) % 4;
    const [a, b] = up[place];
    bus.hold(every, { a, b });
  }
  return bus;
}

test("x4 counting up and down, with the speed", () => {
  const bus = new Bus({ a: 0, b: 0 }).hold(100);
  turn(bus, 8);
  turn(bus, -3);
  bus.hold(100);
  const result = decode(quadrature, bus, 1_000_000);
  assert.deepEqual(texts(result, "position"), ["1", "2", "3", "4", "5", "6", "7", "8", "7", "6", "5"]);
  assert.equal(texts(result, "speed")[0], "10000 steps/s up");
  assert.equal(texts(result, "speed").at(-1), "10000 steps/s down");
  assert.deepEqual(texts(result, "errors"), []);
});

test("x1 counting, rpm, the index, and a step missed", () => {
  const bus = new Bus({ a: 0, b: 0, z: 0 }).hold(100);
  turn(bus, 4, 250);
  bus.hold(10, { z: 1 }).hold(10, { z: 0 });
  turn(bus, 8, 250);
  // Both change at once: 00 to 11.
  bus.hold(250, { a: 1, b: 1 }).hold(100);
  const result = decode(quadrature, bus, 1_000_000, { decoding: "x1", turn: 100 });
  assert.deepEqual(texts(result, "position"), ["1", "2", "3"]);
  assert.deepEqual(texts(result, "index"), ["Index at 1"]);
  // The first speed spans the index pulse; the last is a turn's 100 counts at 1000 counts a second.
  assert.equal(texts(result, "speed").at(-1), "600.0 rpm CW");
  assert.deepEqual(texts(result, "errors"), ["A and B changed together: a step missed"]);
});
