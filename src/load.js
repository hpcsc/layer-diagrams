const fs = require("fs");
const path = require("path");

function readJson(file, who) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    throw new Error(`${who} names the file ${file}, which does not exist`);
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${file} is not JSON: ${e.message}`);
  }
}

function withImports(input, dir) {
  if (typeof input.imports !== "string") return input;
  return { ...input, imports: readJson(path.resolve(dir, input.imports), "imports") };
}

function load(file) {
  const full = path.resolve(file);
  const input = full.endsWith(".json") ? readJson(full, "the command") : require(full);
  return withImports(input, path.dirname(full));
}

module.exports = { load, withImports };
