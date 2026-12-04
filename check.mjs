// Copyright (c) 2026 ceil.dev
// SPDX-License-Identifier: MIT

// Checks frames against frame.schema.json, and keeps examples.txt in step with examples.json.
//
//   node check.mjs                        the examples in examples.json, and examples.txt in step with them
//   node check.mjs --write                the same, after writing examples.txt from examples.json
//   node check.mjs frames.jsonl           frames of your own, one per line
//   node check.mjs v0 [frames.jsonl]      the same, against the version in the folder `v0`
//
// It has no dependencies. It reads only the keywords the schemas use, and stops when a schema
// uses one that it does not read.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const words = process.argv.slice(2);
const write = words[0] === "--write";
if (write) words.shift();
// A first word that names a folder beside this file with a schema in it picks that version.
const version = words[0] !== undefined && existsSync(new URL(`${words[0]}/frame.schema.json`, import.meta.url)) ? words.shift() : ".";
const read = (name) => JSON.parse(readFileSync(new URL(`${version}/${name}`, import.meta.url), "utf8"));
const schema = read("frame.schema.json");

/** Keywords that say nothing about a value. */
const NOTES = new Set(["$schema", "title", "description", "$defs"]);

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const typeOf = (value) => (value === null ? "null" : Array.isArray(value) ? "array" : Number.isInteger(value) ? "integer" : typeof value);

/** The check for one schema file: why a value is not what one of its rules says, or undefined when it is. */
const reader = (root) => {
  const wrong = (rule, value, at) => {
    if (rule === true) return undefined;
    if (rule === false) return `${at} must not be there`;
    for (const [keyword, said] of Object.entries(rule)) {
      if (NOTES.has(keyword)) continue;
      if (!Object.hasOwn(keywords, keyword)) throw new Error(`check.mjs does not read the keyword "${keyword}"`);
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
    // A pattern is a regular expression of JavaScript. It is not anchored: the schema says ^ and $ itself.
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
      if (fit > 1) return `${at} is ${fit} kinds at once`;
      // Each kind with its own reason, named by the last word of its `$ref`.
      return `${at} is none of the kinds (${whys.map((why, index) => `${said[index].$ref?.split("/").at(-1) ?? index + 1}: ${why}`).join("; ")})`;
    },
    not: (said, value, at) => (wrong(said, value, at) === undefined ? `${at} must not be: ${JSON.stringify(said)}` : undefined),
  };

  return wrong;
};

const wrong = reader(schema);

/** The top of examples.txt. */
const HEADER = [
  "# The frames of examples.json as bytes, for a library that reads no JSON. check.mjs makes this file from",
  "# examples.json: change that file, then run `node check.mjs --write`.",
  "#",
  "# A line that starts with # is a comment, and an empty line is skipped. The first other line says which version",
  "# of the frames the cases are. Each line after it is one case:",
  "#",
  "#   frames <version>",
  "#   valid <hex> <name>   a frame as a writer writes it: a reader takes it, and writes it again as the same bytes",
  "#   drop <hex> <name>    bytes that are not a frame, which a reader drops (rule 13)",
  "#",
  "# One space between the fields. The hex is lower case, two digits a byte. The name runs to the end of the line.",
  "# Lines end with a line feed alone, the file is UTF-8, and no line is longer than 8191 bytes.",
];

/** The lines of examples.txt: the version of the frames, then each valid frame and each byte string that is no
 * frame, as bytes. It throws at a case that cannot be one line of that form. */
const linesOf = (examples) => {
  if (!Number.isInteger(examples.version) || examples.version < 1) throw new Error("examples.json states no version");
  const line = (kind, { name, bytes }) => {
    if (typeof bytes !== "string" || !/^(?:[0-9a-f]{2})+$/.test(bytes)) throw new Error(`the bytes of "${name}" are not lower-case hex, two digits a byte`);
    if (typeof name !== "string" || name === "" || /[\r\n]/.test(name)) throw new Error(`a name is not one line of text: ${JSON.stringify(name)}`);
    const one = `${kind} ${bytes} ${name}`;
    if (new TextEncoder().encode(one).length > 8191) throw new Error(`the line of "${name}" is longer than 8191 bytes`);
    return one;
  };
  const { valid, dropped } = examples.frames;
  return [...HEADER, `frames ${examples.version}`, "", ...valid.map((one) => line("valid", one)), "", ...dropped.map((one) => line("drop", one))];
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
    // A group may name a schema file of its own. Otherwise an example is a frame, or names a
    // definition of the frame's schema by `shape`.
    const other = examples[group].schema === undefined ? undefined : read(examples[group].schema);
    for (const valid of [true, false])
      for (const example of examples[group][valid ? "valid" : "invalid"]) {
        checked += 1;
        const why =
          other !== undefined
            ? reader(other)(other, example[key], key)
            : wrong(example.shape === undefined ? schema : schema.$defs[example.shape], example[key], example.shape ?? "frame");
        if (valid && why !== undefined) fail(`${example.name}: ${why}`);
        else if (!valid && why === undefined) fail(`${example.name}: it was taken, and it should be refused`);
        else console.log(valid ? `  ok    ${example.name}` : `  ok    refused: ${example.name}`);
      }
  }

  // The frames as bytes, for a library that reads no JSON. The folder `v0` has none.
  if (version === ".") {
    checked += 1;
    const where = new URL("examples.txt", import.meta.url);
    try {
      const text = `${linesOf(examples).join("\n")}\n`;
      if (write) writeFileSync(where, text);
      if (existsSync(where) && readFileSync(where, "utf8") === text)
        console.log(`  ok    examples.txt: version ${examples.version}, ${examples.frames.valid.length} valid frames and ${examples.frames.dropped.length} byte strings that are dropped`);
      else fail("examples.txt is not in step with examples.json: `node check.mjs --write` writes it");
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
