# Contributing

Thanks for wanting to help. A new protocol, a fix to one, or a report of a
protocol that reads a signal wrong are all welcome. There is no contributor
agreement to sign: under section 5 of the Apache Licence 2.0, anything you
submit for inclusion is covered by the project's own licence.

## Reporting a protocol that reads wrong

Open an issue with the sigNIMA version (it is in the status bar), the protocol and
its version (Decode > Protocols), its options, and a capture file that shows it:
sigrok's `.sr`, VCD or CSV, as sigNIMA saves them.

## Adding or changing a protocol

1. Write it, or change it, in `protocols/<id>/<id>.js` (or `.yaml`, `.yml`, `.json`)
   as sigNIMA's
   [docs/DECODERS.md](https://github.com/nimaltd/sigNIMA/blob/main/docs/DECODERS.md)
   says. Try it first in your own `Documents/sigNIMA/decoders` folder: sigNIMA
   reads it again as soon as it is saved.
2. Raise its `version`: the last number for a fix, the middle one for something
   new, the first when its options or rows change so that saved tabs read
   differently.
3. Set its `signima` to the lowest sigNIMA version it works with, and, for a
   chip or a device rather than a protocol, `group: "device"`: sigNIMA lists it
   with the devices, or, when it sits on a protocol with `on`, with the
   components on a bus.
4. Add or change its test in `tests/<id>.test.mjs`: make the signal it reads with
   the `Bus` in [tests/helpers.mjs](tests/helpers.mjs), at real timings, and check
   what it finds. `npm test` runs them all with a copy of sigNIMA's engine,
   `tools/engine.ts`; `npm run engine` copies it again from `../sigNIMA`.
5. Run `npm install` once, then `npm run index`, and commit the protocol with the
   index.json it writes.
6. Add a line for it to CHANGELOG.md, and open a pull request.

Once it is on `main`, every sigNIMA can install it, or update to it, from
Decode > Protocols.
