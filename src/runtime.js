const { drawing } = require("./draw");

function start(drawing) {
  const { layout, mapSvg, reach, esc } = drawing();
  const model = JSON.parse(document.getElementById("ld-data").textContent);
  const holder = document.getElementById("ld-map");
  const panel = document.getElementById("ld-panel");
  const pick = document.getElementById("ld-pick");
  const showBox = document.getElementById("ld-show-hidden");
  const viewButtons = document.querySelectorAll("[data-view]");
  const fileById = new Map(model.files.map(f => [f.id, f]));
  const recordById = new Map(model.records.map(r => [r.id, r]));
  const hiddenNames = model.layers.filter(l => l.hideEdges).map(l => l.name);
  const state = { view: "uses", selected: model.selected, showHidden: false };

  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get("view") === "crossings") state.view = "crossings";
  if (fileById.has(hash.get("file")) || recordById.has(hash.get("file"))) state.selected = hash.get("file");

  const layerName = id => model.layers[fileById.get(id).layer].name;
  const verb = e => (e.kind === "starts" ? "starts" : "imports");
  const tags = (list, kind = "") => (list.length ? `<div class="ld-tags">${list.map(x => `<span class="ld-tag ${kind}">${esc(x)}</span>`).join("")}</div>` : `<p class="ld-none">None</p>`);
  const sample = (kind, dashed) => `<svg width="34" height="8" aria-hidden="true"><path d="M1,4H33" class="ld-edge ${kind}${dashed ? " dashed" : ""}" stroke-width="2"/></svg>`;

  const key = () =>
    `<div class="ld-key"><div>${sample("normal", false)}import</div>` +
    `<div>${sample("normal", true)}import inside a function (°), a write, or an import inside one layer</div>` +
    `<div>${sample("crossing", true)}starts a ${model.unit} as a process</div>` +
    `<div>${sample("crossing", false)}points up a layer, or is part of a cycle</div>` +
    `<p class="ld-none">The bar under a name shows its length in lines.${hiddenNames.length ? ` Edges into ${esc(hiddenNames.join(" and "))} stay hidden until you tick the box above the map.` : ""}</p></div>`;

  function crossingsHtml() {
    const up = model.edges.filter(e => e.up);
    const allowed = up.filter(e => e.allowed).length;
    const summary = up.length ? `${up.length} ${up.length === 1 ? "edge points" : "edges point"} up a layer${allowed ? `, and ${allowed} of them ${allowed === 1 ? "is" : "are"} allowed` : ""}.` : "No edge points up a layer.";
    const cycles = model.cycles.length ? `${model.cycles.length} ${model.cycles.length === 1 ? "cycle" : "cycles"}.` : "No cycle.";
    return (
      `<h3>Crossings</h3><p>${summary} ${cycles} A dashed brown edge stays inside one layer, which is allowed.</p>` +
      up.map(e => `<h4>${esc(e.from)} ${verb(e)} ${esc(e.to)}</h4><p class="ld-none">${esc(layerName(e.from))} to ${esc(layerName(e.to))}${e.at ? `, at <code>${esc(e.at)}</code>` : ""}.<br>${e.allowed ? `Allowed: ${esc(e.allowed)}` : "Not allowed."}</p>`).join("") +
      model.cycles.map(c => `<h4>Cycle</h4>${tags(c, "crossing")}`).join("") +
      key()
    );
  }

  function recordHtml(r) {
    return `<h3>${esc(r.name)}</h3><p>${esc(r.about)}${r.where ? ` It is in the ${esc(r.where)}.` : ""}</p><h4>Written by</h4>${tags(r.writers)}<h4>Read by</h4>${tags(r.readers)}${key()}`;
  }

  function fileHtml(f) {
    const out = model.edges.filter(e => e.from === f.id);
    const imports = out.filter(e => e.kind !== "starts").map(e => e.to + (e.kind === "import-in-function" ? " °" : ""));
    const starts = out.filter(e => e.kind === "starts").map(e => e.to);
    const direct = new Set(out.map(e => e.to));
    const reached = [...reach(model, f.id)];
    const through = reached.filter(id => fileById.has(id) && !direct.has(id));
    const records = reached.filter(id => recordById.has(id)).map(id => recordById.get(id).name);
    const usedBy = [...new Set(model.edges.filter(e => e.to === f.id).map(e => e.from))];
    return (
      `<h3>${esc(f.id)}</h3><p>${f.about ? `${esc(f.about)} ` : ""}${f.lines} lines. ${esc(model.layers[f.layer].name)} layer.${f.path && f.path !== f.id ? ` <code>${esc(f.path)}</code>` : ""}</p>` +
      `<h4>Imports</h4>${tags(imports)}` +
      (starts.length ? `<h4>Starts as a process</h4>${tags(starts, "crossing")}` : "") +
      `<h4>Reaches through them</h4>${tags(through)}` +
      (model.records.length ? `<h4>Records that these ${model.unit}s write</h4>${tags(records)}` : "") +
      `<h4>Used by</h4>${tags(usedBy)}${key()}`
    );
  }

  let width = 0;
  function render(focus) {
    width = holder.clientWidth;
    holder.innerHTML = mapSvg(model, layout(model, width), state);
    panel.innerHTML = state.view === "crossings" ? crossingsHtml() : recordById.has(state.selected) ? recordHtml(recordById.get(state.selected)) : fileHtml(fileById.get(state.selected));
    viewButtons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === state.view)));
    pick.value = state.selected;
    pick.disabled = state.view !== "uses";
    if (showBox) showBox.disabled = state.view !== "uses";
    if (focus) {
      const chip = [...holder.querySelectorAll(".ld-chip")].find(el => el.dataset.id === focus);
      if (chip) chip.focus();
    }
    try {
      history.replaceState(null, "", state.view === "crossings" ? "#view=crossings" : `#file=${encodeURIComponent(state.selected)}`);
    } catch {}
  }

  const select = (id, focus) => {
    state.selected = id;
    state.view = "uses";
    render(focus ? id : null);
  };
  holder.addEventListener("click", e => {
    const chip = e.target.closest(".ld-chip");
    if (chip) select(chip.dataset.id, false);
  });
  holder.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const chip = e.target.closest(".ld-chip");
    if (!chip) return;
    e.preventDefault();
    select(chip.dataset.id, true);
  });
  pick.addEventListener("change", () => select(pick.value, false));
  if (showBox) {
    showBox.addEventListener("change", () => {
      state.showHidden = showBox.checked;
      render();
    });
  }
  viewButtons.forEach(b =>
    b.addEventListener("click", () => {
      state.view = b.dataset.view;
      render();
    }),
  );
  new ResizeObserver(() => {
    if (holder.clientWidth !== width) render();
  }).observe(holder);
  render();
}

const runtime = `(${start.toString()})(${drawing.toString()});\n`;

module.exports = { runtime };
