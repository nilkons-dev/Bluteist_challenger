// Builds ./www : bundles native.js, copies index.html, ships fonts locally (offline).
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });

await build({
  entryPoints: [path.join(root, 'src/native.js')],
  bundle: true, minify: true, format: 'iife', target: 'es2019',
  outfile: path.join(out, 'native.js'), logLevel: 'info'
});

// index.html + native bridge script
let html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8');
if (!html.includes('</head>')) throw new Error('index.html has no </head>');
html = html.replace('</head>', '<script src="native.js"></script>\n</head>');
fs.writeFileSync(path.join(out, 'index.html'), html);

// Fonts (from @fontsource, latin subset)
const FONTS = [
  ['Cormorant Garamond', 'cormorant-garamond', [[300, 'normal'], [400, 'normal'], [600, 'normal'], [300, 'italic'], [400, 'italic']]],
  ['Plus Jakarta Sans',  'plus-jakarta-sans',  [[300, 'normal'], [400, 'normal'], [500, 'normal'], [600, 'normal'], [700, 'normal'], [800, 'normal']]],
  ['Playfair Display',   'playfair-display',   [[600, 'normal'], [700, 'normal'], [400, 'italic'], [600, 'italic']]],
  ['JetBrains Mono',     'jetbrains-mono',     [[300, 'normal'], [400, 'normal'], [500, 'normal']]]
];
let css = '';
let copied = 0, missing = 0;
for (const [family, pkg, variants] of FONTS) {
  for (const [weight, style] of variants) {
    const file = `${pkg}-latin-${weight}-${style}.woff2`;
    const src = path.join(root, 'node_modules/@fontsource', pkg, 'files', file);
    if (!fs.existsSync(src)) { console.warn('font missing (system fallback will be used):', file); missing++; continue; }
    fs.copyFileSync(src, path.join(out, 'fonts', file));
    css += `@font-face{font-family:'${family}';font-style:${style};font-weight:${weight};font-display:swap;src:url(fonts/${file}) format('woff2');}\n`;
    copied++;
  }
}
fs.writeFileSync(path.join(out, 'fonts.css'), css);
console.log(`Web build OK — fonts copied: ${copied}, missing: ${missing}`);
