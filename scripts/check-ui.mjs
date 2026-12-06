// Mechanical UI guardrails for src/ui/: banned CSS patterns and stale brand strings.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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
  {
    name: 'no-apple-blue',
    re: /#007aff\b|rgb\(\s*0\s*,\s*122\s*,\s*255\s*\)|rgb\(\s*10\s*,\s*132\s*,\s*255\s*\)/i,
    msg: 'Use `var(--accent)` instead of hardcoded Apple blue.',
  },
];

const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/\/\/.*$/gm, '');

const failures = [];

for (const file of walk('src/ui')) {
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
      const withoutProtocol = lines[i].replace(/oriel:\/\//gi, '');
      if (/['"`>][^'"`<]*\bOriel\b/.test(withoutProtocol)) {
        failures.push(`${file}:${i + 1} [no-stale-brand] Replace visible "Oriel" brand copy with "Pane".`);
      }
    }
  }
}

if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
