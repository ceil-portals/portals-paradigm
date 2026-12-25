// Copyright (c) 2026 ceil.dev
// SPDX-License-Identifier: MIT

// Checks frames against frame.schema.json, and keeps examples.txt in sync with examples.json.
//
//   node check.mjs                        the examples in examples.json, and examples.txt in sync with them
//   node check.mjs --write                the same, after writing examples.txt from examples.json
//   node check.mjs frames.jsonl           your own frames, one per line
//   node check.mjs v0 [frames.jsonl]      the same, against the version in the folder `v0`
//
// It has no dependencies. It supports only the keywords that the schemas use, and stops with an
// error when a schema uses one that it does not support.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const words = process.argv.slice(2);
const write = words[0] === "--write";
if (write) words.shift();
// If the first argument names a folder next to this file that contains a schema, it selects that version.
const version = words[0] !== undefined && existsSync(new URL(`${words[0]}/frame.schema.json`, import.meta.url)) ? words.shift() : ".";
const read = (name) => JSON.parse(readFileSync(new URL(`${version}/${name}`, import.meta.url), "utf8"));
const schema = read("frame.schema.json");

/** Keywords that place no constraint on a value. */
const NOTES = new Set(["$schema", "title", "description", "$defs"]);

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const typeOf = (value) => (value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value);

/** Returns the check for one schema file. The check returns the reason a value fails one of the file's rules, or
 * undefined if the value passes. */
const reader = (root) => {
  const wrong = (rule, value, at) => {
    if (rule === true) return undefined;
    if (rule === false) return `${at} must not be there`;
    for (const [keyword, said] of Object.entries(rule)) {
      if (NOTES.has(keyword)) continue;
      if (!Object.hasOwn(keywords, keyword)) throw new Error(`check.mjs does not support the keyword "${keyword}"`);
      const why = keywords[keyword](said, value, at, rule);
      if (why) return why;
    }
    return undefined;
  };

  const keywords = {
    $ref: (said, value, at) => wrong(said.slice(2).split("/").reduce((node, key) => node[key], root), value, at),
    type: (said, value, at) => (typeOf(value) === said || (said === "number" && typeOf(value) === "integer") ? undefined : `${at} must be ${said}`),
    const: (said, value, at) => (JSON.stringify(value) === JSON.stringify(said) ? undefined : `${at} must be ${JSON.stringify(said)}`),
    enum: (said, value, at) => (said.includes(value) ? undefined : `${at} must be one of: ${said.join(", ")}`),
    minimum: (said, value, at) => (typeof value !== "number" || value >= said ? undefined : `${at} must be ${said} or more`),
    maximum: (said, value, at) => (typeof value !== "number" || value <= said ? undefined : `${at} must be ${said} or less`),
    // A length is counted in characters, not in bytes.
    minLength: (said, value, at) => (typeof value !== "string" || [...value].length >= said ? undefined : `${at} must have ${said} characters or more`),
    maxLength: (said, value, at) => (typeof value !== "string" || [...value].length <= said ? undefined : `${at} must have ${said} characters or less`),
    // A pattern is a JavaScript regular expression. It is not anchored, so the schema includes ^ and $ itself.
    pattern: (said, value, at) => (typeof value !== "string" || new RegExp(said, "u").test(value) ? undefined : `${at} must match ${said}`),
    required: (said, value, at) => {
      const missing = isObject(value) ? said.find((key) => !Object.hasOwn(value, key)) : undefined;
      return missing === undefined ? undefined : `${at} needs "${missing}"`;
    },
    properties: (said, value, at) => {
      if (!isObject(value)) return undefined;
      for (const [key, rule] of Object.entries(said)) {
        const why = Object.hasOwn(value, key) ? wrong(rule, value[key], `${at}.${key}`) : undefined;
        if (why) return why;
      }
      return undefined;
    },
    additionalProperties: (said, value, at, rule) => {
      if (!isObject(value)) return undefined;
      for (const key of Object.keys(value)) {
        const why = Object.hasOwn(rule.properties ?? {}, key) ? undefined : wrong(said, value[key], `${at}.${key}`);
        if (why) return why;
      }
      return undefined;
    },
    items: (said, value, at) => {
      if (!Array.isArray(value)) return undefined;
      for (const [index, item] of value.entries()) {
        const why = wrong(said, item, `${at}[${index}]`);
        if (why) return why;
      }
      return undefined;
    },
    oneOf: (said, value, at) => {
      const whys = said.map((rule) => wrong(rule, value, at));
      const fit = whys.filter((why) => why === undefined).length;
      if (fit === 1) return undefined;
      if (fit > 1) return `${at} matches ${fit} kinds, but must match exactly one`;
      // Lists each kind with its own reason, named by the last segment of its `$ref`.
      return `${at} matches none of the kinds (${whys.map((why, index) => `${said[index].$ref?.split("/").at(-1) ?? index + 1}: ${why}`).join("; ")})`;
    },
    not: (said, value, at) => (wrong(said, value, at) === undefined ? `${at} must not be: ${JSON.stringify(said)}` : undefined),
  };

  return wrong;
};

const wrong = reader(schema);

/** The header of examples.txt. */
const HEADER = [
  "# The frames of examples.json as bytes, for a library that does not read JSON. check.mjs generates this file",
  "# from examples.json: change that file, then run `node check.mjs --write`.",
  "#",
  "# A line that starts with # is a comment, and an empty line is skipped. The first remaining line states the",
  "# version of the frames in the test cases. Each line after it is one test case:",
  "#",
  "#   frames <version>",
  "#   valid <hex> <name>   a frame as a writer writes it: a reader accepts it, and writes it again as the same bytes",
  "#   other <hex> <name>   a frame of another version: a reader reads its two ids and nothing else (rule 20)",
  "#   drop <hex> <name>    bytes that are not a frame, which a reader drops (rule 13)",
  "#",
  "# One space between the fields. The hex is lower case, two digits per byte. The name runs to the end of the line.",
  "# Lines end with a single line feed, the file is UTF-8, and no line is longer than 8191 bytes.",
];

/** Returns the lines of examples.txt: the version of the frames, then each valid frame, each frame of another version
 * and each byte string that is not a frame, as bytes. Throws on a case that cannot be written as one line of that form. */
const linesOf = (examples) => {
  if (!Number.isInteger(examples.version) || examples.version < 1) throw new Error("examples.json must have a version of 1 or more");
  const line = (kind, { name, bytes }) => {
    if (typeof bytes !== "string" || !/^(?:[0-9a-f]{2})+$/.test(bytes)) throw new Error(`the bytes of "${name}" must be lower-case hex, two digits per byte`);
    if (typeof name !== "string" || name === "" || /[\r\n]/.test(name)) throw new Error(`a name must be a non-empty, single-line string: ${JSON.stringify(name)}`);
    const one = `${kind} ${bytes} ${name}`;
    if (new TextEncoder().encode(one).length > 8191) throw new Error(`the line of "${name}" is longer than 8191 bytes`);
    return one;
  };
  const { valid, another, dropped } = examples.frames;
  const groups = [valid.map((one) => line("valid", one)), another.map((one) => line("other", one)), dropped.map((one) => line("drop", one))];
  return [...HEADER, `frames ${examples.version}`, ...groups.flatMap((lines) => ["", ...lines])];
};

let checked = 0;
let failed = 0;
const fail = (line) => {
  failed += 1;
  console.log(`  FAIL  ${line}`);
};

const file = words[0];
if (file === undefined) {
  const examples = read("examples.json");
  for (const [group, key] of [
    ["frames", "frame"],
    ["payloads", "payload"],
  ]) {
    // A group may name its own schema file. Otherwise an example is a frame, or names a
    // definition in the frame's schema with `shape`.
    const other = examples[group].schema === undefined ? undefined : read(examples[group].schema);
    for (const valid of [true, false])
      for (const example of examples[group][valid ? "valid" : "invalid"]) {
        checked += 1;
        const why =
          other !== undefined
            ? reader(other)(other, example[key], key)
            : wrong(example.shape === undefined ? schema : schema.$defs[example.shape], example[key], example.shape ?? "frame");
        if (valid && why !== undefined) fail(`${example.name}: ${why}`);
        else if (!valid && why === undefined) fail(`${example.name}: it was accepted, but it should be rejected`);
        else console.log(valid ? `  ok    ${example.name}` : `  ok    rejected: ${example.name}`);
      }
  }

  // The frames as bytes, for a library that does not read JSON. The folder `v0` has no such file.
  if (version === ".") {
    checked += 1;
    const where = new URL("examples.txt", import.meta.url);
    try {
      const text = `${linesOf(examples).join("\n")}\n`;
      if (write) writeFileSync(where, text);
      if (existsSync(where) && readFileSync(where, "utf8") === text)
        console.log(`  ok    examples.txt: version ${examples.version}, ${examples.frames.valid.length} valid frames, ${examples.frames.another.length} frames of another version and ${examples.frames.dropped.length} byte strings that are dropped`);
      else fail("examples.txt is out of sync with examples.json: run `node check.mjs --write` to regenerate it");
    } catch (error) {
      fail(`examples.txt: ${error.message}`);
    }
  }
} else {
  const lines = readFileSync(file, "utf8").split("\n");
  for (const [index, line] of lines.entries()) {
    if (line.trim() === "") continue;
    checked += 1;
    let why;
    try {
      why = wrong(schema, JSON.parse(line), "frame");
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      why = "it is not JSON";
    }
    if (why !== undefined) fail(`line ${index + 1}: ${why}\n        ${line}`);
  }
}

const what = `${file === undefined ? "checks of the examples" : "frames"}${version === "." ? "" : ` of ${version}`}`;
console.log("---");
console.log(failed === 0 ? `PASS, ${checked} ${what}` : `FAIL, ${failed} of ${checked} ${what}`);
process.exit(failed === 0 ? 0 : 1);
