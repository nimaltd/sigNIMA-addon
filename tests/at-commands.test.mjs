import assert from "node:assert/strict";
import { test } from "node:test";
import at from "../protocols/at-commands/at-commands.js";
import uart from "../protocols/uart/uart.js";
import { ascii, Bus, decodeOn, texts, uartBytes } from "./helpers.mjs";

test("commands, their answers, an error code, the prompt, and the last line with no end", () => {
  const bus = new Bus({ rx: 1 }).hold(50);
  uartBytes(bus, "rx", ascii("AT\r\nOK\r\nAT+CSQ\r\n+CSQ: 21,0\r\n\r\nOK\r\nAT+CPIN?\r\n+CME ERROR: 10\r\nAT+CMGS=\"+123\"\r\n> "));
  uartBytes(bus, "rx", ascii("hello\x1a\r\n+CMGS: 5\r\nAT+CWJAP=?"));
  bus.hold(50);
  const result = decodeOn(at, uart, bus, 1_000_000, { underOptions: { baud: 100_000 } });
  assert.deepEqual(texts(result, "commands"), ["AT", "AT+CSQ (run)", "AT+CPIN? (read)", 'AT+CMGS="+123" (set)', "AT+CWJAP=? (test)"]);
  assert.deepEqual(texts(result, "responses"), ["OK", "+CSQ: 21,0", "OK", "+CME ERROR: 10", "> send data", "hello\\x1a", "+CMGS: 5"]);
  assert.deepEqual(texts(result, "errors"), ["+CME ERROR: 10"]);
});
