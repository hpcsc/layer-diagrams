const path = require("path");
const { spawnSync } = require("child_process");
const { extractGo } = require("../extract/go");

function extractPython(folder, { include = [], exclude = [] } = {}) {
  const python = process.env.PYTHON || "python3";
  const args = ["-I", path.join(__dirname, "..", "extract", "python.py"), ...include.flatMap(p => ["--include", p]), ...exclude.flatMap(p => ["--exclude", p]), folder];
  const result = spawnSync(python, args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (result.error) throw new Error(`cannot run ${python}: ${result.error.message}. Set PYTHON to the path of Python 3.`);
  if (result.status !== 0) throw new Error(result.stderr.trim() || `${python} stopped with code ${result.status}`);
  return JSON.parse(result.stdout);
}

const EXTRACTORS = { python: extractPython, go: extractGo };

function extract(language, folder, options = {}) {
  if (!EXTRACTORS[language]) throw new Error(`there is no extractor for "${language}". The extractors are: ${Object.keys(EXTRACTORS).join(", ")}`);
  return EXTRACTORS[language](folder, options);
}

module.exports = { extract, EXTRACTORS };
