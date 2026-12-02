---
name: layer-diagrams
description: Draw the layers of a module or a code base as an interactive map, and check that every import points down a layer - which file sits in which layer, what each file reaches through its imports, which imports point up a layer, and which files import each other in a cycle. Built with the layer-diagrams library, from the imports in the code. Use when asked which way the dependencies of a module point, whether an import points up a layer, to draw or check the layers of some code, to keep a layered design in CI, or to show what a refactor changed in the dependencies.
---

Draw the layers with the layer-diagrams library. The library is in the plugin that holds this skill, at `${CLAUDE_PLUGIN_ROOT}`. Read `${CLAUDE_PLUGIN_ROOT}/docs/format.md` before you write a diagram, and keep `${CLAUDE_PLUGIN_ROOT}/examples/shop/diagram.json` open as the model. Write the diagram as JSON. In a diagram under `.scratches`, set `"$schema"` to the path of `${CLAUDE_PLUGIN_ROOT}/docs/schema.json`. Leave `"$schema"` out of a diagram that a repository keeps, because that path is only on this machine.

The languages that `extract` reads are: Python and Go. For Go, each entry on the map is a package, not a file. For another language, write the files and the edges in the diagram by hand, as `${CLAUDE_PLUGIN_ROOT}/docs/format.md` describes, or stop and say that the library has no extractor for it.

Write the files to `./.scratches/layer-diagrams/<slug>/` unless the caller names another place. `<slug>` is the module name in kebab case. When the caller wants the check in CI, put the diagram where the repository keeps its docs, and say where.

## 1. Read the imports

```sh
node "${CLAUDE_PLUGIN_ROOT}/cli.js" extract python <folder> [--include <pattern>] [--exclude <pattern>] -o <dir>/imports.json
node "${CLAUDE_PLUGIN_ROOT}/cli.js" extract go <folder> [--include <pattern>] [--exclude <pattern>] -o <dir>/imports.json
```

`--include` and `--exclude` match the id of a file. In Python, the id is the module name, for example `shop.orders` or `clerk-audit`. In Go, the id is the folder of the package, relative to `<folder>`, for example `internal/orders`. Leave out tests unless the caller asks for them: the Go extractor always leaves them out. Read each warning about a skipped file.

For Go, give the folder of the module, or a folder inside it. When the code has build tags, set `GOFLAGS=-tags=<tags>` for `extract`, or a package with only tagged files is missing from the map.

## 2. Find the layers

A layer is a role that the files in it share: the entry point, the commands, the procedures, the domain types, the adapters to outside systems, the base that every file uses. The layers go from the top, what a person or a process calls, to the bottom, what imports nothing.

- Read the guidance of the repository first: `README`, `CLAUDE.md`, `docs/architecture*`. When they name the layers, use their names.
- Use the imports to see the shape. Files that import no other file are candidates for the bottom. Files that no file imports are candidates for the top.

  ```sh
  jq -r '.imports[].to' <dir>/imports.json | sort | uniq -c | sort -rn | head
  ```

- Read each file before you give it a layer. A name can mislead: put a file where its job puts it, not where its name suggests.
- When the code does not make a layer clear, and the answer changes a finding, ask the caller.

Use the fewest layers that keep the rule meaningful: usually four to seven. A layer with one file is fine when its role is different.

## 3. Write the diagram

- `match` the files of each layer with patterns. A file must match one layer only. Name a file by its full id when a pattern catches too much.
- Give each file one sentence in `files`: its job, in the words of the domain. Read the file for it. Do not copy a name into a sentence.
- Set `hideEdges` on a layer that most files import, so that its edges do not cover the map.
- Set `highlight` on the domain layer.
- Add each process start to `edges` with `kind: "starts"`: a file that runs another file of the same code as a process. Search the code for the calls that start a process, and give `at` as a path and a line.
- Add `records` when the code keeps state in files: a ledger, a state file, a table. Name the files that write and read each one.

Do not add an `allow` entry to make the check pass. An edge that points up a layer is a finding. Report it, and add an `allow` entry only when the caller accepts the edge, with their reason.

## 4. Check and build

```sh
node "${CLAUDE_PLUGIN_ROOT}/cli.js" check <dir>/diagram.json
node "${CLAUDE_PLUGIN_ROOT}/cli.js" build <dir>/diagram.json -o <dir>/index.html
```

Fix each problem that is about the diagram: a file in no layer, a pattern that matches nothing. Do not fix a problem that is about the code: an edge that points up, or a cycle. Those go into your report.

For a pull request or a README, write an image too:

```sh
node "${CLAUDE_PLUGIN_ROOT}/cli.js" svg <dir>/diagram.json --width 900 -o <dir>/crossings.svg
```

## 5. Deliver

When an Artifact tool is available, publish `index.html` with it, and give the caller the link. Otherwise open the page with `open <dir>/index.html` on macOS or `xdg-open <dir>/index.html` on Linux, and give the path.

Then report, briefly:

- the layers, and the number of files in each one;
- each edge that points up a layer, with its file and line, and each cycle;
- the files whose layer you were not sure of, and why;
- what you did not check.
