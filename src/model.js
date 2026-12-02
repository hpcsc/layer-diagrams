const KINDS = ["import", "import-in-function", "starts"];

const patternOf = text => new RegExp(`^${text.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`);
const matches = (text, id) => patternOf(text).test(id);

function layersOf(input, say) {
  const seen = new Set();
  return (input.layers || []).map((l, index) => {
    if (seen.has(l.id)) say(`the layer id "${l.id}" is used twice`);
    seen.add(l.id);
    return { id: l.id, name: l.name || l.id, about: l.about || "", hideEdges: Boolean(l.hideEdges), highlight: Boolean(l.highlight), match: l.match || [], index };
  });
}

const unitOf = input => (input.imports && input.imports.language === "go" ? "package" : "file");

function filesOf(input, layers, say) {
  const extracted = input.imports;
  const unit = unitOf(input);
  const files = new Map();
  for (const f of extracted ? extracted.files || [] : []) files.set(f.id, { id: f.id, path: f.path || "", lines: f.lines || 0, about: "" });
  const given = input.files || {};
  for (const [id, f] of Object.entries(given)) {
    if (!files.has(id)) {
      if (extracted) {
        say(`files names "${id}", which is not a ${unit} in the imports`);
        continue;
      }
      files.set(id, { id, path: f.path || "", lines: f.lines || 0, about: "" });
    }
    if (f.about) files.get(id).about = f.about;
  }
  const layerIndex = new Map(layers.map(l => [l.id, l.index]));
  for (const f of files.values()) {
    const chosen = given[f.id] && given[f.id].layer;
    if (chosen) {
      if (layerIndex.has(chosen)) f.layer = layerIndex.get(chosen);
      else say(`the ${unit} "${f.id}" names the layer "${chosen}", which does not exist`);
      continue;
    }
    const hits = layers.filter(l => l.match.some(m => matches(m, f.id)));
    if (!hits.length) say(`the ${unit} "${f.id}" matches no layer`);
    else if (hits.length > 1) say(`the ${unit} "${f.id}" matches more than one layer: ${hits.map(h => h.id).join(", ")}`);
    else f.layer = hits[0].index;
  }
  for (const l of layers) for (const m of l.match) if (![...files.keys()].some(id => matches(m, id))) say(`the layer "${l.id}": the pattern "${m}" matches no ${unit}`);
  return [...files.values()].filter(f => f.layer !== undefined).sort((a, b) => a.layer - b.layer);
}

function edgesOf(input, placed, say) {
  const unit = unitOf(input);
  const ids = [...placed.keys()];
  const expand = (text, where) => {
    const found = ids.filter(id => matches(text, id));
    if (!found.length) say(`${where} names "${text}", which matches no ${unit} in a layer`);
    return found;
  };
  const edges = new Map();
  const add = e => {
    if (e.from === e.to) return;
    const key = `${e.from}>${e.to}>${e.kind === "starts" ? "starts" : "import"}`;
    const old = edges.get(key);
    if (!old || (old.kind === "import-in-function" && e.kind === "import")) edges.set(key, e);
  };
  for (const i of input.imports ? input.imports.imports || [] : []) {
    if (!placed.has(i.from) || !placed.has(i.to)) continue;
    add({ from: i.from, to: i.to, kind: i.kind, at: i.line ? `${i.path || placed.get(i.from).path}:${i.line}` : "", about: "" });
  }
  for (const e of input.edges || []) {
    const where = `the edge ${e.from} -> ${e.to}`;
    if (!KINDS.includes(e.kind)) {
      say(`${where} has the kind "${e.kind}". The kinds are: ${KINDS.join(", ")}`);
      continue;
    }
    for (const from of expand(e.from, where)) for (const to of expand(e.to, where)) add({ from, to, kind: e.kind, at: e.at || "", about: e.about || "" });
  }
  return [...edges.values()];
}

function cyclesOf(files, edges) {
  const next = new Map(files.map(f => [f.id, []]));
  for (const e of edges) if (e.kind !== "starts") next.get(e.from).push(e.to);
  let counter = 0;
  const index = new Map(), low = new Map(), stack = [], onStack = new Set(), cycles = [];
  const visit = id => {
    index.set(id, counter);
    low.set(id, counter);
    counter += 1;
    stack.push(id);
    onStack.add(id);
    for (const to of next.get(id)) {
      if (!index.has(to)) {
        visit(to);
        low.set(id, Math.min(low.get(id), low.get(to)));
      } else if (onStack.has(to)) low.set(id, Math.min(low.get(id), index.get(to)));
    }
    if (low.get(id) !== index.get(id)) return;
    const group = [];
    let member;
    do {
      member = stack.pop();
      onStack.delete(member);
      group.push(member);
    } while (member !== id);
    if (group.length > 1) cycles.push(group.sort());
  };
  for (const f of files) if (!index.has(f.id)) visit(f.id);
  return cycles;
}

function recordsOf(input, placed, say) {
  const unit = unitOf(input);
  const seen = new Set();
  return (input.records || []).map(r => {
    if (placed.has(r.id)) say(`the record id "${r.id}" is also a ${unit} id`);
    if (seen.has(r.id)) say(`the record id "${r.id}" is used twice`);
    seen.add(r.id);
    const known = (list, role) => (list || []).filter(id => {
      if (placed.has(id)) return true;
      say(`the record "${r.id}" names the ${role} "${id}", which is not a ${unit} in a layer`);
      return false;
    });
    return { id: r.id, name: r.name || r.id, where: r.where || "", about: r.about || "", writers: known(r.writers, "writer"), readers: known(r.readers, "reader") };
  });
}

function resolve(input) {
  const problems = [];
  const say = message => problems.push(message);
  const layers = layersOf(input, say);
  const files = filesOf(input, layers, say);
  const placed = new Map(files.map(f => [f.id, f]));
  const edges = edgesOf(input, placed, say);
  const cycles = cyclesOf(files, edges);
  const inCycle = new Map();
  cycles.forEach((group, i) => group.forEach(id => inCycle.set(id, i)));
  const allow = (input.allow || []).filter(a => {
    if (a.from && a.to) return true;
    say(`an allow entry needs from and to: ${JSON.stringify(a)}`);
    return false;
  }).map(a => ({ ...a, used: false }));
  for (const e of edges) {
    const from = placed.get(e.from).layer, to = placed.get(e.to).layer;
    e.up = to < from;
    e.inLayer = to === from;
    e.cycle = e.kind !== "starts" && inCycle.has(e.from) && inCycle.get(e.from) === inCycle.get(e.to);
    const allowed = e.up && allow.find(a => matches(a.from, e.from) && matches(a.to, e.to) && (!a.kind || a.kind === e.kind));
    e.allowed = allowed ? allowed.reason || "allowed" : "";
    if (allowed) allowed.used = true;
  }
  for (const a of allow) if (!a.used) say(`allow ${a.from} -> ${a.to} matches no edge that points up a layer`);
  const records = recordsOf(input, placed, say);
  const ids = new Set(files.map(f => f.id));
  const selected = input.selected && (ids.has(input.selected) || records.some(r => r.id === input.selected)) ? input.selected : files.length ? files[0].id : "";
  if (input.selected && selected !== input.selected) say(`selected names "${input.selected}", which is not a ${unitOf(input)} in a layer or a record`);
  const model = { unit: unitOf(input), title: input.title || "Layers", intro: input.intro || "", notes: input.notes || "", selected, layers: layers.map(({ match, ...l }) => l), files, records, edges, cycles };
  return { model, problems };
}

const verb = kind => (kind === "starts" ? "starts" : "imports");

function ruleProblems(model) {
  const layerName = file => model.layers[model.files.find(f => f.id === file).layer].name;
  const problems = model.edges
    .filter(e => e.up && !e.allowed)
    .map(e => `"${e.from}" ${verb(e.kind)} "${e.to}" in a layer above it: ${layerName(e.from)} to ${layerName(e.to)}`);
  for (const group of model.cycles) problems.push(`these ${model.unit}s import each other in a cycle: ${group.join(", ")}`);
  return problems;
}

function model(input) {
  return resolve(input).model;
}

function check(input) {
  const { model, problems } = resolve(input);
  return problems.concat(ruleProblems(model));
}

module.exports = { KINDS, model, check, resolve, matches };
