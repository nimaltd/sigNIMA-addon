// BiSS-C, of absolute encoders: MA is the clock, idle high, and SLO the
// encoder's answer, which changes after each rise of MA and is read just
// before the next one. A frame is Ack (low, for as long as the encoder needs),
// a start bit, the CDS bit, the position with the most significant bit first,
// an error and a warning bit, both active low, and an inverted CRC-6
// (x^6 + x + 1). Written as any decoder in your decoders folder is.

const number = (bits) => bits.reduce((sum, bit) => sum * 2 + bit, 0);
const hex = (value) => `0x${value.toString(16).toUpperCase().padStart(2, "0")}`;

/** The CRC as it is sent: inverted. */
function crc6(bits) {
  let crc = 0;
  for (const bit of bits) {
    const top = ((crc >> 5) & 1) ^ bit;
    crc = ((crc << 1) & 0x3f) ^ (top ? 0x03 : 0);
  }
  return crc ^ 0x3f;
}

export default {
  id: "biss-c",
  name: "BiSS-C",
  version: "1.0.0",
  signima: "1.0.0",
  description: "BiSS-C absolute encoders: position, turns, error and warning bits, CRC-6 checked",
  channels: [
    { id: "ma", name: "MA" },
    { id: "slo", name: "SLO" },
  ],
  options: {
    bits: { name: "Position bits (in a turn)", default: 19 },
    turns: { name: "Multi-turn bits", default: 0 },
    encoder: { name: "Encoder", default: "rotary", values: ["rotary", "linear"] },
    pause: { name: "Pause between frames (µs)", default: 10 },
  },
  rows: { position: "Position", bits: "Bits", errors: "Errors" },

  *decode(s) {
    const { bits, turns, encoder, pause } = s.options;
    const size = turns + bits;
    if (!(Number.isInteger(bits) && Number.isInteger(turns) && bits >= 1 && bits <= 48 && turns >= 0 && turns <= 48)) {
      throw new Error("position bits are 1 to 48, and multi-turn bits 0 to 48");
    }
    const idle = pause * 1e-6 * s.samplerate;

    // Lost until MA has stood still once: the capture can begin inside a frame.
    let state = "lost";
    let start = 0;
    let before = 0;
    let frame = [];

    const finish = (end) => {
      const value = frame.map((one) => one.bit);
      const position = number(value.slice(turns, size));
      const turn = turns ? number(value.slice(0, turns)) : null;
      const error = value[size] === 0;
      const warning = value[size + 1] === 0;
      const sent = number(value.slice(size + 2));
      const crc = crc6(value.slice(0, size + 2));
      const from = frame[0].from;
      const said = [
        ...(turn === null ? [] : [`turn ${turn}`]),
        encoder === "rotary" ? `${position} (${((position * 360) / 2 ** bits).toFixed(3)}°)` : String(position),
        ...(error ? ["error"] : []),
        ...(warning ? ["warning"] : []),
      ];
      s.put(from, end, "position", said.join(", "));
      if (sent !== crc) s.put(from, end, "errors", `CRC ${hex(sent)}, not ${hex(crc)}: are the position bits right?`);
      else if (error) s.put(from, end, "errors", "The encoder says its position is wrong");
      s.out(start, end, { position, turn, error, warning, ok: sent === crc });
    };

    for (;;) {
      const { at } = yield { ma: "rise" };
      if (at - before > idle) {
        if (state === "ack") s.put(start, before, "errors", "No answer: SLO stayed high");
        else if (state === "start") s.put(start, before, "errors", "The encoder was not ready: SLO stayed low");
        else if (state === "cds" || state === "data") s.put(start, before, "errors", `${frame.length} of ${size + 8} bits: too few clocks on MA`);
        // This first rise latches the position; the answer begins after it.
        state = "ack";
        start = at;
        frame = [];
      } else if (state !== "lost" && state !== "done") {
        const bit = s.level("slo", at - 1);
        if (state === "ack") {
          if (bit === 0) state = "start";
        } else if (state === "start") {
          if (bit === 1) state = "cds";
        } else if (state === "cds") state = "data";
        else {
          frame.push({ bit, from: before });
          s.put(before, at, "bits", String(bit));
          if (frame.length === size + 8) {
            finish(at);
            state = "done";
          }
        }
      }
      before = at;
    }
  },
};
