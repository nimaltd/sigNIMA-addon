# 🧩 sigNIMA-addon

[![Check](https://github.com/nimaltd/sigNIMA-addon/actions/workflows/check.yml/badge.svg)](https://github.com/nimaltd/sigNIMA-addon/actions/workflows/check.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE.md)

The protocols of [sigNIMA](https://github.com/nimaltd/sigNIMA), the logic analyzer app:
the decoders and packet descriptions it reads signals with.

sigNIMA installs them when it is installed, and updates them from inside the app, with
Decode > Protocols. They are not built into it: a new protocol, or a fix to one, reaches
everyone as soon as it is here on `main`, with no new sigNIMA.

---

## 📦 The protocols

sigNIMA's Add decoder lists them as here: protocols, devices with signals of their own, and
components that sit on a protocol.

### Protocols

| Protocol | File | What it reads |
|---|---|---|
| UART | [uart.js](protocols/uart.js) | Asynchronous serial: start bit, data, parity, stop bits |
| SPI | [spi.js](protocols/spi.js) | SCK, MOSI, MISO and CS |
| QSPI | [qspi.js](protocols/qspi.js) | Quad, dual and single SPI flash: each command's address, mode bits, dummy clocks and data on 1, 2 or 4 lines; fixed phases, QPI and DTR |
| I2C | [i2c.js](protocols/i2c.js) | SCL and SDA, 7-bit addresses |
| I3C | [i3c.js](protocols/i3c.js) | MIPI I3C SDR: addresses, CCCs, T-bits, and dynamic address assignment |
| I2S | [i2s.js](protocols/i2s.js) | Digital audio: I2S, left- and right-justified |
| CAN | [can.js](protocols/can.js) | CAN 2.0A/B and CAN FD from a transceiver's RX: IDs, data, stuff bits, CRC-15 |
| LIN | [lin.js](protocols/lin.js) | LIN frames: break, sync, protected ID, data, classic or enhanced checksum; the bit rate from each sync |
| USB | [usb.js](protocols/usb.js) | USB 1.1 low and full speed on D+ and D-: PIDs, tokens, data, CRC5 and CRC16 |
| USB Power Delivery | [usb-pd.js](protocols/usb-pd.js) | USB PD on CC: BMC, SOP, messages, each PDO's voltage and current, requests, CRC-32 |
| SDIO / SD (native mode) | [sdio.js](protocols/sdio.js) | SD, SDIO and eMMC on CLK, CMD and DAT0-3: commands, responses, CID and CSD, data blocks with each line's CRC16 |
| MDIO | [mdio.js](protocols/mdio.js) | Ethernet PHY management, clause 22 and 45, with the standard registers named |
| SWD | [swd.js](protocols/swd.js) | ARM Serial Wire Debug: requests, ACKs, data, DP and AP registers |
| SWO (ITM) | [swo.js](protocols/swo.js) | ARM trace on one pin, UART or Manchester: printf in lines, exceptions, PC samples, watched data, timestamps |
| JTAG | [jtag.js](protocols/jtag.js) | The TAP's states, and IR and DR in and out |
| 1-Wire | [onewire.js](protocols/onewire.js) | Resets, presence, ROM commands and codes, standard and overdrive |
| PS/2 | [ps2.js](protocols/ps2.js) | Keyboards and mice, both directions, parity checked, keys pressed and released by name |
| Wiegand | [wiegand.js](protocols/wiegand.js) | Card and keypad readers on D0 and D1: 26, 34 and 37-bit cards, parity checked, keys |
| IR remote (NEC, RC5) | [ir-remote.js](protocols/ir-remote.js) | From an IR receiver's output: NEC, extended NEC, Samsung, repeats, and RC5 with its toggle bit |
| DMX512 | [dmx512.js](protocols/dmx512.js) | Stage lighting from an RS-485 RX: break, MAB, start code, and each slot's value |
| DShot | [dshot.js](protocols/dshot.js) | DShot150 to 1200 to ESCs: throttle, commands, telemetry bit, CRC; bidirectional too |
| PWM and servo | [pwm.js](protocols/pwm.js) | Duty cycle and frequency, or a servo's angle |
| Quadrature encoder | [quadrature.js](protocols/quadrature.js) | A, B and index: position, direction, speed in steps/s or rpm |
| SSI encoder | [ssi.js](protocols/ssi.js) | Absolute encoders: position and turns, Gray code or binary, status bits |
| BiSS-C | [biss-c.js](protocols/biss-c.js) | Absolute encoders: position, turns, error and warning bits, CRC-6 checked |
| STEP / DIR | [step-dir.js](protocols/step-dir.js) | Stepper drivers' STEP, DIR and EN: position, direction, step rate or rpm |
| Manchester | [manchester.js](protocols/manchester.js) | IEEE 802.3 or G. E. Thomas bits, and words of them |
| Modbus RTU | [modbus-rtu.yaml](protocols/modbus-rtu.yaml) | Modbus RTU frames on a UART |
| SMBus / PMBus | [smbus.js](protocols/smbus.js) | SMBus transactions on I2C with the PEC checked; PMBus and Smart Battery commands with their values |
| AT commands | [at-commands.js](protocols/at-commands.js) | Commands to modems and modules on a UART, their answers, OK and ERROR codes |
| MIDI | [midi.js](protocols/midi.js) | MIDI 1.0 on a UART: notes, controllers, programs, pitch bend, SysEx, real-time |
| S.BUS | [sbus.js](protocols/sbus.js) | RC receivers on a UART at 100000 8E2 inverted: 16 channels, flags, failsafe |
| CANopen | [canopen.js](protocols/canopen.js) | On CAN: NMT, SYNC, EMCY, PDOs, heartbeats, and SDOs with objects and abort codes |
| J1939 | [j1939.js](protocols/j1939.js) | On CAN: PGNs, values in their units, the transport protocol put back together, DM1 trouble codes |
| UDS / OBD-II | [uds.js](protocols/uds.js) | On CAN: ISO-TP put back together, UDS services and refusals, OBD-II live data in its units, VINs, trouble codes |

### Devices

| Device | File | What it reads |
|---|---|---|
| DHT11 / DHT22 | [dht.js](protocols/dht.js) | Humidity and temperature, checksum checked |
| WS2812 | [ws2812.js](protocols/ws2812.js) | Addressable LEDs: each LED's colour, GRB, RGB or with white |
| HD44780 LCD | [hd44780.js](protocols/hd44780.js) | Character LCDs in 4 or 8 bits: instructions, cursor moves, text, the busy flag |
| HX711 | [hx711.js](protocols/hx711.js) | Load-cell ADC: each 24-bit reading, the next gain and channel, and a weight |

### Components on a bus

| Component | File | On | What it reads |
|---|---|---|---|
| ADS1299 | [ads1299.js](protocols/ads1299.js) | SPI | TI's EEG front end: commands, registers in words, and each channel in µV at its own gain |
| SPI flash (25 series, W25Q) | [spi-flash.js](protocols/spi-flash.js) | SPI | Reads, programs, erases, status registers, the JEDEC ID with its maker and size |
| nRF24L01+ | [nrf24l01.js](protocols/nrf24l01.js) | SPI | Commands, registers with what they say, payloads, and STATUS |
| SD card (SPI mode) | [sd-spi.js](protocols/sd-spi.js) | SPI | Commands, R1/R3/R7, data blocks with CRC16, CID and CSD |
| MCP2515 | [mcp2515.js](protocols/mcp2515.js) | SPI | Instructions, registers by name, and the CAN frames in its buffers |
| SX127x LoRa (SX1276, RFM95) | [sx127x.js](protocols/sx127x.js) | SPI | Registers in LoRa and FSK mode, the frequency, modes, and the FIFO |
| TFT display (ILI9341, ST7735, ST7789) | [tft-spi.js](protocols/tft-spi.js) | SPI and D/C | Commands, the window, the pixel format, and the pixels |
| MAX7219 / MAX7221 | [max7219.js](protocols/max7219.js) | SPI | Digits in Code B or segments, intensity, scan limit, chained chips |
| ENC28J60 | [enc28j60.js](protocols/enc28j60.js) | SPI | Opcodes, banked registers, PHY registers, and Ethernet frames in its buffer |
| EEPROM 24Cxx | [eeprom-24cxx.js](protocols/eeprom-24cxx.js) | I2C | Writes, random and current-address reads, write-cycle polling |
| SSD1306 / SH1106 OLED | [ssd1306.js](protocols/ssd1306.js) | I2C | Commands with what they set, and display data by page and column |
| BME280 / BMP280 | [bme280.js](protocols/bme280.js) | I2C | Settings, and °C, hPa and %RH with the chip's own calibration |
| MPU-6050 / MPU-6500 / MPU-9250 | [mpu6050.js](protocols/mpu6050.js) | I2C | Registers, and g, °/s and °C at the full scale set |
| DS3231 / DS1307 RTC | [ds3231.js](protocols/ds3231.js) | I2C | Time and date, alarms, control, status and temperature |
| INA219 / INA226 | [ina219.js](protocols/ina219.js) | I2C | Shunt and bus voltage, current and power |
| SHT3x / SHT4x | [sht3x.js](protocols/sht3x.js) | I2C | °C and %RH with each CRC checked, status and serial number |
| ADS1115 / ADS1015 | [ads1115.js](protocols/ads1115.js) | I2C | The configuration, and each conversion in volts |
| I/O expander (PCF8574, MCP23017) | [io-expander.js](protocols/io-expander.js) | I2C | Pins written and read; MCP23017 and MCP23008 registers by name |
| NMEA 0183 (GPS) | [nmea0183.js](protocols/nmea0183.js) | UART | Sentences with checksums: time, position, fix, satellites, speed |
| TMC2209 / TMC2208 | [tmc2209.js](protocols/tmc2209.js) | UART | Writes, reads and replies with the CRC checked, registers with what they set |

Each one's version, and the lowest sigNIMA it works with, are in
[index.json](index.json).

---

## 🔄 How sigNIMA uses them

- **Installed with sigNIMA.** Its installer holds a copy of this repository's
  protocols, so it reads signals with them from the first start, with no network.
- **Updated from here.** sigNIMA reads [index.json](index.json) from `main`, and
  Decode > Protocols lists each protocol with the version installed and the newest
  one. Update or Update all fetches the new files, checked against their SHA-256.
- **Never too new.** A protocol whose `signima` is newer than the sigNIMA running
  is not installed: sigNIMA says which version it needs, and keeps the one it has.
- **Yours come first.** sigNIMA keeps these in `Documents/sigNIMA/addons`, apart
  from your own `Documents/sigNIMA/decoders`. A file of yours with the same id takes
  the place of one of these, and an update never touches your files.

---

## ✍️ Adding or changing a protocol

A protocol is a folder of its own in [protocols](protocols), holding one file named
for its id: a decoder in JavaScript, or a packet description in YAML or JSON. How
to write each is in sigNIMA's
[docs/DECODERS.md](https://github.com/nimaltd/sigNIMA/blob/main/docs/DECODERS.md).
Beside what that says, the file has two more fields:

- `version`: the protocol's own version, as 1.2.3. Raise it with every change, or
  sigNIMA does not see that there is one.
- `signima`: the lowest sigNIMA version the protocol works with, as 0.1.0. Raise it
  when the protocol uses something a sigNIMA version brought.

```js
export default {
  id: "my-bus",
  name: "My bus",
  version: "1.0.0",
  signima: "0.1.0",
  // channels, options, rows and decode(s), as DECODERS.md says
};
```

```yaml
id: my-sensor
name: My sensor
version: 1.0.0
signima: 0.1.0
on: uart
frame:
  - sync: 0xAA
  - value: u16
```

Then run `npm install` once and `npm run index`, which checks every protocol and
writes [index.json](index.json), and commit both. Each decoder has a test in
[tests](tests), which makes the signal it reads and checks what it finds, run by
a copy of sigNIMA's own engine with `npm test`. CI runs both on every push and
pull request: a broken protocol, a failing test, or an index.json that is not as
the protocols say, fails it. More is in [CONTRIBUTING.md](CONTRIBUTING.md).

---

## 📜 License

Apache 2.0, see [LICENSE.md](LICENSE.md) and [NOTICE](NOTICE).
