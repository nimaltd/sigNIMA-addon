// SSI, of absolute encoders: a clock, idle high, and the encoder's data. The
// clock's first fall latches the position, and each rise after it puts out the
// next bit, the most significant first, in Gray code or binary. The clock then
// stands still until the encoder is ready again. Written as any decoder in
// your decoders folder is.

const number = (bits) => bits.reduce((sum, bit) => sum * 2 + bit, 0);

export default {
  id: "ssi",
  name: "SSI encoder",
  version: "1.0.0",
  signima: "1.0.0",
  description: "SSI absolute encoders: position and turns, Gray code or binary, with status bits after them",
  channels: [
    { id: "clk", name: "CLK" },
    { id: "data", name: "DATA" },
  ],
  options: {
    bits: { name: "Position bits (in a turn)", default: 13 },
    turns: { name: "Multi-turn bits", default: 0 },
    extra: { name: "Status bits after them", default: 0 },
    code: { name: "Code", default: "gray", values: ["gray", "binary"] },
    encoder: { name: "Encoder", default: "rotary", values: ["rotary", "linear"] },
    pause: { name: "Pause between reads (µs)", default: 10 },
  },
  rows: { position: "Position", bits: "Bits", errors: "Errors" },

  *decode(s) {
    const { bits, turns, extra, code, encoder, pause } = s.options;
    const size = turns + bits;
    if (![bits, turns, extra].every(Number.isInteger) || bits < 1 || bits > 48 || turns < 0 || turns > 48 || extra < 0 || extra > 32) {
      throw new Error("position bits are 1 to 48, multi-turn bits 0 to 48, and status bits 0 to 32");
    }
    const idle = pause * 1e-6 * s.samplerate;

    // Not reading until the clock has stood still once: the capture can begin inside a read.
    let reading = false;
    let start = 0;
    let before = 0;
    let read = [];

    const finish = (end) => {
      // Gray code runs over the turns and the position together.
      let last = 0;
      const value = read.slice(0, size).map((bit) => (last = code === "gray" ? last ^ bit : bit));
      const position = number(value.slice(turns));
      const turn = turns ? number(value.slice(0, turns)) : null;
      const status = read.slice(size).join("");
      const said = [
        ...(turn === null ? [] : [`turn ${turn}`]),
        encoder === "rotary" ? `${position} (${((position * 360) / 2 ** bits).toFixed(3)}°)` : String(position),
        ...(status ? [`status ${status}`] : []),
      ];
      s.put(start, end, "position", said.join(", "));
      s.out(start, end, { position, turn, status });
    };

    for (;;) {
      const { at, pins } = yield { clk: "edge" };
      if (pins.clk === 0) {
        if (at - before > idle) {
          if (reading) s.put(start, before, "errors", `${read.length} of ${size + extra} bits: too few clocks`);
          reading = true;
          start = at;
          read = [];
        }
      } else if (reading) {
        // The bit this rise puts out is read half a clock on, where the next fall is, or would be.
        const half = at - before;
        const bit = s.level("data", at + half);
        read.push(bit);
        s.put(at, at + 2 * half, "bits", String(bit));
        // More clocks than the encoder has bits only send the position again, or zeros.
        if (read.length === size + extra) {
          finish(at + 2 * half);
          reading = false;
        }
      }
      before = at;
    }
  },
};
