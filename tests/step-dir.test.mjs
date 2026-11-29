import assert from "node:assert/strict";
import { test } from "node:test";
import stepDir from "../protocols/step-dir/step-dir.js";
import { Bus, decode, texts } from "./helpers.mjs";

function steps(bus, count, every) {
  for (let step = 0; step < count; step++) bus.hold(5, { step: 1 }).hold(every - 5, { step: 0 });
  return bus;
}

test("steps up and down, the rate in rpm, and a step while disabled", () => {
  const bus = new Bus({ step: 0, dir: 1, en: 0 }).hold(100);
  // 200 steps a turn, a step every 1 ms: 300 rpm.
  steps(bus, 4, 1000);
  bus.hold(500, { dir: 0 });
  steps(bus, 2, 1000);
  bus.hold(500, { en: 1 });
  steps(bus, 1, 1000);
  const result = decode(stepDir, bus, 1_000_000, { turn: 200 });
  assert.deepEqual(texts(result, "position"), ["1", "2", "3", "4", "3", "2", "1"]);
  assert.deepEqual(texts(result, "direction"), ["up", "down"]);
  assert.equal(texts(result, "speed")[0], "300.0 rpm");
  assert.deepEqual(texts(result, "errors"), ["a step while the driver is disabled"]);
});
