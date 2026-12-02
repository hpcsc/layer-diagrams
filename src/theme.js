const FONTS_URL = "https://fonts.googleapis.com/css2?family=Overpass:wght@400;600;800&family=Overpass+Mono:wght@400;600&display=swap";

const FONTS = {
  sans: 'Overpass, system-ui, -apple-system, "Segoe UI", sans-serif',
  mono: '"Overpass Mono", ui-monospace, "SFMono-Regular", Menlo, monospace',
};

const COLORS = {
  light: { bg: "#fbfbf2", band: "#f1ecd9", highlight: "#bfe3ee", surface: "#ffffff", ink: "#13242e", muted: "#4f5d64", line: "#13242e30", accent: "#a8551b", crossing: "#d6127e" },
  dark: { bg: "#0d1c24", band: "#112630", highlight: "#133a4a", surface: "#0e1f28", ink: "#e4ecee", muted: "#a3b5bb", line: "#e4ecee30", accent: "#de9157", crossing: "#ff5aa8" },
};

const declarations = values => Object.entries(values).map(([name, value]) => `--${name}: ${value};`).join(" ");

const tokensCss = `:root { ${declarations({ ...COLORS.light, ...FONTS })} }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { ${declarations(COLORS.dark)} color-scheme: dark; }
}
:root[data-theme="dark"] { ${declarations(COLORS.dark)} color-scheme: dark; }
`;

const mapCss = `.ld-row { fill: var(--bg); }
.ld-row.band { fill: var(--band); }
.ld-row.highlight { fill: var(--highlight); }
.ld-rule { stroke: var(--accent); stroke-opacity: 0.4; }
.ld-name { font: 800 15px var(--sans); fill: var(--ink); }
.ld-about { font: 12px var(--sans); fill: var(--muted); }
.ld-chip { cursor: pointer; }
.ld-chip .box { fill: var(--surface); stroke: var(--line); }
.ld-chip text { font: 600 12px var(--mono); fill: var(--ink); }
.ld-chip .size { fill: var(--accent); opacity: 0.6; }
.ld-chip.selected .box { fill: var(--ink); stroke: var(--ink); }
.ld-chip.selected text, .ld-chip.selected .size { fill: var(--bg); }
.ld-chip.reached .box { stroke: var(--accent); stroke-width: 2; }
.ld-chip.inlayer .box { stroke: var(--accent); stroke-width: 1.5; stroke-dasharray: 4 3; }
.ld-chip.crossing .box { stroke: var(--crossing); stroke-width: 2; }
.ld-chip.dim { opacity: 0.36; }
.ld-chip:focus { outline: none; }
.ld-chip:focus-visible .box { stroke: var(--crossing); stroke-width: 3; }
.ld-edge { fill: none; }
.ld-edge.normal { stroke: var(--accent); }
.ld-edge.crossing { stroke: var(--crossing); }
.ld-edge.dashed { stroke-dasharray: 5 4; }
.ld-head.normal { fill: var(--accent); }
.ld-head.crossing { fill: var(--crossing); }
`;

function resolveTokens(css, theme) {
  const values = { ...COLORS[theme], ...FONTS };
  return css.replace(/var\(--([a-z-]+)\)/g, (match, name) => values[name] ?? match);
}

module.exports = { FONTS_URL, COLORS, tokensCss, mapCss, resolveTokens };
