// Mechanical UI guardrails for src/shared/tokens.css and src/ui/:
// banned CSS patterns, stale brand strings, required a11y media guards, and WCAG contrast.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const walk = (dir) => {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
};

const cssRules = [
  { name: 'no-transition-all', re: /transition\s*:[^;]*\ball\b/i, msg: 'Avoid `transition: all`; animate specific properties.' },
  { name: 'no-ease-in', re: /(?<![a-z-])ease-in(?!-out)\b/i, msg: 'Avoid `ease-in`; use `var(--ease-out)` or `ease-out`.' },
  { name: 'no-scale-zero', re: /scale\(\s*0\s*\)/i, msg: 'Avoid `scale(0)` entrances; use subtle scale (e.g. `0.97`) + opacity.' },
  {
    name: 'no-apple-blue',
    re: /#007aff\b|rgb\(\s*0\s*,\s*122\s*,\s*255\s*\)|rgb\(\s*10\s*,\s*132\s*,\s*255\s*\)/i,
    msg: 'Use `var(--accent)` instead of hardcoded Apple blue.',
  },
  {
    name: 'no-legacy-vellum-shadow',
    re: /rgba\(\s*20\s*,\s*33\s*,\s*61\s*,/i,
    msg: 'Use neutral shadow tokens (`--shadow-sm` / `--shadow-md` / `--shadow-lg`) or `rgb(var(--ink-rgb) / ...)` instead of hardcoded Vellum rgba.',
  },
  {
    name: 'no-legacy-linen',
    re: /#(F6F3EC|ECE7DD|FCFBF7|1E2421|3F5E46|151917|1B201E|222926|EEECE5|84A98C)\b|rgba?\(\s*(30,\s*36,\s*33|238,\s*236,\s*229|63,\s*94,\s*70)\s*,/i,
    msg: 'Retired Linen & Stone colour: use the Obsidian tokens (var(--frame), var(--ground), var(--card), var(--ink), var(--accent)…).',
  },
  {
    name: 'no-legacy-fonts',
    re: /Plus Jakarta Sans|JetBrains Mono/i,
    msg: 'Use var(--font-ui) (Inter) or var(--font-mono) (Roboto Mono).',
  },
];

const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/\/\/.*$/gm, '');

const srgb = (c) => {
  const n = c / 255;
  return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
};

const parseHex = (hex) => {
  const clean = hex.trim().slice(1);
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const luminance = ([r, g, b]) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);

const contrastRatio = (a, b) => {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
};

const parseRgba = (expr) => {
  const m = expr.match(/rgba?\(\s*(\d+)\s*[,\s]\s*(\d+)\s*[,\s]\s*(\d+)\s*(?:[,/]\s*([0-9.]+))?\s*\)/i);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1];
};

const compositeOver = (fg, alpha, bg) => [
  Math.round(fg[0] * alpha + bg[0] * (1 - alpha)),
  Math.round(fg[1] * alpha + bg[1] * (1 - alpha)),
  Math.round(fg[2] * alpha + bg[2] * (1 - alpha)),
];

const readVars = (body) => {
  const vars = {};
  for (const m of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    vars[m[1]] = m[2].trim();
  }
  return vars;
};

function checkTokensContract(failures) {
  const file = 'src/shared/tokens.css';
  const tokensCss = readFileSync(file, 'utf8');

  const requiredGuards = [
    ['prefers-reduced-motion: reduce', /@media\s*\(prefers-reduced-motion:\s*reduce\)/],
    ['prefers-reduced-transparency: reduce', /@media\s*\(prefers-reduced-transparency:\s*reduce\)/],
    ['forced-colors: active', /@media\s*\(forced-colors:\s*active\)/],
  ];
  for (const [label, re] of requiredGuards) {
    if (!re.test(tokensCss)) {
      failures.push(`${file} [missing-a11y-guard] Missing required @media (${label}) block.`);
    }
  }

  const extractBlock = (re, name) => {
    const m = tokensCss.match(re);
    if (!m) {
      failures.push(`${file} [missing-token-block] Missing token block for ${name}.`);
      return '';
    }
    return m[1];
  };

  const baseLight = readVars(extractBlock(/:root\s*\{([\s\S]*?)\n\}/, 'light'));
  const baseDark = { ...baseLight, ...readVars(extractBlock(/:root\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/, 'obsidian')) };

  const scenarios = [
    { name: 'light', vars: baseLight },
    { name: 'obsidian', vars: baseDark },
    { name: 'graphite', vars: { ...baseDark, ...readVars(extractBlock(/:root\[data-palette="graphite"\]\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/, 'graphite')) } },
  ];

  for (const { name, vars } of scenarios) {
    if (!vars['--ground'] || !vars['--frame'] || !vars['--ground-elevated']) continue;
    const surfaces = [
      ['ground', parseHex(vars['--ground'])],
      ['card', parseHex(vars['--ground-elevated'])],
      ['frame', parseHex(vars['--frame'])],
      ['raised', parseHex(vars['--raised'] ?? vars['--ground-elevated'])],
      ['raised-hover', parseHex(vars['--raised-hover'] ?? vars['--ground-elevated'])],
    ];
    const dim = parseHex(vars['--dim'] ?? vars['--muted']);
    const ink = parseHex(vars['--ink']);
    const secondary = parseHex(vars['--secondary'] ?? vars['--muted']);
    const muted = parseHex(vars['--muted']);
    const accent = parseHex(vars['--accent']);
    const accentText = parseHex(vars['--accent-text']);
    const accentInk = parseHex(vars['--accent-ink']);
    const danger = parseHex(vars['--danger']);
    const dangerText = parseHex(vars['--danger-text']);
    const dangerInk = parseHex(vars['--danger-ink']);
    const washRaw = vars['--danger-wash'] ?? '';
    const dangerWash = washRaw.startsWith('#') ? [...parseHex(washRaw), 1] : parseRgba(washRaw);

    for (const [surfaceName, surface] of surfaces) {
      for (const [tokName, fg] of [['--ink', ink], ['--secondary', secondary], ['--muted', muted], ['--dim', dim], ['--accent-text', accentText], ['--danger-text', dangerText]]) {
        if (contrastRatio(fg, surface) < 4.5) {
          failures.push(`${file} [wcag-text-contrast] ${name} ${tokName} on --${surfaceName} is below 4.5:1.`);
        }
      }
      if (dangerWash) {
        const hoverBg = compositeOver([dangerWash[0], dangerWash[1], dangerWash[2]], dangerWash[3], surface);
        if (contrastRatio(dangerText, hoverBg) < 4.5) {
          failures.push(`${file} [wcag-danger-hover] ${name} --danger-text on --danger-wash over --${surfaceName} is below 4.5:1.`);
        }
      } else {
        failures.push(`${file} [missing-danger-wash] ${name} missing --danger-wash.`);
      }
      if (contrastRatio(accent, surface) < 3.0) {
        failures.push(`${file} [wcag-ui-contrast] ${name} --accent on --${surfaceName} is below 3.0:1.`);
      }
      if (contrastRatio(danger, surface) < 3.0) {
        failures.push(`${file} [wcag-ui-contrast] ${name} --danger on --${surfaceName} is below 3.0:1.`);
      }
    }

    if (contrastRatio(accentInk, accent) < 4.5) {
      failures.push(`${file} [wcag-text-contrast] ${name} --accent-ink on --accent is below 4.5:1.`);
    }
    if (contrastRatio(dangerInk, danger) < 4.5) {
      failures.push(`${file} [wcag-text-contrast] ${name} --danger-ink on --danger is below 4.5:1.`);
    }
  }
}

export function runChecks() {
  const failures = [];
  const files = ['src/shared/tokens.css', ...walk('src/ui')];

  for (const file of files) {
    const raw = readFileSync(file, 'utf8');
    if (file.endsWith('.css')) {
      const lines = raw.split('\n');
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].replace(/\/\*.*?\*\//g, '');
        for (const rule of cssRules) {
          if (rule.re.test(line)) failures.push(`${file}:${i + 1} [${rule.name}] ${rule.msg}`);
        }
      }
    } else if (file.endsWith('.tsx')) {
      const rawLines = raw.split('\n');
      const lines = stripComments(raw).split('\n');
      for (let i = 0; i < lines.length; i++) {
        // Ignore internal protocol/setting identifiers and explicit check-ui-ignore lines.
        if (rawLines[i].includes('check-ui-ignore')) continue;
        for (const rule of cssRules.filter(r => r.name.startsWith('no-legacy-'))) {
          if (rule.re.test(lines[i])) failures.push(`${file}:${i + 1} [${rule.name}] ${rule.msg}`);
        }
        const withoutProtocol = lines[i].replace(/oriel:\/\//gi, '');
        if (/['"`>][^'"`<]*\bOriel\b/.test(withoutProtocol)) {
          failures.push(`${file}:${i + 1} [no-stale-brand] Replace visible "Oriel" brand copy with "Pane".`);
        }
      }
    }
  }

  checkTokensContract(failures);
  return failures;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const failures = runChecks();
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exit(1);
  }
}
