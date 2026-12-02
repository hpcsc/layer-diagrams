const path = require("path");
const { spawnSync } = require("child_process");

const EXTRACTORS = { python: path.join(__dirname, "..", "extract", "python.py") };

function extract(language, folder, { include = [], exclude = [] } = {}) {
  if (!EXTRACTORS[language]) throw new Error(`there is no extractor for "${language}". The extractors are: ${Object.keys(EXTRACTORS).join(", ")}`);
  const python = process.env.PYTHON || "python3";
  const args = ["-I", EXTRACTORS[language], ...include.flatMap(p => ["--include", p]), ...exclude.flatMap(p => ["--exclude", p]), folder];
  const result = spawnSync(python, args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (result.error) throw new Error(`cannot run ${python}: ${result.error.message}. Set PYTHON to the path of Python 3.`);
  if (result.status !== 0) throw new Error(result.stderr.trim() || `${python} stopped with code ${result.status}`);
  return JSON.parse(result.stdout);
}

module.exports = { extract, EXTRACTORS };
