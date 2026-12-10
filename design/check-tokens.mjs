// Checks design/tokens.css: WCAG contrast for the token pairs the UI uses,
// sRGB gamut, and how far apart the eight chart colours stay under simulated
// colour-vision deficiency.
//
// Run: node design/check-tokens.mjs
// Exits 1 when a pair is below its required contrast.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(join(here, "tokens.css"), "utf8");

function parseBlock(selector) {
  const start = css.indexOf(selector + " {");
  if (start < 0) throw new Error(`Block not found: ${selector}`);
  const end = css.indexOf("\n}", start);
  const tokens = {};
  const re = /(--[\w-]+):\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)\s*;/g;
  for (const m of css.slice(start, end).matchAll(re)) {
    tokens[m[1]] = { L: +m[2], C: +m[3], H: +m[4] };
  }
  return tokens;
}

const light = parseBlock(":root");
const dark = { ...light, ...parseBlock('[data-theme="dark"]') };

function oklchToLinear({ L, C, H }) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const inGamut = (rgb) => rgb.every((c) => c >= -0.002 && c <= 1.002);
const luminance = (rgb) => {
  const [r, g, b] = rgb.map(clamp01);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
function contrast(c1, c2) {
  const y1 = luminance(oklchToLinear(c1));
  const y2 = luminance(oklchToLinear(c2));
  return (Math.max(y1, y2) + 0.05) / (Math.min(y1, y2) + 0.05);
}

// [foreground, background, required ratio]
const TEXT = 4.5;
const UI = 3;
const pairs = [
  ["--text", "--bg", TEXT],
  ["--text", "--surface-3", TEXT],
  ["--text-muted", "--bg", TEXT],
  ["--text-muted", "--surface-1", TEXT],
  ["--text-muted", "--surface-2", TEXT],
  ["--text-muted", "--surface-3", TEXT],
  ["--text-subtle", "--bg", TEXT],
  ["--text-subtle", "--surface-1", TEXT],
  ["--text-subtle", "--surface-2", TEXT],
  ["--text-on-accent", "--accent", TEXT],
  ["--text-on-accent", "--accent-hover", TEXT],
  ["--accent-text", "--bg", TEXT],
  ["--accent-text", "--surface-1", TEXT],
  ["--accent-text", "--surface-2", TEXT],
  ["--accent-text", "--accent-soft", TEXT],
  ["--chart-axis", "--surface-1", TEXT],
  ...["success", "warning", "danger", "info"].flatMap((s) => [
    [`--${s}-fg`, `--${s}-bg`, TEXT],
    [`--${s}-fg`, "--surface-1", TEXT],
    [`--${s}-solid`, "--surface-1", UI],
    [`--${s}-solid`, `--${s}-bg`, UI],
  ]),
  ...["aplus", "a", "b", "c", "d"].map((g) => [`--grade-${g}-fg`, `--grade-${g}-bg`, TEXT]),
  ...[0, 1, 2, 3, 4].map((i) => [`--heat-${i}-fg`, `--heat-${i}`, TEXT]),
  ["--border-control", "--bg", UI],
  ["--border-control", "--surface-1", UI],
  ["--ring", "--bg", UI],
  ["--ring", "--surface-1", UI],
  ["--ring", "--surface-2", UI],
  ["--accent", "--bg", UI],
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((i) => [`--chart-${i}`, "--surface-1", UI]),
];

// Labels on timeline blocks use a different foreground in each theme
// (see .block in design/prototypes/prototype.css).
const themePairs = {
  light: [
    ["--text-on-accent", "--chart-1", TEXT],
    ["--text-on-accent", "--chart-3", TEXT],
  ],
  dark: [
    ["--bg", "--chart-1", TEXT],
    ["--bg", "--chart-3", TEXT],
  ],
};

// Viénot et al. (1999) for protan and deutan; a common linear approximation for tritan.
const CVD = {
  protan: [
    [0.11238, 0.88762, 0],
    [0.11238, 0.88762, 0],
    [0.00401, -0.00401, 1],
  ],
  deutan: [
    [0.29275, 0.70725, 0],
    [0.29275, 0.70725, 0],
    [-0.02234, 0.02234, 1],
  ],
  tritan: [
    [1, 0.1273989, -0.1273989],
    [0, 0.8739093, 0.1260907],
    [0, 0.8739093, 0.1260907],
  ],
};
const apply = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const MIN_DISTANCE = 0.06; // OKLab units; about three just-noticeable differences

let failures = 0;

for (const [name, tokens] of [
  ["light", light],
  ["dark", dark],
]) {
  console.log(`\n=== ${name} ===`);

  const outOfGamut = Object.entries(tokens)
    .filter(([, c]) => !inGamut(oklchToLinear(c)))
    .map(([k]) => k);
  console.log(
    outOfGamut.length
      ? `Outside sRGB (the browser will map these): ${outOfGamut.join(", ")}`
      : "All colours are inside sRGB.",
  );

  let low = 0;
  const allPairs = [...pairs, ...themePairs[name]];
  for (const [fg, bg, need] of allPairs) {
    const ratio = contrast(tokens[fg], tokens[bg]);
    if (ratio < need) {
      low += 1;
      console.log(`  LOW  ${fg} on ${bg}: ${ratio.toFixed(2)} (needs ${need})`);
    }
  }
  console.log(`Contrast: ${allPairs.length - low} of ${allPairs.length} pairs pass.`);
  failures += low;

  const chart = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => oklchToLinear(tokens[`--chart-${i}`]).map(clamp01));
  for (const [kind, matrix] of [["normal", null], ...Object.entries(CVD)]) {
    let min = Infinity;
    let which = "";
    for (let i = 0; i < 8; i += 1) {
      for (let j = i + 1; j < 8; j += 1) {
        const a = linearToOklab(matrix ? apply(matrix, chart[i]).map(clamp01) : chart[i]);
        const b = linearToOklab(matrix ? apply(matrix, chart[j]).map(clamp01) : chart[j]);
        const d = dist(a, b);
        if (d < min) {
          min = d;
          which = `chart-${i + 1} and chart-${j + 1}`;
        }
      }
    }
    const ok = min >= MIN_DISTANCE;
    if (!ok) failures += 1;
    console.log(
      `Chart colours, ${kind} vision: closest pair ${which}, distance ${min.toFixed(3)} ${ok ? "" : `(below ${MIN_DISTANCE})`}`,
    );
  }
}

console.log(failures ? `\n${failures} problem(s).` : "\nAll checks pass.");
process.exit(failures ? 1 : 0);
