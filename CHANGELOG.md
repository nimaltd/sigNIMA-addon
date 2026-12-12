# Changelog

Each protocol has a version of its own, in its file and in `index.json`. This
lists what changed in each, newest first.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and each protocol follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 2026-12-12

### Added

- SWO, the trace pin of ARM's Cortex-M, as a UART or Manchester-coded: printf on the
  ITM's ports in lines, exceptions, PC samples, watched data, timestamps, overflows.
- SSI and BiSS-C absolute encoders: position and turns; BiSS-C's CRC-6, error and
  warning bits, tested on answers of real encoders from RLS's application note.
- UDS and OBD-II on CAN: ISO-TP messages put back together, services, refusals,
  live data in its units, VINs, and trouble codes.

### Changed

- Each protocol is one file in `protocols/`, named for its id, as
  `protocols/uart.js`: the folder each had of its own is gone. `index.json` lists
  the new places, and sigNIMA installs and updates them as before.

## 2026-11-29

### Added

- 39 protocols, devices and chips, each 1.0.0 with tests of its own:
  - Buses: I3C (SDR, CCCs, T-bits and dynamic address assignment), LIN (the bit
    rate from each sync, classic and enhanced checksums), USB Power Delivery (BMC on
    CC, SOP, PDOs and requests, CRC-32), SDIO and SD in native mode (CMD and one or
    four DAT lines, every CRC), MDIO (clause 22 and 45), PS/2, Wiegand, IR remotes
    (NEC, Samsung, RC5), DMX512, DShot (150 to 1200, bidirectional), quadrature
    encoders and STEP/DIR.
  - On top of a protocol: SMBus and PMBus (the PEC, LINEAR11 and LINEAR16, Smart
    Battery), AT commands, MIDI, S.BUS, CANopen (NMT, PDOs, SDOs and abort codes),
    and J1939 (PGNs in their units, the transport protocol, DM1).
  - Devices: HD44780 character LCDs in 4 and 8 bits, and the HX711 load-cell ADC.
  - Components on SPI: SPI NOR flash (W25Q and the 25 series), nRF24L01+, SD cards
    in SPI mode, MCP2515, SX127x LoRa, TFT displays with MIPI DCS (ILI9341, ST7735,
    ST7789, with D/C read beside SPI), MAX7219 and ENC28J60.
  - Components on I2C: 24Cxx EEPROMs, SSD1306 and SH1106 OLEDs, BME280 and BMP280
    (in °C, hPa and %RH with the chip's own calibration), MPU-6050, -6500 and -9250,
    DS3231 and DS1307 clocks, INA219 and INA226, SHT3x and SHT4x, ADS1115 and
    ADS1015, and the PCF8574, PCF8575, MCP23017 and MCP23008 I/O expanders.
  - Components on UART: NMEA 0183 from GPS receivers, and the TMC2209 and TMC2208
    stepper drivers.
- Test helpers for SPI, I2C, UART and CAN signals, and for decoders on top of
  another.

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

### Fixed

- I2C 1.0.1: no error at each stop and repeated start. Each comes with a clock of
  its own, SCL rising before SDA changes, which was taken for a bit.
