# The data format

A diagram is one JSON file, or a JavaScript module that exports the same object. It names the layers of some code, from the top to the bottom, and the files in each layer. The edges between the files come from `extract`, and from the diagram itself.

The rule is simple: an edge must point down a layer, or stay inside one layer. `check` reports each edge that points up a layer, and each cycle of imports.

```json
{
  "$schema": "../../docs/schema.json",
  "title": "The layers of a small shop",
  "imports": "imports.json",
  "layers": [
    { "id": "services", "name": "Services", "match": ["shop.*.service"] },
    { "id": "domain", "name": "Domain", "highlight": true, "match": ["shop.orders.order"] },
    { "id": "base", "name": "Base", "hideEdges": true, "match": ["shop.settings"] }
  ]
}
```

With `$schema`, your editor completes the field names and marks a misspelled field.

## Diagram

| Field | What it holds |
|---|---|
| `title` | The title of the page |
| `intro` | HTML under the title |
| `notes` | HTML at the end of the page |
| `imports` | The path of the file that `extract` wrote, relative to the diagram file. A module can give the same object. |
| `layers` | The layers, from the top to the bottom. See [Layers](#layers). |
| `files` | More about each file, by its id. See [Files](#files). |
| `edges` | Edges that `extract` does not find. See [Edges](#edges). |
| `allow` | Edges that point up a layer and are not a problem. See [Allow](#allow). |
| `records` | Files that the code writes and reads. See [Records](#records). |
| `selected` | The id of the file or the record that the page selects when it opens. Without it, the first file. |
| `importTable` | The id of a layer. The page shows a table with each file of this layer and what it imports, by layer. |

## Ids and patterns

Each file has an id. For Python, the id is the module name: `shop.orders.service` for `shop/orders/service.py`, and `shop.orders` for `shop/orders/__init__.py`. A script without the `.py` extension keeps its file name, for example `clerk-audit`.

For Go, each entry is a package, not a file, and the page and the messages of `check` say "package". The id is the folder of the package, relative to the folder that you give to `extract`, for example `internal/orders`. The package in that folder itself takes the name of the folder.

A pattern matches ids. `*` matches any text, dots too. `?` matches one character. Any other character matches itself. `shop.*.service` matches `shop.orders.service` and `shop.payments.service`.

The fields `match`, `edges` and `allow` take patterns, and so do `--include` and `--exclude` of `extract`.

## Layers

| Field | What it does |
|---|---|
| `id` | The id of the layer. `files`, `importTable` and the messages of `check` use it. |
| `name` | The name on the map. Without it, the id. |
| `about` | One sentence under the name |
| `match` | The patterns of the files in this layer |
| `highlight` | Gives the row its own colour, for example for the domain types |
| `hideEdges` | Hides the edges into this layer until the reader ticks the box above the map. Use it for a layer that most files import. |

A file must match the patterns of one layer only. A file that matches no layer, or more than one, is a problem, and the file stays off the map. A pattern that matches no file is a problem too, so a renamed file does not drop out of its layer without notice.

## Files

`files` is an object. Each key is the id of a file.

| Field | What it does |
|---|---|
| `about` | One or two sentences about the job of the file. The panel shows it. |
| `layer` | The id of a layer. It wins over the patterns. |
| `path`, `lines` | For a diagram without `imports` only |

With `imports`, each key must be a file that `extract` found. Without `imports`, the keys of `files` are the files, and `edges` holds every edge.

## Edges

`extract` finds the imports. Give the other edges here.

| Field | What it does |
|---|---|
| `from`, `to` | Patterns. The diagram gets one edge for each pair of files that match. |
| `kind` | `import`, `import-in-function`, or `starts`. `starts` means that `from` runs `to` as a process. |
| `at` | Where the code makes the edge, for example `clerk_steps.py:584` |
| `about` | One sentence about the edge |

A `starts` edge counts for the layer rule, like an import. It does not count for cycles, because a process start loads no code into the process that starts it.

## Allow

An edge that points up a layer is a problem, unless an entry here allows it.

| Field | What it does |
|---|---|
| `from`, `to` | Patterns |
| `kind` | Without it, an edge of any kind |
| `reason` | Why the edge can point up. The page shows it next to the edge. |

An entry that allows no edge is a problem. When a change removes the edge, `check` tells you to remove the entry too.

## Records

A record is a file that the code writes or reads: a ledger, a state file, a table. The map shows the records in a last row.

| Field | What it does |
|---|---|
| `id` | Must not be the id of a file |
| `name` | The name on the map. Keep it short: `about` holds the full file names. |
| `where` | Where the record is, for example `run folder` |
| `about` | One or two sentences |
| `writers`, `readers` | The ids of the files that write it and read it |

The reach of a file includes the records that it, or a file that it imports, writes.

## The imports file

`extract` writes this file. Do not edit it: run `extract` again when the code changes.

```json
{
  "language": "python",
  "files": [{ "id": "shop.db", "path": "shop/db.py", "lines": 13 }],
  "imports": [{ "from": "shop.db", "to": "shop.settings", "kind": "import", "line": 1 }],
  "skipped": []
}
```

An import from Go also has `path`: the file that makes the import, because a package has more than one file.

The Python extractor:

- reads each `.py` file, and each file without an extension whose first line names Python;
- skips folders whose name starts with a dot, and `__pycache__`, `node_modules`, `site-packages` and `venv`;
- skips an `__init__.py` that holds no code;
- keeps only imports between the files that it read, so an import of `json` gives no edge;
- gives `import-in-function` to an import inside a function, and `import` to every other import;
- resolves a relative import against the package of the file;
- lets a file outside a package import the files next to it, as Python does for a script;
- lists a file that Python cannot parse in `skipped`, and keeps the file with no imports.

It does not see an import that code builds at run time, such as `importlib.import_module(name)`. Add such an edge to `edges`.

The Go extractor runs `go list ./...` in the folder, so the folder must be in a Go module, and `go` must be on the `PATH`. Set `GO` when `go` is not the right command. The Go extractor:

- lists each package that `go list` finds, and leaves out the `vendor` and `testdata` folders, as `go list` does;
- counts the lines of the Go files of each package, and leaves out the test files;
- keeps only imports between the packages that it lists, so an import of the standard library or of another module gives no edge;
- leaves out the imports of test files;
- points each import at the first file of the package that makes it, and at its line;
- uses the build constraints of this machine. Set `GOFLAGS`, for example `GOFLAGS=-tags=integration`, to give `go list` other build tags;
- lists a package that `go list` reports an error for in `skipped`, and keeps the package.

Go refuses an import cycle, so the check finds no cycle in Go code.

## The page

The page has two views of the map:

- **What a file uses.** Pick a file: the map lights the files that it reaches through its imports, down the layers, and the records that those files write. The panel lists its imports, the files that it reaches, and the files that use it. The reach does not go through a process start.
- **Crossings.** The map shows each edge that points up a layer, each cycle, and each import inside one layer.

Under the map, a table lists each edge that points up a layer, with its reason or "Not allowed". The page also shows the import table and the records, when the diagram has them.

The address of the page holds the view: `#file=shop.cli` opens with that file, and `#view=crossings` opens the crossings.
