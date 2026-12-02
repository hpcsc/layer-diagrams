import ast
import fnmatch
import json
import sys
from pathlib import Path

SKIPPED_FOLDERS = {"__pycache__", "node_modules", "site-packages", "venv"}


def is_script(path):
    with path.open("rb") as f:
        first = f.readline(200)
    return first.startswith(b"#!") and b"python" in first


def holds_no_code(path):
    try:
        body = ast.parse(path.read_text(encoding="utf-8", errors="replace")).body
    except SyntaxError:
        return False
    is_docstring = lambda node: isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant) and isinstance(node.value.value, str)
    return all(isinstance(node, ast.Pass) or is_docstring(node) for node in body)


def module_id(relative):
    parts = list(relative.parts)
    if parts[-1] == "__init__.py":
        parts.pop()
    elif parts[-1].endswith(".py"):
        parts[-1] = parts[-1][:-3]
    return ".".join(parts)


def matches(file_id, patterns):
    return any(fnmatch.fnmatchcase(file_id, p) for p in patterns)


def code_files(root, include, exclude):
    files = []
    for path in sorted(root.rglob("*")):
        relative = path.relative_to(root)
        if any(part.startswith(".") or part in SKIPPED_FOLDERS for part in relative.parts[:-1]):
            continue
        if not path.is_file() or relative.name.startswith("."):
            continue
        if path.suffix != ".py" and not (path.suffix == "" and is_script(path)):
            continue
        if relative.name == "__init__.py" and holds_no_code(path):
            continue
        file_id = module_id(relative)
        if not file_id or (include and not matches(file_id, include)) or matches(file_id, exclude):
            continue
        files.append((file_id, path, relative))
    return files


class ImportFinder(ast.NodeVisitor):
    def __init__(self):
        self.found = []
        self.depth = 0

    def visit_FunctionDef(self, node):
        self.depth += 1
        self.generic_visit(node)
        self.depth -= 1

    visit_AsyncFunctionDef = visit_FunctionDef

    def visit_Import(self, node):
        for alias in node.names:
            self.found.append((0, alias.name, [], node.lineno, self.depth > 0))

    def visit_ImportFrom(self, node):
        names = [alias.name for alias in node.names if alias.name != "*"]
        self.found.append((node.level, node.module or "", names, node.lineno, self.depth > 0))


def longest_known(dotted, known):
    parts = dotted.split(".")
    for end in range(len(parts), 0, -1):
        candidate = ".".join(parts[:end])
        if candidate in known:
            return candidate
    return None


def targets(level, module, names, package, neighbours, known):
    if level:
        base_parts = package.split(".") if package else []
        if level - 1 > len(base_parts):
            return []
        base_parts = base_parts[: len(base_parts) - (level - 1)]
        bases = [".".join(base_parts + ([module] if module else []))]
    else:
        bases = [module]
        if neighbours is not None:
            bases.append(f"{neighbours}.{module}" if neighbours else module)
    for base in bases:
        found, missing = [], not names
        for name in names:
            full = f"{base}.{name}" if base else name
            if full in known:
                found.append(full)
            else:
                missing = True
        if base and missing:
            parent = longest_known(base, known)
            if parent:
                found.append(parent)
        if found:
            return found
    return []


def extract(root, include, exclude):
    files = code_files(root, include, exclude)
    known = {file_id for file_id, _, _ in files}
    packages = {module_id(p.relative_to(root).parent / "__init__.py") for p in root.rglob("__init__.py")}
    out_files, imports, skipped = [], {}, []
    for file_id, path, relative in files:
        text = path.read_text(encoding="utf-8", errors="replace")
        out_files.append({"id": file_id, "path": relative.as_posix(), "lines": len(text.splitlines())})
        try:
            tree = ast.parse(text, filename=str(relative))
        except SyntaxError as e:
            skipped.append({"path": relative.as_posix(), "reason": f"line {e.lineno}: {e.msg}"})
            continue
        finder = ImportFinder()
        finder.visit(tree)
        folder = module_id(relative.parent / "__init__.py") if relative.parent.parts else ""
        package = file_id if relative.name == "__init__.py" else folder
        in_package = folder in packages
        # Python puts the folder of a script on sys.path, so a file outside a package can import its neighbours.
        neighbours = None if in_package else folder
        for level, module, names, line, in_function in finder.found:
            for target in targets(level, module, names, package, neighbours, known):
                if target == file_id:
                    continue
                kind = "import-in-function" if in_function else "import"
                key = (file_id, target)
                if key not in imports or (imports[key]["kind"] != "import" and kind == "import"):
                    imports[key] = {"from": file_id, "to": target, "kind": kind, "line": line}
    return {"language": "python", "files": out_files, "imports": list(imports.values()), "skipped": skipped}


def main(argv):
    include, exclude, folders = [], [], []
    args = iter(argv)
    for arg in args:
        if arg == "--include":
            include.append(next(args))
        elif arg == "--exclude":
            exclude.append(next(args))
        else:
            folders.append(arg)
    if len(folders) != 1 or not Path(folders[0]).is_dir():
        print("give one folder of Python code", file=sys.stderr)
        return 2
    json.dump(extract(Path(folders[0]), include, exclude), sys.stdout, indent=1)
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
