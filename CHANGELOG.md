# Changelog

Each protocol has a version of its own, in its file and in `index.json`. This
lists what changed in each, newest first.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and each protocol follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 2026-11-29

### Added

- ADS1299 1.0.0: TI's 4, 6 and 8 channel EEG front end, on top of SPI in mode 1: its
  commands, the registers written and read with what they say, and each data frame's
  lead-off status and channels in µV, at the gain each channel's CHnSET has, or one
  chosen. The channels come from the ID register, and daisy-chained chips show one
  frame after another. A model for any SPI chip: a decoder on top of SPI reads both
  lines. sigNIMA lists it as a component on a bus.

- CAN 1.0.0: CAN 2.0A and 2.0B from a transceiver's RX, stuff bits taken out, the
  bit timing found again at each change, and the CRC-15 checked; CAN FD with its data
  phase at the data rate after BRS. Each frame is handed on, for packets on CAN.
- QSPI 1.0.0: quad, dual and single SPI flash, by command, by fixed phases or as
  data only: command, address, mode bits, dummy clocks and data on 1, 2 or 4 lines,
  QPI and DTR, every SPI mode and either CS.
- USB 1.0.0: low and full speed on D+ and D-, NRZI and bit stuffing, PIDs, tokens,
  SOF, data and handshakes, the CRC5 and CRC16 checked, resets and keep-alives.
- SWD 1.0.0, JTAG 1.0.0, I2S 1.0.0, 1-Wire 1.0.0, PWM and servo 1.0.0, Manchester
  1.0.0.
- DHT11 / DHT22 1.0.0 and WS2812 1.0.0, which sigNIMA lists as devices: each says
  `group: "device"`, and `index.json` carries it.
- Tests: each decoder decodes signals made for it, with a copy of sigNIMA's engine.

- UART 1.0.0, SPI 1.0.0, I2C 1.0.0 and Modbus RTU 1.0.0, as they were built
  into sigNIMA until now. SPI waits for its chip select where a capture starts with
  the chip selected.
