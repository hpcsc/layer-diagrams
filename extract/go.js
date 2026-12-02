const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { matches } = require("../src/model");

const FIELDS = "ImportPath,Dir,GoFiles,CgoFiles,Imports,Error";

const packagesOf = output =>
  output
    .split(/^\}$/m)
    .map(chunk => chunk.trim())
    .filter(Boolean)
    .map(chunk => JSON.parse(`${chunk}\n}`));

const linesOf = text => (text ? text.split(/\r\n|\r|\n/).length - (/(\r\n|\r|\n)$/.test(text) ? 1 : 0) : 0);

function firstUse(sources, importPath) {
  for (const [name, text] of sources) {
    const at = text.indexOf(`"${importPath}"`);
    if (at >= 0) return { name, line: text.slice(0, at).split("\n").length };
  }
  return null;
}

function extractGo(folder, { include = [], exclude = [] } = {}) {
  if (!fs.existsSync(folder)) throw new Error(`the folder ${folder} does not exist`);
  const root = fs.realpathSync(folder);
  const go = process.env.GO || "go";
  const result = spawnSync(go, ["list", "-e", `-json=${FIELDS}`, "./..."], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (result.error) throw new Error(`cannot run ${go}: ${result.error.message}. Set GO to the path of the go command.`);
  if (result.status !== 0) throw new Error(result.stderr.trim() || `${go} list stopped with code ${result.status}`);

  const listed = packagesOf(result.stdout);
  const packages = listed.filter(p => p.Dir);
  const errors = listed.filter(p => !p.Dir).map(p => (p.Error ? p.Error.Err : `go list gives no folder for ${p.ImportPath}`));
  if (!packages.length && errors.length) throw new Error(`go list found no package in ${folder}: ${errors.join("; ")}`);
  const relative = dir => path.relative(root, fs.realpathSync(dir)).split(path.sep).join("/");
  const folders = new Set(packages.map(p => relative(p.Dir)));
  const rootName = folders.has(path.basename(root)) ? "." : path.basename(root);
  const chosen = packages
    .map(p => ({ p, folder: relative(p.Dir), id: relative(p.Dir) || rootName }))
    .filter(({ id }) => (!include.length || include.some(m => matches(m, id))) && !exclude.some(m => matches(m, id)))
    .sort((a, b) => a.id.localeCompare(b.id));
  const byImportPath = new Map(chosen.map(c => [c.p.ImportPath, c]));

  const files = [], imports = [], skipped = errors.map(reason => ({ path: ".", reason }));
  for (const { p, folder: dir, id } of chosen) {
    const sources = [...(p.GoFiles || []), ...(p.CgoFiles || [])].map(name => [name, fs.readFileSync(path.join(p.Dir, name), "utf8")]);
    files.push({ id, path: dir || ".", lines: sources.reduce((sum, [, text]) => sum + linesOf(text), 0) });
    if (p.Error) skipped.push({ path: dir || ".", reason: p.Error.Err });
    for (const target of p.Imports || []) {
      const to = byImportPath.get(target);
      if (!to || to.id === id) continue;
      const at = firstUse(sources, target);
      imports.push({ from: id, to: to.id, kind: "import", ...(at ? { path: path.posix.join(dir, at.name), line: at.line } : {}) });
    }
  }
  return { language: "go", files, imports, skipped };
}

module.exports = { extractGo };
