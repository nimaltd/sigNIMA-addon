// Puts the note on the copy of sigNIMA's engine that `npm run engine` made, in place of the old copy.
import { readFileSync, renameSync, writeFileSync } from "node:fs";

const note = readFileSync("tools/engine.ts", "utf8").split("\n").slice(0, 4).join("\n");
writeFileSync("tools/engine.copy.ts", `${note}\n${readFileSync("tools/engine.copy.ts", "utf8")}`);
renameSync("tools/engine.copy.ts", "tools/engine.ts");
