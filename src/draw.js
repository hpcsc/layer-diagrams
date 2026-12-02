function drawing() {
  const SIZE = { pad: 14, gap: 8, chipH: 40, labelW: 168, charW: 7.2, aboutCharW: 6.1, nameH: 20, aboutH: 15, minChip: 72, narrow: 640 };

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const round = v => Math.round(v * 10) / 10;

  function wrap(text, width) {
    const lines = [];
    let line = "";
    for (const word of String(text || "").split(/\s+/).filter(Boolean)) {
      if (line && `${line} ${word}`.length > width) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(line);
    return lines;
  }

  function rowsOf(model) {
    const rows = model.layers.map((l, i) => ({
      name: l.name,
      about: l.about,
      highlight: l.highlight,
      items: model.files.filter(f => f.layer === i).map(f => ({ id: f.id, label: f.id, lines: f.lines, record: false })),
    }));
    if (model.records.length) rows.push({ name: "Records", about: `What the ${model.unit}s write and read`, highlight: false, items: model.records.map(r => ({ id: r.id, label: r.name, lines: 0, record: true })) });
    return rows;
  }

  function layout(model, width) {
    const narrow = width < SIZE.narrow;
    const left = narrow ? SIZE.pad : SIZE.labelW + SIZE.pad;
    const usable = Math.max(SIZE.minChip, width - left - SIZE.pad);
    const aboutChars = Math.floor((narrow ? width - 2 * SIZE.pad : SIZE.labelW - SIZE.pad - 6) / SIZE.aboutCharW);
    const longestFile = Math.max(1, ...model.files.map(f => f.lines || 0));
    const boxes = {};
    let y = 0;
    const rows = rowsOf(model).map((row, r) => {
      const about = wrap(row.about, aboutChars);
      const labelH = SIZE.nameH + about.length * SIZE.aboutH;
      const top = y + SIZE.pad + (narrow ? labelH + 6 : 0);
      let x = left, line = 0;
      for (const item of row.items) {
        const w = Math.min(usable, Math.max(SIZE.minChip, Math.ceil(item.label.length * SIZE.charW + 18)));
        if (x > left && x + w > left + usable) {
          x = left;
          line += 1;
        }
        boxes[item.id] = { x, y: top + line * (SIZE.chipH + SIZE.gap), w, h: SIZE.chipH, label: item.label, size: item.record ? 0 : (item.lines || 0) / longestFile, record: item.record };
        x += w + SIZE.gap;
      }
      const chipsH = row.items.length ? (line + 1) * (SIZE.chipH + SIZE.gap) - SIZE.gap : 0;
      const h = narrow ? 2 * SIZE.pad + labelH + 6 + chipsH : 2 * SIZE.pad + Math.max(labelH, chipsH);
      const out = { name: row.name, about, highlight: row.highlight, band: r % 2 === 0, y, h };
      y += h;
      return out;
    });
    return { width, height: y, narrow, rows, boxes };
  }

  function outEdges(model) {
    const out = new Map();
    const add = (from, item) => {
      if (!out.has(from)) out.set(from, []);
      out.get(from).push(item);
    };
    for (const e of model.edges) add(e.from, { to: e.to, kind: e.kind });
    for (const r of model.records) for (const w of r.writers) add(w, { to: r.id, kind: "writes" });
    return out;
  }

  function reach(model, id) {
    const record = model.records.find(r => r.id === id);
    if (record) return new Set([...record.writers, ...record.readers]);
    const out = outEdges(model);
    const seen = new Set(model.edges.filter(e => e.from === id && e.kind === "starts").map(e => e.to));
    const todo = [id];
    while (todo.length) {
      for (const { to, kind } of out.get(todo.pop()) || []) {
        if (kind === "starts" || to === id || seen.has(to)) continue;
        seen.add(to);
        todo.push(to);
      }
    }
    return seen;
  }

  const hiddenLayers = model => new Set(model.layers.filter(l => l.hideEdges).map(l => l.index));
  const isCrossing = e => e.up || e.cycle;
  const isInLayer = (e, hidden, layerOf) => e.inLayer && e.kind !== "starts" && !hidden.has(layerOf.get(e.to));

  function linesOf(model, state) {
    const hidden = hiddenLayers(model);
    const layerOf = new Map(model.files.map(f => [f.id, f.layer]));
    const lines = [];
    if (state.view === "crossings") {
      for (const e of model.edges) {
        if (isCrossing(e)) lines.push({ from: e.from, to: e.to, colour: "crossing", dashed: e.kind !== "import" || Boolean(e.allowed), width: 2.2, opacity: 0.95 });
        else if (isInLayer(e, hidden, layerOf)) lines.push({ from: e.from, to: e.to, colour: "normal", dashed: true, width: 1.4, opacity: 0.8 });
      }
      return lines.sort((a, b) => a.width - b.width);
    }
    const record = model.records.find(r => r.id === state.selected);
    if (record) {
      for (const w of record.writers) lines.push({ from: w, to: record.id, colour: "normal", dashed: false, width: 2, opacity: 0.9 });
      for (const r of record.readers) if (!record.writers.includes(r)) lines.push({ from: r, to: record.id, colour: "normal", dashed: true, width: 1.2, opacity: 0.6 });
      return lines;
    }
    const inside = new Set([state.selected, ...reach(model, state.selected)]);
    for (const [from, list] of outEdges(model)) {
      if (!inside.has(from)) continue;
      for (const { to, kind } of list) {
        if (!inside.has(to) || (kind === "starts" && from !== state.selected)) continue;
        const direct = from === state.selected;
        if (!direct && to !== state.selected && !state.showHidden && hidden.has(layerOf.get(to))) continue;
        lines.push({ from, to, colour: kind === "starts" ? "crossing" : "normal", dashed: kind !== "import", width: direct ? 2.2 : 1, opacity: direct ? 0.95 : 0.45 });
      }
    }
    return lines.sort((a, b) => a.width - b.width);
  }

  function chipClasses(model, state) {
    const classes = new Map();
    if (state.view === "crossings") {
      const hidden = hiddenLayers(model);
      const layerOf = new Map(model.files.map(f => [f.id, f.layer]));
      for (const e of model.edges) if (isCrossing(e)) [e.from, e.to].forEach(id => classes.set(id, "crossing"));
      for (const e of model.edges) if (isInLayer(e, hidden, layerOf)) [e.from, e.to].forEach(id => classes.has(id) || classes.set(id, "inlayer"));
      return classes;
    }
    for (const id of reach(model, state.selected)) classes.set(id, "reached");
    classes.set(state.selected, "selected");
    return classes;
  }

  function curve(a, b) {
    const ax = a.x + a.w / 2, bx = b.x + b.w / 2;
    if (b.y >= a.y + a.h - 2) {
      const y1 = a.y + a.h, y2 = b.y, d = Math.max(18, (y2 - y1) / 2);
      return `M${round(ax)},${round(y1)} C${round(ax)},${round(y1 + d)} ${round(bx)},${round(y2 - d)} ${round(bx)},${round(y2)}`;
    }
    if (b.y + b.h <= a.y + 2) {
      const y1 = a.y, y2 = b.y + b.h, d = Math.max(18, (y1 - y2) / 2);
      return `M${round(ax)},${round(y1)} C${round(ax)},${round(y1 - d)} ${round(bx)},${round(y2 + d)} ${round(bx)},${round(y2)}`;
    }
    const lift = Math.min(30, Math.min(a.y, b.y) - 2);
    return `M${round(ax)},${round(a.y)} C${round(ax)},${round(a.y - lift)} ${round(bx)},${round(b.y - lift)} ${round(bx)},${round(b.y)}`;
  }

  function mapSvg(model, lay, state, { style = "" } = {}) {
    const P = SIZE.pad;
    const lines = linesOf(model, state);
    const classes = chipClasses(model, state);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" class="ld-map" viewBox="0 0 ${lay.width} ${round(lay.height)}" width="${lay.width}" height="${round(lay.height)}" role="group" aria-label="${esc(model.title)}">`;
    if (style) s += `<style>${style}</style>`;
    s += `<defs>${["normal", "crossing"].map(c => `<marker id="ld-head-${c}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path class="ld-head ${c}" d="M0,0L8,4L0,8z"/></marker>`).join("")}</defs>`;
    lay.rows.forEach((row, i) => {
      s += `<rect class="ld-row${row.highlight ? " highlight" : row.band ? " band" : ""}" x="0" y="${round(row.y)}" width="${lay.width}" height="${round(row.h)}"/>`;
      if (i) s += `<line class="ld-rule" x1="0" x2="${lay.width}" y1="${round(row.y)}" y2="${round(row.y)}"/>`;
      s += `<text class="ld-name" x="${P}" y="${round(row.y + P + 14)}">${esc(row.name)}</text>`;
      row.about.forEach((line, j) => {
        s += `<text class="ld-about" x="${P}" y="${round(row.y + P + 32 + j * SIZE.aboutH)}">${esc(line)}</text>`;
      });
    });
    s += `<g aria-hidden="true">`;
    for (const l of lines) s += `<path class="ld-edge ${l.colour}${l.dashed ? " dashed" : ""}" d="${curve(lay.boxes[l.from], lay.boxes[l.to])}" stroke-width="${l.width}" opacity="${l.opacity}" marker-end="url(#ld-head-${l.colour})"/>`;
    s += `</g>`;
    for (const [id, b] of Object.entries(lay.boxes)) {
      const c = classes.get(id) || "dim";
      const fits = Math.floor((b.w - 18) / SIZE.charW);
      const text = b.label.length > fits ? `${b.label.slice(0, fits - 1)}…` : b.label;
      const size = b.record ? "" : `<rect class="size" x="${round(b.x + 9)}" y="${round(b.y + 27)}" width="${Math.max(6, Math.round(b.size * (b.w - 18)))}" height="3" rx="1.5"/>`;
      s += `<g class="ld-chip ${c}${b.record ? " record" : ""}" data-id="${esc(id)}" tabindex="0" role="button" aria-pressed="${c === "selected"}" aria-label="${esc(b.label)}">`;
      s += `<title>${esc(b.label)}</title><rect class="box" x="${round(b.x + 0.5)}" y="${round(b.y + 0.5)}" width="${b.w - 1}" height="${b.h - 1}" rx="${b.record ? 12 : 6}"/>`;
      s += `<text x="${round(b.x + 9)}" y="${round(b.y + 19)}">${esc(text)}</text>${size}</g>`;
    }
    return `${s}</svg>`;
  }

  return { SIZE, esc, wrap, layout, reach, linesOf, chipClasses, mapSvg };
}

module.exports = { drawing };
