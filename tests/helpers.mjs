// What the tests build signals with, and read what a protocol found.

import { run } from "../tools/engine.ts";

/** Lines that change together, sample by sample: `hold` keeps levels for a number of samples. */
export class Bus {
  constructor(levels) {
    this.initial = { ...levels };
    this.level = { ...levels };
    this.edges = Object.fromEntries(Object.keys(levels).map((pin) => [pin, []]));
    this.at = 0;
  }

  /** Sets some lines' levels from now on, then lets `samples` samples go by. */
  hold(samples, levels = {}) {
    for (const [pin, value] of Object.entries(levels)) {
      if (value === this.level[pin]) continue;
      if (this.at === 0) this.initial[pin] = value;
      else this.edges[pin].push(this.at);
      this.level[pin] = value;
    }
    this.at += Math.round(samples);
    return this;
  }

  signals() {
    return Object.fromEntries(
      Object.keys(this.level).map((pin) => [pin, { initial: this.initial[pin] === 1, edges: this.edges[pin] }]),
    );
  }
}

/** Runs a protocol over a bus, as sigNIMA does. */
export function decode(protocol, bus, samplerate, options = {}, extra = 0) {
  const result = run(protocol, { signals: bus.signals(), samplerate, samples: bus.at + extra, options });
  if (result.problem) throw new Error(result.problem);
  return result;
}

/** The texts a protocol showed in one row. */
export function texts(result, row) {
  return result.annotations.filter((annotation) => annotation.row === row).map((annotation) => annotation.text);
}
