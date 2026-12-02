# layer-diagrams

Draw the layers of some code, and check that every import points down a layer. You name the layers and the files in each one. The library reads the imports from the code, draws the map, and reports each import that points up a layer and each cycle.

Use it to see how a module is built, to keep a layered design layered in CI, and to show what a refactor changed. One diagram gives an interactive web page, an SVG image, and a check that fails the build.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dark/shop-crossings.svg">
  <img src="docs/images/shop-crossings.svg" alt="The shop example in the crossings view: five layers, and one import inside a function from shop.db up to shop.orders.order.">
</picture>

This image is [`examples/shop/diagram.json`](examples/shop/diagram.json), written with `svg`. The magenta edge points up a layer. The dashed brown edge stays inside one layer, which is allowed.

## Install

Clone this repository. You need Node 18 or later. The library has no npm dependencies. `extract python` needs Python 3: set `PYTHON` when `python3` is not the right command. `extract go` needs Go: set `GO` when `go` is not the right command.

## Quick start

1. Read the imports of your code:

   ```sh
   node cli.js extract python path/to/code -o my-layers/imports.json
   ```

2. Write `my-layers/diagram.json`. Name the layers from the top to the bottom, and match the files of each one:

   ```json
   {
     "$schema": "../docs/schema.json",
     "title": "My service",
     "imports": "imports.json",
     "layers": [
       { "id": "api", "name": "API", "match": ["app.api.*"] },
       { "id": "domain", "name": "Domain", "highlight": true, "match": ["app.domain.*"] },
       { "id": "storage", "name": "Storage", "match": ["app.storage.*"] }
     ]
   }
   ```

3. Check it, and fix each problem that the check prints:

   ```sh
   node cli.js check my-layers/diagram.json
   ```

4. Build a page, and open it in a browser:

   ```sh
   node cli.js build my-layers/diagram.json -o my-layers.html
   ```

## How a diagram works

| Part | What it is |
|---|---|
| `layers` | The layers, from the top to the bottom. Each layer matches its files with patterns such as `app.domain.*`. |
| `imports` | The file that `extract` wrote: the files of the code, their lengths, and the imports between them |
| `files` | One sentence about the job of each file |
| `edges` | Edges that `extract` does not find, for example a file that runs another as a process |
| `allow` | Edges that point up a layer and are not a problem, each with a reason |
| `records` | Files that the code writes and reads, with the files that write and read each one |

[`docs/format.md`](docs/format.md) describes every field.

The check reports:

- an edge that points up a layer, unless `allow` allows it;
- files that import each other in a cycle;
- a file that matches no layer, or more than one;
- a pattern, an `allow` entry or a record that names nothing.

## The page

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/dark/shop-uses.svg">
  <img src="docs/images/shop-uses.svg" alt="The shop example in the uses view: shop.cli is selected, and the map lights the four files that it reaches through its imports.">
</picture>

The page has two views of the map. **What a file uses** lights the files that one file reaches through its imports, down the layers. **Crossings** shows the edges that point up, the cycles, and the imports inside one layer. A panel next to the map lists the imports of the selected file, what it reaches, and what uses it. Under the map, a table lists each edge that points up a layer, with its reason.

## Commands

| Command | What it does |
|---|---|
| `extract <language> <folder>` | Writes the files and the imports of the code as JSON. The languages are: `python`, `go`. For Go, each entry is a package. |
| `check <file>` | Prints each problem, and exits with code 1 when there is one |
| `build <file>` | Writes one HTML page that opens on its own |
| `svg <file>` | Writes the map as one SVG image: the crossings, or what one file uses |

`node cli.js` with no arguments prints every option.

<details>
<summary>Use from code</summary>

Install the library from your clone with `npm install <path to the clone>`. Then:

```js
const { extract, load, check, model, build, svg } = require("layer-diagrams");

const imports = extract("python", "path/to/code", { include: ["app.*"] });
const input = { ...require("./diagram.json"), imports };
const problems = check(input);
const html = build(input);
const image = svg(input, { view: "uses", file: "app.api.orders", theme: "dark" });
```

`load(file)` reads a diagram file and the imports file that it names. `model(input)` gives the layers, the files, the edges and the cycles that the page draws.

</details>

## Use with Claude

This repository is also a Claude Code plugin. Its skill, [`skills/layer-diagrams/SKILL.md`](skills/layer-diagrams/SKILL.md), tells Claude when to draw a layer diagram and how. The skill runs `cli.js` from the folder of the plugin, so you do not clone the repository by hand. Install the plugin from the marketplace in [hpcsc/claude-plugins](https://github.com/hpcsc/claude-plugins): its README gives the steps.

To try a change to the skill before you push it, start Claude Code with your clone as the plugin, for one session only:

```sh
claude --plugin-dir <path to the clone>
```

## Examples

| Folder | What it shows |
|---|---|
| [`examples/shop`](examples/shop/diagram.json) | A small Python package with five layers and one allowed import that points up. Its code is in the folder, and a test extracts it again. |
| [`examples/billing`](examples/billing/diagram.json) | A small Go module with five layers. Each box is a package. Its code is in the folder, and a test extracts it again. |
| [`examples/clerk`](examples/clerk/diagram.json) | 52 Python files in six layers, with process starts, records and an import table |

<details>
<summary>Development</summary>

| Command | What it does |
|---|---|
| `npm test` | Runs the tests. They need Python 3. The tests of the Go extractor skip when Go is not on the `PATH`. |
| `npm run examples` | Builds the example pages into `dist/` |
| `npm run images` | Writes the README images in `docs/images` from the shop example |

The CI runs on each push to `main`, with Node 18, 24 and 26. It runs the tests, builds the examples, and fails when the README images differ from what `npm run images` writes. Run `npm run images` after a change to an example or to the styles.

</details>
