// Car diagnostics on CAN: ISO-TP (ISO 15765-2) puts a message's frames back
// together, with its flow control, and what it carries is read as UDS (ISO
// 14229) or OBD-II (SAE J1979): the service asked for, its answer or why it
// was refused, VINs and other identifiers, live data in its units, and trouble
// codes as P0301. Frames are read by their IDs: 0x700 to 0x7FF and
// 0x18DAxxxx and 0x18DBxxxx, where diagnostics are, and any named in the
// options. Normal addressing only. Written as any decoder in your decoders
// folder is.

const hex = (value, digits = 2) => `0x${(value >>> 0).toString(16).toUpperCase().padStart(digits, "0")}`;
const bytesText = (bytes) => bytes.map((byte) => byte.toString(16).toUpperCase().padStart(2, "0")).join(" ");
const be = (bytes) => bytes.reduce((sum, byte) => sum * 256 + byte, 0);
/** Bytes as text in quotes when they are, the padding at their end left out, or else in hex. */
const shown = (bytes) => {
  const text = bytes.slice(0, bytes.findLastIndex((byte) => byte !== 0 && byte !== 0xff) + 1);
  return text.length >= 3 && text.every((byte) => byte >= 0x20 && byte < 0x7f) ? `"${String.fromCharCode(...text)}"` : bytesText(bytes);
};

const SERVICES = {
  0x01: "Current data", 0x02: "Freeze frame", 0x03: "Stored codes", 0x04: "Clear codes", 0x05: "O2 sensor tests", 0x06: "Test results",
  0x07: "Pending codes", 0x08: "Control", 0x09: "Vehicle information", 0x0a: "Permanent codes",
  0x10: "Session control", 0x11: "ECU reset", 0x14: "Clear trouble codes", 0x19: "Read trouble codes", 0x22: "Read data", 0x23: "Read memory",
  0x24: "Read scaling", 0x27: "Security access", 0x28: "Communication control", 0x29: "Authentication", 0x2a: "Read periodic data",
  0x2c: "Define data", 0x2e: "Write data", 0x2f: "Input/output control", 0x31: "Routine control", 0x34: "Request download",
  0x35: "Request upload", 0x36: "Transfer data", 0x37: "Transfer exit", 0x38: "File transfer", 0x3d: "Write memory", 0x3e: "Tester present",
  0x83: "Timing", 0x84: "Secured data", 0x85: "Trouble code setting", 0x86: "Response on event", 0x87: "Link control",
};
const REFUSALS = {
  0x10: "general reject", 0x11: "service not supported", 0x12: "sub-function not supported", 0x13: "wrong length or format",
  0x14: "response too long", 0x21: "busy, ask again", 0x22: "conditions not correct", 0x24: "wrong sequence", 0x25: "no answer from a subnet",
  0x26: "a failure prevents it", 0x31: "out of range", 0x33: "security access denied", 0x34: "authentication required", 0x35: "invalid key",
  0x36: "too many attempts", 0x37: "wait before trying again", 0x70: "upload or download not accepted", 0x71: "transfer suspended",
  0x72: "programming failed", 0x73: "wrong block counter", 0x78: "answer pending", 0x7e: "sub-function not supported in this session",
  0x7f: "service not supported in this session", 0x92: "voltage too high", 0x93: "voltage too low",
};
const SUBS = {
  0x10: { 1: "default", 2: "programming", 3: "extended", 4: "safety system" },
  0x11: { 1: "hard", 2: "key off and on", 3: "soft" },
  0x28: { 0: "on", 1: "receive only", 2: "send only", 3: "off" },
  0x31: { 1: "start", 2: "stop", 3: "results" },
  0x85: { 1: "on", 2: "off" },
};
const DATA = {
  0xf180: "boot software ID", 0xf181: "application software ID", 0xf182: "application data ID", 0xf186: "active session",
  0xf187: "spare part number", 0xf188: "ECU software number", 0xf189: "ECU software version", 0xf18a: "supplier", 0xf18b: "manufacturing date",
  0xf18c: "ECU serial number", 0xf190: "VIN", 0xf191: "ECU hardware number", 0xf192: "supplier hardware number",
  0xf193: "supplier hardware version", 0xf194: "supplier software number", 0xf195: "supplier software version", 0xf197: "system name",
  0xf198: "workshop code", 0xf199: "programming date", 0xf19e: "ODX file",
};
/** OBD-II's live data: its name, how many bytes it has, and how they become a number in its unit. */
const PIDS = {
  0x04: ["engine load", 1, 100 / 255, 0, "%"], 0x05: ["coolant", 1, 1, -40, "°C"],
  0x06: ["short fuel trim 1", 1, 100 / 128, -100, "%"], 0x07: ["long fuel trim 1", 1, 100 / 128, -100, "%"],
  0x08: ["short fuel trim 2", 1, 100 / 128, -100, "%"], 0x09: ["long fuel trim 2", 1, 100 / 128, -100, "%"],
  0x0a: ["fuel pressure", 1, 3, 0, "kPa"], 0x0b: ["intake pressure", 1, 1, 0, "kPa"], 0x0c: ["engine", 2, 0.25, 0, "rpm"],
  0x0d: ["speed", 1, 1, 0, "km/h"], 0x0e: ["timing advance", 1, 0.5, -64, "°"], 0x0f: ["intake air", 1, 1, -40, "°C"],
  0x10: ["air flow", 2, 0.01, 0, "g/s"], 0x11: ["throttle", 1, 100 / 255, 0, "%"], 0x1f: ["run time", 2, 1, 0, "s"],
  0x21: ["distance with the MIL on", 2, 1, 0, "km"], 0x2c: ["commanded EGR", 1, 100 / 255, 0, "%"], 0x2f: ["fuel level", 1, 100 / 255, 0, "%"],
  0x30: ["warm-ups since cleared", 1, 1, 0, ""], 0x31: ["distance since cleared", 2, 1, 0, "km"], 0x33: ["barometer", 1, 1, 0, "kPa"],
  0x42: ["module voltage", 2, 0.001, 0, "V"], 0x43: ["absolute load", 2, 100 / 255, 0, "%"], 0x44: ["commanded lambda", 2, 2 / 65536, 0, ""],
  0x45: ["relative throttle", 1, 100 / 255, 0, "%"], 0x46: ["ambient", 1, 1, -40, "°C"], 0x49: ["accelerator D", 1, 100 / 255, 0, "%"],
  0x4a: ["accelerator E", 1, 100 / 255, 0, "%"], 0x4c: ["commanded throttle", 1, 100 / 255, 0, "%"], 0x5c: ["oil", 1, 1, -40, "°C"],
  0x5e: ["fuel rate", 2, 0.05, 0, "L/h"],
};
const INFO = { 0x02: "VIN", 0x04: "calibration ID", 0x06: "calibration check", 0x0a: "ECU name" };

/** A trouble code's two bytes as a workshop says it: P0301. */
const code = (a, b) => `${"PCBU"[a >> 6]}${(a >> 4) & 3}${(((a & 0x0f) << 8) | b).toString(16).toUpperCase().padStart(3, "0")}`;
const inFours = (bytes) => Array.from({ length: Math.floor(bytes.length / 4) }, (_, at) => bytes.slice(at * 4, at * 4 + 4));
const list = (parts, none) => (parts.length ? parts.join(", ") : none);
const decimals = (scale) => (Number.isInteger(scale) ? 0 : scale < 0.1 ? 2 : 1);

/** Live data: each PID in turn with its value, until one whose length is not known. */
function live(data) {
  const parts = [];
  for (let at = 0; at < data.length; ) {
    const pid = data[at];
    const known = PIDS[pid];
    const length = known ? known[1] : pid === 1 || pid % 0x20 === 0 ? 4 : Infinity;
    const bytes = data.slice(at + 1, at + 1 + length);
    if (bytes.length < length) {
      parts.push(`PID ${hex(pid)} ${bytesText(bytes)}`.trim());
      break;
    }
    if (known) parts.push(`${known[0]} ${(be(bytes) * known[2] + known[3]).toFixed(decimals(known[2]))} ${known[4]}`.trim());
    else if (pid === 1) parts.push(`MIL ${bytes[0] & 0x80 ? "on" : "off"}, ${bytes[0] & 0x7f} codes`);
    else {
      const has = [...Array(32).keys()].filter((bit) => (bytes[bit >> 3] >> (7 - (bit & 7))) & 1).map((bit) => hex(pid + bit + 1));
      parts.push(`has PIDs ${list(has, "none")}`);
    }
    at += 1 + length;
  }
  return parts.join(", ");
}

/** What follows a service's number, asked or answered. */
function details(service, answer, data) {
  const [sub] = data;
  if (data.length === 0) return "";
  switch (service) {
    case 0x01:
      return answer ? live(data) : data.map((pid) => PIDS[pid]?.[0] ?? (pid === 1 ? "MIL and codes" : pid % 0x20 === 0 ? `PIDs from ${hex(pid + 1)}` : `PID ${hex(pid)}`)).join(", ");
    case 0x02:
      return answer && data.length > 2 ? `frame ${data[1]}, ${live([sub, ...data.slice(2)])}` : `${PIDS[sub]?.[0] ?? `PID ${hex(sub)}`}${data.length > 1 ? `, frame ${data[1]}` : ""}`;
    case 0x03:
    case 0x07:
    case 0x0a: {
      const codes = [];
      for (let at = 1; at + 1 < data.length && codes.length < sub; at += 2) codes.push(code(data[at], data[at + 1]));
      return list(codes, "none");
    }
    case 0x09:
      return `${INFO[sub] ?? `item ${hex(sub)}`}${answer && data.length > 2 ? ` ${shown(data.slice(2))}` : ""}`;
    case 0x14:
      return be(data.slice(0, 3)) === 0xffffff ? "all" : bytesText(data);
    case 0x19: {
      if (!answer) return `by ${hex(sub & 0x7f)}${data.length > 1 ? `, ${bytesText(data.slice(1))}` : ""}`;
      if (sub === 0x01 && data.length >= 5) return `${be(data.slice(3, 5))} codes`;
      if (sub !== 0x02 && sub !== 0x0a) return bytesText(data);
      const codes = inFours(data.slice(2)).map(([a, b, c, status]) => {
        const states = [[0, "failing"], [2, "pending"], [3, "confirmed"], [7, "warning lamp"]].filter(([bit]) => (status >> bit) & 1).map(([, name]) => name);
        return `${code(a, b)}-${c.toString(16).toUpperCase().padStart(2, "0")} (${list(states, "not failing")})`;
      });
      return list(codes, "none");
    }
    case 0x22:
    case 0x2e:
    case 0x2f: {
      const id = be(data.slice(0, 2));
      // Several identifiers can be asked for at once; their lengths are not known, so an answer is told from its first.
      if (service === 0x22 && !answer) {
        const ids = [];
        for (let at = 0; at + 1 < data.length; at += 2) ids.push(be(data.slice(at, at + 2)));
        return ids.map((one) => `${DATA[one] ?? ""} (${hex(one, 4)})`.trim()).join(", ");
      }
      return `${DATA[id] ?? ""} (${hex(id, 4)})${data.length > 2 ? ` ${shown(data.slice(2))}` : ""}`.trim();
    }
    case 0x27: {
      const key = (sub & 0x7f) % 2 === 0;
      const level = Math.ceil((sub & 0x7f) / 2);
      const rest = data.slice(1);
      if (answer) return key ? `level ${level} unlocked` : `level ${level} seed ${bytesText(rest)}`;
      return key ? `level ${level} key ${bytesText(rest)}` : `level ${level}, asks for a seed`;
    }
    case 0x31:
      return `${SUBS[service][sub & 0x7f] ?? hex(sub)} ${hex(be(data.slice(1, 3)), 4)}${data.length > 3 ? `, ${bytesText(data.slice(3))}` : ""}`;
    case 0x36:
      return `block ${sub}${data.length > 1 ? `, ${data.length - 1} bytes` : ""}`;
    case 0x3e:
      return "";
    default: {
      const named = SUBS[service]?.[sub & 0x7f];
      return named ? `${named}${data.length > 1 ? `, ${bytesText(data.slice(1))}` : ""}` : bytesText(data);
    }
  }
}

export default {
  id: "uds",
  name: "UDS / OBD-II (ISO-TP)",
  version: "1.0.0",
  signima: "1.0.0",
  description: "Car diagnostics on CAN: ISO-TP messages put back together, UDS services, OBD-II live data, VINs and trouble codes",
  on: "can",
  options: {
    ids: { name: "More CAN IDs (hex, as 612 6B0)", default: "" },
  },
  rows: { messages: "Messages", frames: "ISO-TP", errors: "Errors" },

  decode(s) {
    const more = new Set(
      String(s.options.ids).split(/[\s,;]+/).filter(Boolean).map((text) => {
        if (!/^(0x)?[0-9a-f]{1,8}$/i.test(text)) throw new Error(`"${text}" is not a CAN ID in hex`);
        return parseInt(text, 16);
      }),
    );
    const diagnostic = ({ id, ext }) => more.has(id) || (ext ? id >>> 16 === 0x18da || id >>> 16 === 0x18db : id >= 0x700 && id <= 0x7ff);

    // Messages being put back together, by the ID they come on.
    const open = new Map();
    const cut = (key) => {
      const message = open.get(key);
      if (message) s.put(message.start, message.end, "errors", `${message.name}: message cut short, ${message.bytes.length} of ${message.size} bytes`);
      open.delete(key);
    };

    const message = (name, id, data, start, end) => {
      const [first, ...rest] = data;
      let said;
      if (first === 0x7f && data.length >= 3) {
        const why = `${REFUSALS[rest[1]] ?? "refused"} (${hex(rest[1])})`;
        said = rest[1] === 0x78 ? `${name} on ${SERVICES[rest[0]] ?? hex(rest[0])}: ${why}` : `${name} refuses ${SERVICES[rest[0]] ?? hex(rest[0])}: ${why}`;
        if (rest[1] !== 0x78) s.put(start, end, "errors", said);
      } else {
        const answer = (first & 0x40) !== 0;
        const service = first & ~0x40;
        const what = details(service, answer, rest);
        said = `${name} ${answer ? "answers" : "asks"}: ${SERVICES[service] ?? `service ${hex(service)}`}${what ? `, ${what}` : ""}`;
      }
      s.put(start, end, "messages", said);
      s.out(start, end, { id, data });
    };

    for (const { start, end, value: frame } of s.input) {
      if (!frame || frame.kind !== "frame" || frame.rtr || !frame.data?.length || !diagnostic(frame)) continue;
      const { id, ext, data } = frame;
      const key = `${id}${ext ? "x" : ""}`;
      const name = hex(id, ext ? 8 : 3);
      const low = data[0] & 0x0f;
      switch (data[0] >> 4) {
        case 0: {
          cut(key);
          // CAN FD's longer frames say their size in a second byte.
          const at = low === 0 && data.length > 8 ? 2 : 1;
          const size = at === 2 ? data[1] : low;
          if (size === 0 || at + size > data.length) {
            s.put(start, end, "errors", `${name}: a single frame of ${size} bytes has ${data.length - at}`);
            break;
          }
          s.put(start, end, "frames", `single, ${size} bytes`);
          message(name, id, data.slice(at, at + size), start, end);
          break;
        }
        case 1: {
          cut(key);
          if (data.length < 8) {
            s.put(start, end, "errors", `${name}: a first frame of only ${data.length} bytes`);
            break;
          }
          const short = low * 256 + data[1];
          const size = short || be(data.slice(2, 6));
          s.put(start, end, "frames", `first of ${size} bytes`);
          open.set(key, { name, size, bytes: data.slice(short ? 2 : 6), next: 1, start, end });
          break;
        }
        case 2: {
          const under = open.get(key);
          s.put(start, end, "frames", `consecutive ${low}`);
          // The capture can begin inside a message: its first frame was not seen.
          if (!under) break;
          if (low !== under.next) {
            s.put(start, end, "errors", `${name}: frame ${low} came, not ${under.next}`);
            cut(key);
            break;
          }
          for (const byte of data.slice(1)) under.bytes.push(byte);
          under.next = (low + 1) % 16;
          under.end = end;
          if (under.bytes.length >= under.size) {
            open.delete(key);
            message(name, id, under.bytes.slice(0, under.size), under.start, end);
          }
          break;
        }
        case 3: {
          const gap = data[2] ?? 0;
          const wait = gap <= 0x7f ? `${gap} ms` : gap >= 0xf1 && gap <= 0xf9 ? `${(gap - 0xf0) * 100} µs` : `reserved ${hex(gap)}`;
          const go = `go on, ${data[1] ? `${data[1]} frames at a time` : "all frames"}, ${wait} apart`;
          s.put(start, end, "frames", `flow control: ${[go, "wait", "too long for me"][low] ?? `status ${low}`}`);
          if (low === 2) s.put(start, end, "errors", `${name}: the message is too long for its receiver`);
          break;
        }
        default:
          s.put(start, end, "errors", `${name}: ${hex(data[0])} starts no ISO-TP frame`);
      }
    }
    for (const key of [...open.keys()]) cut(key);
  },
};
