import assert from "node:assert/strict";
import { test } from "node:test";
import pwm from "../protocols/pwm/pwm.js";
import { Bus, decode, texts } from "./helpers.mjs";

test("PWM says each pulse's duty cycle and each period's frequency", () => {
  // 1 kHz at 30 %, at a million samples a second.
  const bus = new Bus({ pwm: 0 }).hold(100);
  for (let period = 0; period < 3; period++) bus.hold(300, { pwm: 1 }).hold(700, { pwm: 0 });
  bus.hold(10, { pwm: 1 });
  const result = decode(pwm, bus, 1_000_000);
  assert.deepEqual(texts(result, "pulses"), ["30 %", "30 %", "30 %"]);
  assert.deepEqual(texts(result, "periods"), ["1 kHz, 1 ms", "1 kHz, 1 ms", "1 kHz, 1 ms"]);
});

test("a servo's pulse says its angle", () => {
  // 50 Hz, 1.5 ms: the middle of 0 to 180°.
  const bus = new Bus({ pwm: 0 }).hold(10);
  for (let period = 0; period < 2; period++) bus.hold(1500, { pwm: 1 }).hold(18500, { pwm: 0 });
  bus.hold(10, { pwm: 1 });
  const result = decode(pwm, bus, 1_000_000, { show: "servo" });
  assert.deepEqual(texts(result, "pulses"), ["1.5 ms · 90°", "1.5 ms · 90°"]);
  assert.deepEqual(texts(result, "periods"), ["50 Hz, 20 ms", "50 Hz, 20 ms"]);
});
