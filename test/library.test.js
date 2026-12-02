const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { model, check, build, svg, load, extract } = require("../src");
const { drawing } = require("../src/draw");

const examples = path.join(__dirname, "..", "examples");
const cli = path.join(__dirname, "..", "cli.js");
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
const tempFolder = () => fs.mkdtempSync(path.join(os.tmpdir(), "layer-diagrams-"));
const schema = require("../docs/schema.json");

function writeTree(files) {
  const root = tempFolder();
  for (const [name, text] of Object.entries(files)) {
    const full = path.join(root, name);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, text);
  }
  return root;
}

const importsOf = found => found.imports.map(i => `${i.from} -> ${i.to} ${i.kind}`).sort();

function threeLayers(more = {}) {
  return {
    layers: [
      { id: "top", name: "Top", match: ["app"] },
      { id: "middle", name: "Middle", match: ["service*"] },
      { id: "bottom", name: "Bottom", match: ["store"] },
    ],
    files: { app: {}, service: {}, store: {} },
    edges: [
      { from: "app", to: "service", kind: "import" },
      { from: "service", to: "store", kind: "import" },
    ],
    ...more,
  };
}

function schemaErrors(value) {
  const resolve = ref => ref.slice(2).split("/").reduce((node, key) => node[key], schema);
  const typeOf = v => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);
  const fits = (type, v) => (type === "integer" ? Number.isInteger(v) : typeOf(v) === type);
  const validate = (s, v, at) => {
    if (s.$ref) return validate(resolve(s.$ref), v, at);
    const errors = [];
    if (s.anyOf) {
      const results = s.anyOf.map(option => validate(option, v, at));
      if (results.every(r => r.length)) errors.push(...results.sort((a, b) => a.length - b.length)[0]);
    }
    if (s.enum && !s.enum.includes(v)) errors.push(`${at} is ${JSON.stringify(v)}, not one of ${s.enum.join(", ")}`);
    if (s.type && !fits(s.type, v)) return [...errors, `${at} is ${typeOf(v)}, not ${s.type}`];
    if (s.minLength !== undefined && v.length < s.minLength) errors.push(`${at} is shorter than ${s.minLength}`);
    if (s.minimum !== undefined && v < s.minimum) errors.push(`${at} is below ${s.minimum}`);
    if (typeOf(v) === "object") {
      for (const key of s.required || []) if (!(key in v)) errors.push(`${at} has no ${key}`);
      for (const [key, item] of Object.entries(v)) {
        if (s.properties && key in s.properties) errors.push(...validate(s.properties[key], item, `${at}.${key}`));
        else if (s.additionalProperties === false) errors.push(`${at} has the unknown field ${key}`);
        else if (typeof s.additionalProperties === "object") errors.push(...validate(s.additionalProperties, item, `${at}.${key}`));
      }
    }
    if (typeOf(v) === "array") {
      if (s.minItems !== undefined && v.length < s.minItems) errors.push(`${at} has fewer than ${s.minItems} items`);
      if (s.items) v.forEach((item, i) => errors.push(...validate(s.items, item, `${at}[${i}]`)));
    }
    return errors;
  };
  return validate(schema, value, "$");
}

test("extract", async t => {
  await t.test("finds the imports at the top of a file and inside a function", () => {
    const root = writeTree({
      "app/__init__.py": "",
      "app/main.py": "import app.store\n\ndef run():\n    from app import report\n",
      "app/store.py": "",
      "app/report.py": "",
    });
    assert.deepStrictEqual(importsOf(extract("python", root)), ["app.main -> app.report import-in-function", "app.main -> app.store import"]);
  });

  await t.test("resolves a relative import against the package of the file", () => {
    const root = writeTree({
      "app/__init__.py": "",
      "app/orders/__init__.py": "",
      "app/orders/service.py": "from .order import Order\nfrom ..payments import gateway\nfrom .. import settings\n",
      "app/orders/order.py": "",
      "app/payments/__init__.py": "",
      "app/payments/gateway.py": "",
      "app/settings.py": "",
    });
    assert.deepStrictEqual(importsOf(extract("python", root)), [
      "app.orders.service -> app.orders.order import",
      "app.orders.service -> app.payments.gateway import",
      "app.orders.service -> app.settings import",
    ]);
  });

  await t.test("a script outside a package imports the files next to it", () => {
    const root = writeTree({ "bin/tool": "#!/usr/bin/env python3\nimport tool_lib\nfrom tool_lib import Thing\n", "bin/tool_lib.py": "Thing = 1\n", "bin/notes": "not python\n" });
    const found = extract("python", root);
    assert.deepStrictEqual(found.files.map(f => f.id), ["bin.tool", "bin.tool_lib"]);
    assert.deepStrictEqual(importsOf(found), ["bin.tool -> bin.tool_lib import"]);
  });

  await t.test("an import at the top of a file wins over the same import inside a function", () => {
    const root = writeTree({ "a.py": "def f():\n    import b\n\nimport b\n", "b.py": "" });
    assert.deepStrictEqual(importsOf(extract("python", root)), ["a -> b import"]);
  });

  await t.test("takes no edge to code outside the folder", () => {
    const root = writeTree({ "a.py": "import json\nfrom pathlib import Path\n" });
    assert.deepStrictEqual(extract("python", root).imports, []);
  });

  await t.test("skips a package file that holds no code, and keeps one that does", () => {
    const root = writeTree({ "empty/__init__.py": '"""A package."""\n', "full/__init__.py": "VALUE = 1\n", "full/user.py": "from full import VALUE\n" });
    const found = extract("python", root);
    assert.deepStrictEqual(found.files.map(f => f.id), ["full", "full.user"]);
    assert.deepStrictEqual(importsOf(found), ["full.user -> full import"]);
  });

  await t.test("keeps a file that Python cannot parse, and reports it as skipped", () => {
    const root = writeTree({ "broken.py": "def (:\n" });
    const found = extract("python", root);
    assert.deepStrictEqual(found.files.map(f => f.id), ["broken"]);
    assert.strictEqual(found.skipped[0].path, "broken.py");
  });

  await t.test("matches --include and --exclude against the id of a file", () => {
    const root = writeTree({ "clerk_lib.py": "", "clerk_steps.py": "", "other.py": "" });
    const found = extract("python", root, { include: ["clerk*"], exclude: ["clerk_steps"] });
    assert.deepStrictEqual(found.files.map(f => f.id), ["clerk_lib"]);
  });

  await t.test("refuses a language that has no extractor", () => {
    assert.throws(() => extract("cobol", tempFolder()), /no extractor for "cobol". The extractors are: python, go/);
  });
});

const noGo = spawnSync(process.env.GO || "go", ["version"]).error ? "go is not on the PATH" : false;
const goModule = files => writeTree({ "go.mod": "module example.com/app\n\ngo 1.21\n", ...files });

test("extract go", { skip: noGo }, async t => {
  await t.test("lists each package with the lines of its Go files, without the tests", () => {
    const root = goModule({
      "internal/orders/order.go": "package orders\n\ntype Order struct{}\n",
      "internal/orders/service.go": "package orders\n\nfunc Place() Order {\n\treturn Order{}\n}\n",
      "internal/orders/order_test.go": "package orders\n\nimport \"testing\"\n\nfunc TestPlace(t *testing.T) {}\n",
    });
    assert.deepStrictEqual(extract("go", root).files, [{ id: "internal/orders", path: "internal/orders", lines: 8 }]);
  });

  await t.test("points each import at the file and the line that make it", () => {
    const root = goModule({
      "cmd/app/main.go": 'package main\n\nimport (\n\t"fmt"\n\n\t"example.com/app/internal/orders"\n)\n\nfunc main() { fmt.Println(orders.Name) }\n',
      "internal/orders/order.go": 'package orders\n\nconst Name = "orders"\n',
    });
    assert.deepStrictEqual(extract("go", root).imports, [{ from: "cmd/app", to: "internal/orders", kind: "import", path: "cmd/app/main.go", line: 6 }]);
  });

  await t.test("takes no edge to the standard library or to a package outside the folder", () => {
    const root = goModule({
      "internal/orders/order.go": 'package orders\n\nimport (\n\t"strings"\n\n\t"example.com/app/internal/money"\n)\n\nvar Name = strings.ToUpper(money.Unit)\n',
      "internal/money/money.go": 'package money\n\nconst Unit = "aud"\n',
    });
    const found = extract("go", path.join(root, "internal", "orders"));
    assert.deepStrictEqual([found.files.map(f => f.id), found.imports], [["orders"], []]);
  });

  await t.test("gives the package at the root of the folder the name of the folder", () => {
    const root = goModule({ "main.go": 'package main\n\nimport "example.com/app/internal/money"\n\nfunc main() { _ = money.Unit }\n', "internal/money/money.go": 'package money\n\nconst Unit = "aud"\n' });
    assert.deepStrictEqual(importsOf(extract("go", root)), [`${path.basename(root)} -> internal/money import`]);
  });

  await t.test("leaves out the imports of test files", () => {
    const root = goModule({
      "internal/orders/order.go": "package orders\n",
      "internal/orders/order_test.go": 'package orders\n\nimport (\n\t"testing"\n\n\t"example.com/app/internal/money"\n)\n\nfunc TestUnit(t *testing.T) { _ = money.Unit }\n',
      "internal/money/money.go": 'package money\n\nconst Unit = "aud"\n',
    });
    assert.deepStrictEqual(extract("go", root).imports, []);
  });

  await t.test("matches --include and --exclude against the folder of a package", () => {
    const root = goModule({ "internal/orders/order.go": "package orders\n", "internal/money/money.go": "package money\n", "tools/gen/main.go": "package main\n\nfunc main() {}\n" });
    const found = extract("go", root, { include: ["internal/*"], exclude: ["internal/money"] });
    assert.deepStrictEqual(found.files.map(f => f.id), ["internal/orders"]);
  });

  await t.test("reports a folder that is not in a Go module", () => {
    assert.throws(() => extract("go", tempFolder()), /go list found no package in .*: pattern \.\/\.\.\.: directory prefix \. does not contain main module/);
  });
});

test("layers", async t => {
  await t.test("a file takes the layer whose pattern matches its id", () => {
    const m = model(threeLayers());
    assert.deepStrictEqual(m.files.map(f => [f.id, m.layers[f.layer].id]), [["app", "top"], ["service", "middle"], ["store", "bottom"]]);
  });

  await t.test("a file that matches no layer is a problem, and the file stays off the map", () => {
    const input = threeLayers({ files: { app: {}, service: {}, store: {}, stray: {} } });
    assert.ok(check(input).includes('the file "stray" matches no layer'));
    assert.ok(!model(input).files.some(f => f.id === "stray"));
  });

  await t.test("a file that matches two layers is a problem", () => {
    const input = threeLayers();
    input.layers[2].match.push("serv*");
    assert.ok(check(input).includes('the file "service" matches more than one layer: middle, bottom'));
  });

  await t.test("a layer named in files wins over the patterns", () => {
    const input = threeLayers({ files: { app: {}, service: { layer: "bottom" }, store: {} } });
    const m = model(input);
    assert.strictEqual(m.layers[m.files.find(f => f.id === "service").layer].id, "bottom");
  });

  await t.test("a pattern that matches no file is a problem", () => {
    const input = threeLayers();
    input.layers[0].match.push("missing*");
    assert.ok(check(input).includes('the layer "top": the pattern "missing*" matches no file'));
  });

  await t.test("a diagram of Go code calls each entry a package", () => {
    const input = threeLayers({ imports: { language: "go", files: [{ id: "app" }, { id: "service" }, { id: "store" }, { id: "tools/gen" }], imports: [] }, files: {} });
    assert.ok(check(input).includes('the package "tools/gen" matches no layer'));
    const html = build(input);
    assert.match(html, /<span>packages<\/span>/);
    assert.match(html, /What a package uses/);
  });

  await t.test("with an imports file, a file in files that extract did not find is a problem", () => {
    const input = threeLayers({ imports: { files: [{ id: "app" }, { id: "service" }, { id: "store" }], imports: [] }, files: { typo: { about: "x" } } });
    assert.ok(check(input).includes('files names "typo", which is not a file in the imports'));
  });
});

test("check", async t => {
  await t.test("a layered graph has no problems", () => {
    assert.deepStrictEqual(check(threeLayers()), []);
  });

  await t.test("an edge that points up a layer is a problem", () => {
    const input = threeLayers();
    input.edges.push({ from: "store", to: "service", kind: "import-in-function" });
    assert.ok(check(input).includes('"store" imports "service" in a layer above it: Bottom to Middle'));
  });

  await t.test("an allowed edge that points up is not a problem, and keeps its reason", () => {
    const input = threeLayers({ allow: [{ from: "store", to: "app", reason: "It reads the usage text." }] });
    input.edges.push({ from: "store", to: "app", kind: "starts" });
    assert.deepStrictEqual(check(input), []);
    assert.strictEqual(model(input).edges.find(e => e.from === "store").allowed, "It reads the usage text.");
  });

  await t.test("an allow entry that matches no edge that points up is a problem", () => {
    const input = threeLayers({ allow: [{ from: "app", to: "service", reason: "x" }] });
    assert.deepStrictEqual(check(input), ["allow app -> service matches no edge that points up a layer"]);
  });

  await t.test("files that import each other in a cycle are a problem", () => {
    const input = threeLayers({ files: { app: {}, service: {}, "service-b": {}, store: {} } });
    input.edges.push({ from: "service", to: "service-b", kind: "import" }, { from: "service-b", to: "service", kind: "import-in-function" });
    assert.deepStrictEqual(check(input), ["these files import each other in a cycle: service, service-b"]);
  });

  await t.test("a process start does not make a cycle", () => {
    const input = threeLayers({ files: { app: {}, service: {}, "service-b": {}, store: {} } });
    input.edges.push({ from: "service", to: "service-b", kind: "import" }, { from: "service-b", to: "service", kind: "starts" });
    assert.deepStrictEqual(check(input), []);
  });

  await t.test("an edge with a pattern adds one edge for each file that matches", () => {
    const input = threeLayers({ files: { app: {}, service: {}, "service-b": {}, store: {} } });
    input.edges = [{ from: "app", to: "service*", kind: "starts" }];
    assert.deepStrictEqual(model(input).edges.map(e => `${e.from} -> ${e.to}`), ["app -> service", "app -> service-b"]);
  });

  await t.test("an edge with an unknown kind is a problem", () => {
    const input = threeLayers();
    input.edges.push({ from: "app", to: "store", kind: "calls" });
    assert.ok(check(input).includes('the edge app -> store has the kind "calls". The kinds are: import, import-in-function, starts'));
  });

  await t.test("a record that names an unknown file is a problem", () => {
    const input = threeLayers({ records: [{ id: "ledger", writers: ["ghost"] }] });
    assert.ok(check(input).includes('the record "ledger" names the writer "ghost", which is not a file in a layer'));
  });
});

test("reach", async t => {
  const { reach } = drawing();

  await t.test("follows imports and writes down the layers", () => {
    const input = threeLayers({ records: [{ id: "ledger", writers: ["store"] }] });
    assert.deepStrictEqual([...reach(model(input), "app")].sort(), ["ledger", "service", "store"]);
  });

  await t.test("includes a file that the selected file starts, and does not go through it", () => {
    const input = threeLayers({ files: { app: {}, service: {}, "service-b": {}, store: {} } });
    input.edges.push({ from: "service", to: "app", kind: "starts" }, { from: "app", to: "service-b", kind: "import" });
    assert.deepStrictEqual([...reach(model(input), "service")].sort(), ["app", "store"]);
  });
});

test("layout", async t => {
  const { layout } = drawing();
  const clerk = model(load(path.join(examples, "clerk", "diagram.json")));

  for (const width of [480, 800, 1100]) {
    await t.test(`keeps each chip inside a drawing ${width} wide`, () => {
      const lay = layout(clerk, width);
      for (const [id, b] of Object.entries(lay.boxes)) assert.ok(b.x >= 0 && b.x + b.w <= width, `${id} is outside the drawing`);
    });
  }

  await t.test("puts the name of a layer above its chips on a narrow drawing", () => {
    const lay = layout(clerk, 480);
    assert.ok(lay.narrow);
    assert.ok(lay.boxes.clerk.y > lay.rows[0].y + 40);
  });
});

test("build", async t => {
  await t.test("a closing script tag in a text cannot end the JSON early", () => {
    const html = build(threeLayers({ files: { app: { about: "</script><b>x</b>" }, service: {}, store: {} } }));
    assert.ok(!html.includes("</script><b>"));
    assert.ok(html.includes("\\u003c/script>"));
  });

  await t.test("the page holds a first drawing of the map, the data and the script", () => {
    const html = build(threeLayers());
    assert.match(html, /<div id="ld-map"><svg/);
    assert.match(html, /<script type="application\/json" id="ld-data">/);
    assert.match(html, /function start\(drawing\)/);
  });
});

test("svg", async t => {
  const shop = load(path.join(examples, "shop", "diagram.json"));

  await t.test("the crossings view draws the edge that points up in the crossing colour", () => {
    assert.strictEqual(svg(shop).match(/class="ld-edge crossing/g).length, 1);
  });

  await t.test("the dark theme uses the dark colours", () => {
    assert.match(svg(shop, { theme: "dark" }), /#0d1c24/);
  });
});

test("examples", async t => {
  for (const name of fs.readdirSync(examples)) {
    const file = path.join(examples, name, "diagram.json");
    await t.test(`${name} has no problems, fits the schema, and builds`, () => {
      const input = load(file);
      assert.deepStrictEqual(check(input), []);
      assert.deepStrictEqual(schemaErrors(JSON.parse(fs.readFileSync(file, "utf8"))), []);
      assert.match(build(input), /<\/html>/);
    });
  }

  await t.test("the imports file of shop matches its code", () => {
    const saved = JSON.parse(fs.readFileSync(path.join(examples, "shop", "imports.json"), "utf8"));
    assert.deepStrictEqual(extract("python", path.join(examples, "shop", "code")), saved);
  });

  await t.test("the imports file of billing matches its code", { skip: noGo }, () => {
    const saved = JSON.parse(fs.readFileSync(path.join(examples, "billing", "imports.json"), "utf8"));
    assert.deepStrictEqual(extract("go", path.join(examples, "billing", "code")), saved);
  });
});

test("the JSON Schema", async t => {
  await t.test("finds a misspelled field", () => {
    assert.deepStrictEqual(schemaErrors({ layers: [{ id: "a", match: [], hideEdge: true }] }), ["$.layers[0] has the unknown field hideEdge"]);
  });

  await t.test("needs a reason for each allow entry", () => {
    assert.deepStrictEqual(schemaErrors({ layers: [{ id: "a", match: [] }], allow: [{ from: "a", to: "b" }] }), ["$.allow[0] has no reason"]);
  });
});

test("the command line", async t => {
  await t.test("check prints each problem and exits with code 1", () => {
    const folder = tempFolder();
    const input = threeLayers();
    input.edges.push({ from: "store", to: "app", kind: "import" });
    fs.writeFileSync(path.join(folder, "diagram.json"), JSON.stringify(input));
    const result = run("check", path.join(folder, "diagram.json"));
    assert.strictEqual(result.status, 1);
    assert.match(result.stderr, /problem: "store" imports "app" in a layer above it: Bottom to Top/);
  });

  await t.test("extract writes the files and imports of a folder", () => {
    const root = writeTree({ "a.py": "import b\n", "b.py": "" });
    const out = path.join(tempFolder(), "imports.json");
    assert.strictEqual(run("extract", "python", root, "-o", out).status, 0);
    assert.deepStrictEqual(importsOf(JSON.parse(fs.readFileSync(out, "utf8"))), ["a -> b import"]);
  });

  await t.test("svg refuses a file id that is not on the map", () => {
    const result = run("svg", path.join(examples, "shop", "diagram.json"), "--view", "uses", "--file", "ghost", "-o", path.join(tempFolder(), "x.svg"));
    assert.strictEqual(result.status, 2);
    assert.match(result.stderr, /no file or record has the id "ghost"/);
  });
});

test("the plugin", async t => {
  const root = path.join(__dirname, "..");

  await t.test("has the version of the package", () => {
    const plugin = JSON.parse(fs.readFileSync(path.join(root, ".claude-plugin", "plugin.json"), "utf8"));
    assert.strictEqual(plugin.version, require("../package.json").version);
  });

  await t.test("each path that the skill names in the plugin folder exists", () => {
    const skill = fs.readFileSync(path.join(root, "skills", "layer-diagrams", "SKILL.md"), "utf8");
    const named = [...skill.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+)/g)].map(m => m[1]);
    assert.ok(named.includes("cli.js"));
    for (const file of named) assert.ok(fs.existsSync(path.join(root, file)), `the skill names ${file}, which does not exist`);
  });
});
