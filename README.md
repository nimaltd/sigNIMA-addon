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

| Protocol | File | What it reads |
|---|---|---|
| UART | [uart.js](protocols/uart/uart.js) | Asynchronous serial: start bit, data, parity, stop bits |
| SPI | [spi.js](protocols/spi/spi.js) | SCK, MOSI, MISO and CS |
| QSPI | [qspi.js](protocols/qspi/qspi.js) | Quad, dual and single SPI flash: each command's address, mode bits, dummy clocks and data on 1, 2 or 4 lines; fixed phases, QPI and DTR |
| I2C | [i2c.js](protocols/i2c/i2c.js) | SCL and SDA, 7-bit addresses |
| I2S | [i2s.js](protocols/i2s/i2s.js) | Digital audio: I2S, left- and right-justified |
| CAN | [can.js](protocols/can/can.js) | CAN 2.0A/B and CAN FD from a transceiver's RX: IDs, data, stuff bits, CRC-15 |
| USB | [usb.js](protocols/usb/usb.js) | USB 1.1 low and full speed on D+ and D-: PIDs, tokens, data, CRC5 and CRC16 |
| SWD | [swd.js](protocols/swd/swd.js) | ARM Serial Wire Debug: requests, ACKs, data, DP and AP registers |
| JTAG | [jtag.js](protocols/jtag/jtag.js) | The TAP's states, and IR and DR in and out |
| 1-Wire | [onewire.js](protocols/onewire/onewire.js) | Resets, presence, ROM commands and codes, standard and overdrive |
| DHT11 / DHT22 | [dht.js](protocols/dht/dht.js) | Humidity and temperature, checksum checked |
| WS2812 | [ws2812.js](protocols/ws2812/ws2812.js) | Addressable LEDs: each LED's colour, GRB, RGB or with white |
| PWM and servo | [pwm.js](protocols/pwm/pwm.js) | Duty cycle and frequency, or a servo's angle |
| Manchester | [manchester.js](protocols/manchester/manchester.js) | IEEE 802.3 or G. E. Thomas bits, and words of them |
| Modbus RTU | [modbus-rtu.yaml](protocols/modbus-rtu/modbus-rtu.yaml) | Modbus RTU frames on a UART |
| ADS1299 | [ads1299.js](protocols/ads1299/ads1299.js) | TI's EEG front end on SPI: commands, registers in words, and each channel in µV at its own gain |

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
