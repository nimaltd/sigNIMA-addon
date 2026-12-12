// SWO, the one-wire trace pin of ARM's Cortex-M: what the firmware writes to
// the ITM's stimulus ports, as printf does, put together into lines; the DWT's
// exceptions, PC samples, watched data and counters; timestamps, and
// overflows. The pin sends bytes as a UART does, which nearly every probe and
// IDE sets up, or Manchester-coded: a start bit and a 1 are high then low, a 0
// low then high, and the line is low when idle. The TPIU's formatter must be
// off, as it is for SWO. Written as any decoder in your decoders folder is.

const hex = (value, digits) => `0x${(value >>> 0).toString(16).toUpperCase().padStart(digits, "0")}`;
const EXCEPTIONS = {
  0: "thread", 1: "Reset", 2: "NMI", 3: "HardFault", 4: "MemManage", 5: "BusFault", 6: "UsageFault", 7: "SecureFault", 11: "SVCall",
  12: "DebugMon", 14: "PendSV", 15: "SysTick",
};
const exception = (number) => EXCEPTIONS[number] ?? (number >= 16 ? `IRQ ${number - 16}` : `exception ${number}`);
const COUNTERS = ["CPI", "exception", "sleep", "load/store", "folded", "cycle"];
/** The longest line put together: one with no end is shown in parts. */
const LINE = 200;

/** What a hardware packet of the DWT's says, by its number and its bytes. */
function hardware(id, bytes, value) {
  if (id === 0) return `counters wrapped: ${COUNTERS.filter((_, bit) => (value >> bit) & 1).join(", ") || "none"}`;
  if (id === 1 && bytes.length === 2) {
    const what = [null, "entered", "left", "returned to"][(bytes[1] >> 4) & 3];
    return what ? `${exception(value & 0x1ff)} ${what}` : "exception trace, reserved";
  }
  if (id === 2) return bytes.length === 4 ? `PC ${hex(value, 8)}` : "asleep";
  const digits = bytes.length * 2;
  if (id >= 8 && id <= 15) return `watch ${(id >> 1) & 3}: ${id & 1 ? `address …${hex(value, digits).slice(2)}` : `PC ${hex(value, digits)}`}`;
  if (id >= 16 && id <= 23) return `watch ${(id >> 1) & 3}: ${id & 1 ? "wrote" : "read"} ${hex(value, digits)}`;
  return `hardware packet ${id}: ${hex(value, digits)}`;
}

export default {
  id: "swo",
  name: "SWO (ITM)",
  version: "1.0.0",
  signima: "1.0.0",
  description: "ARM Cortex-M trace: printf on the ITM's ports, exceptions, PC samples, watched data and timestamps",
  channels: [{ id: "swo", name: "SWO" }],
  options: {
    baud: { name: "Bit rate (bit/s)", default: 2000000 },
    encoding: { name: "Encoding", default: "UART (NRZ)", values: ["UART (NRZ)", "Manchester"] },
  },
  rows: { text: "Text", ports: "Ports", trace: "DWT", time: "Time", errors: "Errors" },

  *decode(s) {
    const { baud, encoding } = s.options;
    const period = s.samplerate / baud;
    const manchester = encoding === "Manchester";
    if (!(period >= (manchester ? 4 : 2))) throw new Error(`${baud} bit/s is too fast to read at ${s.samplerate} samples a second`);

    // The packet being read: its header, the bytes it still waits for, and those it has.
    let packet = null;
    let zeros = 0;
    // shortcut: a last line with no end is seen only in Ports, as a decoder is not told that its capture is over;
    // show it once sigNIMA's engine says so.
    /** Each port's line so far. */
    const lines = new Map();

    const showLine = (port) => {
      const line = lines.get(port);
      if (line?.text) s.put(line.start, line.end, "text", port === 0 ? line.text : `port ${port}: ${line.text}`);
      lines.delete(port);
    };
    const written = (port, bytes, value, start, end) => {
      const printable = bytes.every((byte) => (byte >= 0x20 && byte < 0x7f) || byte === 9 || byte === 10 || byte === 13);
      const character = { 9: "\\t", 10: "\\n", 13: "\\r" }[value] ?? `'${String.fromCharCode(value)}'`;
      s.put(start, end, "ports", `${port}: ${bytes.length === 1 && printable ? character : hex(value, bytes.length * 2)}`);
      s.out(start, end, { port, bytes });
      if (!printable) return showLine(port);
      for (const byte of bytes) {
        if (byte === 10) showLine(port);
        else if (byte !== 13) {
          const line = lines.get(port) ?? { text: "", start };
          lines.set(port, { ...line, text: line.text + String.fromCharCode(byte), end });
          if (line.text.length + 1 >= LINE) showLine(port);
        }
      }
    };

    const header = (byte, start, end) => {
      const kind = byte & 0x0f;
      if (byte === 0 || byte === 0x80) return;
      if (byte === 0x70) s.put(start, end, "errors", "Overflow: the chip lost some packets");
      else if (byte === 0x94 || byte === 0xb4 || (byte & 0xcf) === 0xc0) packet = { header: byte, start, bytes: [], more: true };
      else if (kind === 0 && byte < 0x80) s.put(start, end, "time", `+${byte >> 4}`);
      else if ((byte & 0x0b) === 0x08) {
        if (byte & 0x80) packet = { header: byte, start, bytes: [], more: true };
      } else if (byte & 3) packet = { header: byte, start, bytes: [], size: [0, 1, 2, 4][byte & 3] };
      else s.put(start, end, "errors", `${hex(byte, 2)} is no packet's first byte`);
    };

    const take = (byte, start, end) => {
      // Five zeros and more, then 0x80, are a sync packet, wherever it comes: what was being read is not a packet.
      if (byte === 0x80 && zeros >= 5) {
        zeros = 0;
        packet = null;
        s.put(start, end, "time", "sync");
        return;
      }
      zeros = byte === 0 ? zeros + 1 : 0;
      if (!packet) return header(byte, start, end);
      const { header: first, bytes } = packet;
      bytes.push(byte);
      if (packet.more ? byte & 0x80 && bytes.length < 6 : bytes.length < packet.size) return;
      const from = packet.start;
      const more = packet.more;
      packet = null;
      if (more) {
        const value = bytes.reduce((sum, one, index) => sum + (one & 0x7f) * 2 ** (7 * index), 0);
        if ((first & 0xcf) === 0xc0) s.put(from, end, "time", `+${value}${["", ", told late", ", data late", ", both late"][(first >> 4) & 3]}`);
        else if (first === 0x94 || first === 0xb4) s.put(from, end, "time", `global time, ${first === 0x94 ? "low" : "high"} bits ${value}`);
        return;
      }
      const value = bytes.reduce((sum, one, index) => sum + one * 2 ** (8 * index), 0);
      if (first & 4) s.put(from, end, "trace", hardware(first >> 3, bytes, value));
      else written(first >> 3, bytes, value, from, end);
    };

    const level = (at) => s.level("swo", Math.round(at));
    for (;;) {
      if (!manchester) {
        const { at: start } = yield { swo: "fall" };
        if (level(start + period / 2)) continue;
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) byte |= level(start + period * (bit + 1.5)) << bit;
        const end = Math.round(start + period * 10);
        if (level(start + period * 9.5)) take(byte, start, end);
        else {
          s.put(start, end, "errors", "No stop bit: is the bit rate right?");
          packet = null;
        }
        s.seek(start + period * 9.5);
        continue;
      }
      // The start bit's middle, then each bit's: a bit is told from its first half, and its middle found from the change there.
      const { at: rise } = yield { swo: "rise" };
      let middle = rise + period / 2;
      let byte = 0;
      let count = 0;
      for (;;) {
        const next = middle + period;
        const bit = level(next - period / 4);
        if (level(next + period / 4) === bit) {
          if (bit) s.put(middle, next, "errors", "No change in the middle of a bit: is the bit rate right?");
          else if (count) s.put(middle, next, "errors", `${count} of 8 bits`);
          if (bit || count) packet = null;
          s.seek(next);
          break;
        }
        s.seek(next - period / 4);
        middle = (yield { swo: "edge" }).at;
        byte |= bit << count;
        count++;
        if (count === 8) {
          take(byte, Math.round(middle - period * 7.5), Math.round(middle + period / 2));
          byte = 0;
          count = 0;
        }
      }
    }
  },
};
