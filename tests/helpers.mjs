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

/**
 * Runs a protocol on top of another, as sigNIMA chains them: the one underneath
 * reads the bus, and this one reads what it found, and the bus's `pins` too.
 */
export function decodeOn(protocol, under, bus, samplerate, { underOptions = {}, options = {}, pins = [] } = {}) {
  const below = decode(under, bus, samplerate, underOptions);
  const signals = Object.fromEntries(Object.entries(bus.signals()).filter(([pin]) => pins.includes(pin)));
  const result = run(protocol, { signals, samplerate, samples: bus.at, options, input: below.outputs });
  if (result.problem) throw new Error(result.problem);
  return result;
}

/** An SPI bus, idle, with more lines if a chip has them. */
export const spiBus = (more = {}) => new Bus({ sck: 0, cs: 1, mosi: 0, miso: 0, ...more }).hold(10);

/**
 * One selection of an SPI chip in mode 0, MSB first: each bit set while SCK is
 * low and read as it rises. A word is a MOSI byte, [mosi, miso], or
 * { mosi, miso, ...lines } with other lines set before it, such as a D/C pin.
 */
export function spiSelect(bus, words) {
  bus.hold(4, { cs: 0 });
  for (const word of words) {
    const { mosi = 0, miso = 0, ...lines } = typeof word === "number" ? { mosi: word } : Array.isArray(word) ? { mosi: word[0], miso: word[1] } : word;
    if (Object.keys(lines).length) bus.hold(1, lines);
    for (let bit = 7; bit >= 0; bit--) bus.hold(2, { sck: 0, mosi: (mosi >> bit) & 1, miso: (miso >> bit) & 1 }).hold(2, { sck: 1 });
    bus.hold(1, { sck: 0 });
  }
  bus.hold(4).hold(6, { cs: 1 });
  return bus;
}

/** An I2C bus, idle, both lines pulled up. */
export const i2cBus = () => new Bus({ scl: 1, sda: 1 }).hold(10);

/**
 * An I2C transfer: a start, the address with read or write, and the bytes, each
 * with an ACK; the last byte read gets a NACK. With `stop: false` it ends ready
 * for a repeated start.
 */
export function i2cTransfer(bus, address, read, bytes = [], { stop = true, nack = read ? bytes.length - 1 : -1 } = {}) {
  bus.hold(5, { sda: 1, scl: 1 }).hold(5, { sda: 0 }).hold(5, { scl: 0 });
  const send = (value, ack) => {
    for (let bit = 7; bit >= 0; bit--) bus.hold(3, { sda: (value >> bit) & 1 }).hold(5, { scl: 1 }).hold(2, { scl: 0 });
    bus.hold(3, { sda: ack ? 0 : 1 }).hold(5, { scl: 1 }).hold(2, { scl: 0 });
  };
  send((address << 1) | (read ? 1 : 0), true);
  bytes.forEach((value, index) => send(value, index !== nack));
  if (stop) bus.hold(3, { sda: 0 }).hold(3, { scl: 1 }).hold(5, { sda: 1 });
  else bus.hold(3, { sda: 1 }).hold(3, { scl: 1 });
  return bus;
}

/**
 * Bytes on a UART line, idle high, LSB first, `bit` samples a bit; `gap`
 * samples idle after each byte.
 */
export function uartBytes(bus, pin, bytes, { bit = 10, bits = 8, parity = "none", stop = 1, invert = false, gap = 0 } = {}) {
  const level = (one) => (invert ? 1 - one : one);
  for (const value of bytes) {
    bus.hold(bit, { [pin]: level(0) });
    let ones = 0;
    for (let index = 0; index < bits; index++) {
      const one = (value >> index) & 1;
      ones += one;
      bus.hold(bit, { [pin]: level(one) });
    }
    if (parity !== "none") bus.hold(bit, { [pin]: level(parity === "even" ? ones % 2 : 1 - (ones % 2)) });
    bus.hold(bit * stop, { [pin]: level(1) });
    if (gap) bus.hold(gap);
  }
  return bus;
}

/** Text as bytes. */
export const ascii = (text) => [...text].map((character) => character.charCodeAt(0));

/** CAN's CRC-15, polynomial 0x4599. */
function canCrc(bits) {
  let crc = 0;
  for (const bit of bits) {
    const top = ((crc >> 14) & 1) ^ bit;
    crc = (crc << 1) & 0x7fff;
    if (top) crc ^= 0x4599;
  }
  return crc;
}

/**
 * Classic CAN frames on an RX line, standard or extended, stuff bits put in,
 * `bit` samples a bit, idle between them: for decoders on top of CAN.
 */
export function canFrames(frames, bit = 20) {
  const bus = new Bus({ rx: 1 }).hold(bit * 12);
  for (const { id, ext = false, rtr = false, data = [] } of frames) {
    const bits = [0];
    const push = (value, count) => {
      for (let index = count - 1; index >= 0; index--) bits.push(Math.floor(value / 2 ** index) % 2);
    };
    if (ext) {
      push(Math.floor(id / 2 ** 18), 11);
      bits.push(1, 1);
      push(id % 2 ** 18, 18);
    } else push(id, 11);
    bits.push(rtr ? 1 : 0, 0, 0);
    push(data.length, 4);
    if (!rtr) for (const byte of data) push(byte, 8);
    push(canCrc(bits), 15);
    // After five equal bits, one the other way.
    const stuffed = [];
    let same = 0;
    let previous = -1;
    for (const value of bits) {
      stuffed.push(value);
      same = value === previous ? same + 1 : 1;
      previous = value;
      if (same === 5) {
        stuffed.push(1 - value);
        previous = 1 - value;
        same = 1;
      }
    }
    for (const value of [...stuffed, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1]) bus.hold(bit, { rx: value });
    bus.hold(bit * 5, { rx: 1 });
  }
  return bus;
}
