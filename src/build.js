const { resolve } = require("./model");
const { drawing } = require("./draw");
const { runtime } = require("./runtime");
const { FONTS_URL, COLORS, tokensCss, mapCss, resolveTokens } = require("./theme");

const { esc, layout, mapSvg } = drawing();

const PAGE_WIDTH = 1100;

const pageCss = `* { box-sizing: border-box; min-width: 0; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 var(--sans); overflow-x: clip; }
.ld-band { padding: clamp(24px, 3.5vw, 48px) max(5vw, 16px); }
.ld-wrap { max-width: 1240px; margin: 0 auto; }
h1 { font-weight: 800; font-size: clamp(32px, 4.4vw, 50px); line-height: 1.05; letter-spacing: -0.02em; margin: 0 0 14px; max-width: 24ch; }
h2 { font-weight: 800; font-size: clamp(24px, 2.6vw, 30px); line-height: 1.1; margin: 0 0 8px; }
.ld-lede { max-width: 70ch; margin: 0; }
.ld-figures { display: grid; grid-template-columns: repeat(auto-fit, minmax(9em, 1fr)); gap: 12px 24px; margin-top: 22px; border-top: 1px solid color-mix(in srgb, var(--accent) 50%, transparent); padding-top: 14px; }
.ld-figures b { display: block; font-size: 30px; font-weight: 800; line-height: 1.1; font-variant-numeric: tabular-nums; }
.ld-figures span { font-size: 14px; color: var(--muted); }
.ld-work { display: grid; grid-template-columns: minmax(0, 2.15fr) minmax(0, 1fr); gap: 24px; align-items: start; }
.ld-bar { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; margin-bottom: 12px; }
.ld-views { display: inline-flex; border: 1px solid var(--ink); border-radius: 8px; overflow: hidden; }
.ld-views button { font: 600 15px var(--sans); min-height: 44px; padding: 0 14px; border: 0; background: transparent; color: var(--ink); cursor: pointer; }
.ld-views button[aria-pressed="true"] { background: var(--ink); color: var(--bg); }
select { font: 15px var(--sans); min-height: 44px; padding: 0 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); color: var(--ink); }
.ld-check { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-size: 15px; cursor: pointer; }
.ld-check input { width: 18px; height: 18px; accent-color: var(--accent); }
#ld-map { border: 1px solid color-mix(in srgb, var(--accent) 55%, transparent); border-radius: 10px; overflow: hidden; }
#ld-map svg { display: block; width: 100%; height: auto; }
.ld-views button:focus-visible, select:focus-visible, .ld-check input:focus-visible { outline: 2px solid var(--crossing); outline-offset: 2px; }
#ld-panel { position: sticky; top: 16px; border-left: 3px solid var(--accent); padding: 2px 0 2px 16px; }
#ld-panel h3 { font: 800 22px/1.15 var(--mono); margin: 0 0 4px; overflow-wrap: anywhere; }
#ld-panel p { margin: 0 0 12px; color: var(--muted); font-size: 15px; }
#ld-panel h4 { font-size: 14px; font-weight: 600; margin: 14px 0 4px; overflow-wrap: anywhere; }
.ld-tags { display: flex; flex-wrap: wrap; gap: 5px; }
code, .ld-tag { font: 13px/1.4 var(--mono); overflow-wrap: anywhere; }
.ld-tag { padding: 1px 6px; border-radius: 4px; background: color-mix(in srgb, var(--ink) 8%, transparent); }
.ld-tag.crossing { background: color-mix(in srgb, var(--crossing) 16%, transparent); }
.ld-key { display: grid; gap: 6px; margin-top: 18px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 14px; }
.ld-key svg { vertical-align: middle; margin-right: 8px; }
.ld-none, #ld-panel .ld-none { color: var(--muted); font-size: 14px; }
.ld-scroll { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 15px; }
th { text-align: left; font-weight: 600; font-size: 14px; border-bottom: 2px solid var(--ink); padding: 8px 10px; }
td { border-bottom: 1px solid var(--line); padding: 9px 10px; vertical-align: top; }
.ld-not-allowed { color: var(--crossing); font-weight: 600; }
.ld-section { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2.6fr); gap: 24px; align-items: start; }
.ld-section > div:first-child p { margin: 0; max-width: 44ch; }
.ld-alt { background: var(--band); }
@media (max-width: 900px) { .ld-work, .ld-section { grid-template-columns: minmax(0, 1fr); } #ld-panel { position: static; } }
@media (max-width: 600px) { table { font-size: 13px; } th, td { padding: 6px 4px; } }
`;

const tagList = list => (list.length ? `<div class="ld-tags">${list.map(x => `<span class="ld-tag">${esc(x)}</span>`).join("")}</div>` : `<span class="ld-none">–</span>`);
const verb = e => (e.kind === "starts" ? "starts" : e.kind === "import-in-function" ? "imports inside a function" : "imports");

function figuresHtml(model) {
  const imports = model.edges.filter(e => e.kind !== "starts");
  const hidden = new Set(model.layers.filter(l => l.hideEdges).map(l => l.index));
  const layerOf = new Map(model.files.map(f => [f.id, f.layer]));
  const toHidden = imports.filter(e => hidden.has(layerOf.get(e.to))).length;
  const up = model.edges.filter(e => e.up);
  const allowed = up.filter(e => e.allowed).length;
  const starts = model.edges.filter(e => e.kind === "starts").length;
  const lines = model.files.reduce((sum, f) => sum + (f.lines || 0), 0);
  const figures = [
    [model.files.length, `${model.unit}s`],
    [lines.toLocaleString("en-US"), "lines"],
    [imports.length, toHidden ? `imports, ${toHidden} of them into ${model.layers.filter(l => l.hideEdges).map(l => l.name).join(" and ")}` : "imports"],
    [up.length, allowed ? `edges that point up a layer, ${allowed} of them allowed` : "edges that point up a layer"],
    ...(starts ? [[starts, "process starts"]] : []),
    [model.cycles.length, "cycles"],
  ];
  return `<div class="ld-figures">${figures.map(([n, text]) => `<div><b>${esc(n)}</b><span>${esc(text)}</span></div>`).join("")}</div>`;
}

function crossingsSection(model) {
  const layerName = id => model.layers[model.files.find(f => f.id === id).layer].name;
  const up = model.edges.filter(e => e.up);
  const rows = up
    .map(e => `<tr><td><code>${esc(e.from)}</code></td><td>${esc(verb(e))}</td><td><code>${esc(e.to)}</code></td><td>${esc(layerName(e.from))} to ${esc(layerName(e.to))}</td><td>${e.at ? `<code>${esc(e.at)}</code>` : "–"}</td><td>${e.allowed ? esc(e.allowed) : `<span class="ld-not-allowed">Not allowed</span>`}</td></tr>`)
    .join("");
  const table = up.length ? `<div class="ld-scroll"><table><thead><tr><th>From</th><th>Edge</th><th>To</th><th>Layers</th><th>Where</th><th>Allowed</th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p>No edge points up a layer.</p>`;
  const cycles = model.cycles.length ? `<h3>Cycles</h3><ul>${model.cycles.map(c => `<li>${c.map(id => `<code>${esc(id)}</code>`).join(", ")}</li>`).join("")}</ul>` : `<p>No ${model.unit}s import each other in a cycle.</p>`;
  return `<section class="ld-band ld-alt"><div class="ld-wrap ld-section"><div><h2>Edges that point up a layer</h2><p>An edge must point down a layer, or stay inside one layer. The diagram file can allow an edge that points up, with a reason.</p></div><div>${table}${cycles}</div></div></section>`;
}

function importTableSection(model, layerId) {
  const layer = model.layers.find(l => l.id === layerId);
  if (!layer) return "";
  const below = model.layers.filter(l => l.index > layer.index);
  const rows = model.files
    .filter(f => f.layer === layer.index)
    .map(f => {
      const out = model.edges.filter(e => e.from === f.id && e.kind !== "starts");
      const cells = below.map(l => `<td>${tagList(out.filter(e => model.files.find(x => x.id === e.to).layer === l.index).map(e => e.to + (e.kind === "import-in-function" ? " °" : "")))}</td>`).join("");
      return `<tr><td><code>${esc(f.id)}</code></td>${cells}</tr>`;
    })
    .join("");
  return `<section class="ld-band"><div class="ld-wrap ld-section"><div><h2>Each ${model.unit} in ${esc(layer.name)}, and what it imports</h2><p>Direct imports only. The map above follows them further down. ° marks an import inside a function.</p></div><div class="ld-scroll"><table><thead><tr><th>${esc(layer.name)}</th>${below.map(l => `<th>${esc(l.name)}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div></div></section>`;
}

function recordsSection(model) {
  if (!model.records.length) return "";
  const rows = model.records.map(r => `<tr><td><b>${esc(r.name)}</b>${r.about ? `<br><span class="ld-none">${esc(r.about)}</span>` : ""}</td><td>${esc(r.where) || "–"}</td><td>${tagList(r.writers)}</td><td>${tagList(r.readers)}</td></tr>`).join("");
  return `<section class="ld-band ld-alt"><div class="ld-wrap ld-section"><div><h2>Records, and the ${model.unit}s that write and read them</h2></div><div class="ld-scroll"><table><thead><tr><th>Record</th><th>Where</th><th>Written by</th><th>Read by</th></tr></thead><tbody>${rows}</tbody></table></div></div></section>`;
}

function pickHtml(model) {
  const groups = model.layers
    .map(l => [l.name, model.files.filter(f => f.layer === l.index).map(f => [f.id, f.id])])
    .concat(model.records.length ? [["Records", model.records.map(r => [r.id, r.name])]] : [])
    .filter(([, items]) => items.length);
  return `<label for="ld-pick" class="ld-none">${model.unit[0].toUpperCase()}${model.unit.slice(1)}</label><select id="ld-pick">${groups.map(([name, items]) => `<optgroup label="${esc(name)}">${items.map(([id, label]) => `<option value="${esc(id)}">${esc(label)}</option>`).join("")}</optgroup>`).join("")}</select>`;
}

function build(input) {
  const { model } = resolve(input);
  const hidden = model.layers.filter(l => l.hideEdges);
  const showBox = hidden.length ? `<label class="ld-check"><input type="checkbox" id="ld-show-hidden"> Edges into ${esc(hidden.map(l => l.name).join(" and "))}</label>` : "";
  const firstMap = mapSvg(model, layout(model, PAGE_WIDTH), { view: "uses", selected: model.selected, showHidden: false });
  const data = JSON.stringify(model).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(model.title)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS_URL}">
<style>
${tokensCss}${pageCss}${mapCss}</style>
</head>
<body>
<header class="ld-band"><div class="ld-wrap">
<h1>${esc(model.title)}</h1>
${model.intro ? `<p class="ld-lede">${model.intro}</p>\n` : ""}${figuresHtml(model)}
</div></header>
<main class="ld-band" style="padding-top:0"><div class="ld-wrap ld-work">
<div>
<div class="ld-bar">
<div class="ld-views" role="group" aria-label="View"><button type="button" data-view="uses" aria-pressed="true">What a ${model.unit} uses</button><button type="button" data-view="crossings" aria-pressed="false">Crossings</button></div>
${pickHtml(model)}
${showBox}
</div>
<div id="ld-map">${firstMap}</div>
</div>
<aside id="ld-panel" aria-live="polite"></aside>
</div></main>
${crossingsSection(model)}
${input.importTable ? importTableSection(model, input.importTable) : ""}
${recordsSection(model)}
${model.notes ? `<section class="ld-band"><div class="ld-wrap">${model.notes}</div></section>` : ""}
<script type="application/json" id="ld-data">${data}</script>
<script>
${runtime}</script>
</body>
</html>
`;
}

function svg(input, { view = "crossings", file, width = PAGE_WIDTH, theme = "light" } = {}) {
  const { model } = resolve(input);
  const selected = file || model.selected;
  const style = resolveTokens(mapCss, theme) + `.ld-map { background: ${COLORS[theme].bg}; }`;
  return `${mapSvg(model, layout(model, width), { view, selected, showHidden: false }, { style })}\n`;
}

module.exports = { build, svg };
