import assert from "node:assert/strict";
import { test } from "node:test";
import nmea from "../protocols/nmea0183/nmea0183.js";
import uart from "../protocols/uart/uart.js";
import { ascii, Bus, decodeOn, texts, uartBytes } from "./helpers.mjs";

const read = (bus) => decodeOn(nmea, uart, bus, 1_000_000, { underOptions: { baud: 100_000 } });

test("GGA and RMC with what they say, and a checksum that is wrong", () => {
  const bus = new Bus({ rx: 1 }).hold(50);
  uartBytes(bus, "rx", ascii("$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47\r\n"));
  uartBytes(bus, "rx", ascii("$GNRMC,123519,A,4807.038,N,01131.000,E,022.4,084.4,230394,003.1,W*74\r\n"));
  uartBytes(bus, "rx", ascii("$GPGSV,3,1,11,03,03,111,00*70\r\n"));
  bus.hold(50);
  const result = read(bus);
  assert.deepEqual(texts(result, "sentences"), ["GPGGA: fix data, GPS", "GNRMC: recommended minimum, GNSS", "GPGSV: satellites in view, GPS"]);
  assert.deepEqual(texts(result, "meaning"), [
    "12:35:19 UTC, 48.11730° N, 11.51667° E, GPS fix, 8 satellites, 545.4 m",
    "12:35:19 UTC, valid, 48.11730° N, 11.51667° E, 41.5 km/h, course 084.4°, 1994-03-23",
    "message 1 of 3, 11 satellites in view",
  ]);
  assert.deepEqual(texts(result, "errors"), ["checksum 70, not 4A"]);
});
