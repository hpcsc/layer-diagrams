#!/usr/bin/env node
const fs = require("fs");
const path = require("path");
const { check, model, build, svg, load, extract } = require("./src");

const usage = `Usage:
  layer-diagrams extract <language> <folder> [--include <pattern>]... [--exclude <pattern>]... [-o <imports.json>]
  layer-diagrams check <file>
  layer-diagrams build <file> [-o <out.html>] [--strict]
  layer-diagrams svg <file> [--view crossings|uses] [--file <id>] [--width <n>] [--theme light|dark] [--strict] [-o <out.svg>]

<file> is a diagram: a .json file, or a JavaScript module that exports the same object.

extract  reads the code in <folder> and writes its files and the imports between them as JSON, to
         -o or to the standard output. The languages are: python, go. A pattern matches the id of a
         file. In Python, the id is the module name, for example shop.orders or clerk-audit. In Go,
         the id is the folder of the package, relative to <folder>, for example internal/orders.
         * matches any text, ? one character. Set GOFLAGS to give go list its build tags.
check    prints each problem that it finds, and exits with code 1 when there is one. An edge that
         points up a layer and is not allowed is a problem. A cycle of imports is a problem.
build    writes one HTML file that opens on its own.
svg      writes the map as one SVG image. --view crossings, the default, draws the edges that point
         up a layer and the edges inside one layer. --view uses draws what --file reaches.
--strict stops when the check finds a problem.`;

const [command, ...rest] = process.argv.slice(2);
const option = name => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : undefined;
};
const options = name => rest.flatMap((arg, i) => (arg === name ? [rest[i + 1]] : []));
const flag = name => rest.includes(name);
const VALUED = ["-o", "--include", "--exclude", "--view", "--file", "--width", "--theme"];
const positional = rest.filter((arg, i) => !arg.startsWith("-") && !VALUED.includes(rest[i - 1]));

function fail(message) {
  console.error(message);
  process.exit(2);
}

function write(out, content) {
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(out, content);
  console.log(`wrote ${out}`);
}

if (command === "extract") {
  const [language, folder] = positional;
  if (!language || !folder) fail(usage);
  let found;
  try {
    found = extract(language, folder, { include: options("--include"), exclude: options("--exclude") });
  } catch (e) {
    fail(e.message);
  }
  for (const s of found.skipped || []) console.error(`warning: skipped ${s.path}: ${s.reason}`);
  const text = `${JSON.stringify(found, null, 1)}\n`;
  if (option("-o")) write(option("-o"), text);
  else process.stdout.write(text);
  process.exit(0);
}

const file = positional[0];
if (!file || !["check", "build", "svg"].includes(command)) fail(usage);

let input, problems;
try {
  input = load(file);
  problems = check(input);
} catch (e) {
  fail(e.message);
}
for (const p of problems) console.error((command === "check" ? "problem: " : "warning: ") + p);

if (command === "check") {
  console.log(problems.length ? `${problems.length} problem(s)` : "no problems");
  process.exit(problems.length ? 1 : 0);
}
if (problems.length && flag("--strict")) process.exit(1);

const base = path.join("dist", path.basename(file).replace(/\.(json|js)$/, ""));

if (command === "build") {
  write(option("-o") || `${base}.html`, build(input));
  process.exit(0);
}

const view = option("--view") || "crossings";
if (!["crossings", "uses"].includes(view)) fail("--view must be crossings or uses");
const theme = option("--theme") || "light";
if (!["light", "dark"].includes(theme)) fail("--theme must be light or dark");
const width = Number(option("--width") || 1100);
if (!(width >= 320)) fail("--width must be a number of 320 or more");
const chosen = option("--file");
const m = model(input);
if (chosen && !m.files.some(f => f.id === chosen) && !m.records.some(r => r.id === chosen)) fail(`no file or record has the id "${chosen}"`);
write(option("-o") || `${base}.svg`, svg(input, { view, file: chosen, width, theme }));
