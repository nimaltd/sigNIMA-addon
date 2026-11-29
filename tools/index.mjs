// Checks every protocol in protocols/ and writes index.json, the list sigNIMA
// reads to install and update them: `npm run index`. With --check, as CI runs
// it, nothing is written: it fails when a protocol is broken or index.json is
// not as the protocols say.
//
// A protocol is a folder of its own holding one file named for its id: a
// decoder in JavaScript (.js), or a packet description in YAML or JSON (.yaml,
// .yml, .json). Its version and the lowest sigNIMA it works with are in the
// file itself, as `version` and `signima`.

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse as parseYaml } from "yaml";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROTOCOLS = join(ROOT, "protocols");
const INDEX = join(ROOT, "index.json");
/** sigNIMA reads no decoder file bigger than this. */
const MOST_BYTES = 1024 * 1024;
const VERSION = /^\d+\.\d+\.\d+$/;
const ID = /^[a-z0-9][a-z0-9_-]*$/;

const check = process.argv.includes("--check");
const problems = [];
const protocols = [];

for (const folder of readdirSync(PROTOCOLS, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
  const id = folder.name;
  const files = readdirSync(join(PROTOCOLS, id)).filter((name) => /\.(js|ya?ml|json)$/.test(name));
  if (files.length !== 1) {
    problems.push(`protocols/${id}: holds ${files.length} protocol files, not one`);
    continue;
  }
  const file = files[0];
  const path = join(PROTOCOLS, id, file);
  const where = relative(ROOT, path).replaceAll("\\", "/");
  const bytes = readFileSync(path);
  try {
    if (!ID.test(id)) throw new Error("its folder must be named as an id: lower case letters, digits, - and _");
    if (file.replace(/\.[^.]+$/, "") !== id) throw new Error(`its file must be named ${id} and its kind, as ${id}.js`);
    if (bytes.length > MOST_BYTES) throw new Error("it is bigger than the 1 MB sigNIMA reads");
    if (bytes.includes(13)) throw new Error("it has CR line endings: sigNIMA's checks are over LF only");
    const meta = file.endsWith(".js") ? await decoder(path) : packet(bytes.toString("utf8"));
    if (meta.id !== id) throw new Error(`its id is ${meta.id}, not ${id} as its folder is named`);
    if (typeof meta.name !== "string" || !meta.name.trim()) throw new Error("it has no name");
    for (const key of ["version", "signima"]) {
      if (!VERSION.test(String(meta[key] ?? ""))) throw new Error(`its ${key} is ${meta[key] ?? "missing"}: say it as 1.2.3`);
    }
    protocols.push({
      id,
      name: meta.name,
      description: typeof meta.description === "string" ? meta.description : "",
      version: String(meta.version),
      signima: String(meta.signima),
      ...(meta.on ? { on: String(meta.on) } : {}),
      ...(meta.group === "device" ? { group: "device" } : {}),
      file: where,
      size: bytes.length,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    });
  } catch (error) {
    problems.push(`${where}: ${error instanceof Error ? error.message : error}`);
  }
}

/** A decoder's own description of itself, from its module. */
async function decoder(path) {
  const module = await import(pathToFileURL(path).href);
  const meta = module.default;
  if (!meta || typeof meta !== "object") throw new Error("it has no export default {...}");
  if (typeof meta.decode !== "function") throw new Error("it has no decode(s) generator");
  return meta;
}

/** A packet description's own fields. */
function packet(text) {
  const data = parseYaml(text);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("it is not a packet description");
  if (typeof data.on !== "string") throw new Error("it says no decoder to sit on: on: uart, spi or i2c");
  if (!Array.isArray(data.frame) || data.frame.length === 0) throw new Error("its frame lists no fields");
  // YAML reads 1.0.0 as text, and 1.0 as a number: the check above wants three parts either way.
  return data;
}

protocols.sort((a, b) => a.id.localeCompare(b.id));
const text = `${JSON.stringify({ format: "sigNIMA addons", version: 1, protocols }, null, 2)}\n`;

if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  process.exit(1);
}
if (check) {
  let old = "";
  try {
    old = readFileSync(INDEX, "utf8");
  } catch {
    // No index yet is out of date too.
  }
  if (old !== text) {
    console.error("index.json is not as the protocols say: run npm run index, and commit what it writes");
    process.exit(1);
  }
  console.log(`${protocols.length} protocols, index.json up to date`);
} else {
  writeFileSync(INDEX, text);
  console.log(`${protocols.length} protocols written to index.json`);
}
