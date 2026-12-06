import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

const prototypePath = resolve(import.meta.dirname, '../prototype/color-prototype.html');

describe('Vellum accent color prototype', () => {
  it('is a self-contained static HTML file with all 5 candidate palettes and 4 screens', () => {
    const html = readFileSync(prototypePath, 'utf8');

    // Self-contained: no external scripts or stylesheets
    assert.doesNotMatch(html, /<script[^>]+src=/i);
    assert.doesNotMatch(html, /<link[^>]+rel=["']stylesheet["']/i);

    // 5 candidate accent palettes
    const palettes = [
      ['Deep Navy Ink', '#14213D'],
      ['Burnt Terracotta', '#C2410C'],
      ['Forest Pine', '#15803D'],
      ['Warm Brass', '#B45309'],
      ['Slate Teal', '#0F766E'],
    ] as const;

    for (const [name, hex] of palettes) {
      assert.ok(html.includes(name), `Missing palette name: ${name}`);
      assert.ok(html.toUpperCase().includes(hex), `Missing palette hex: ${hex}`);
    }

    // 4 representative screens
    assert.match(html, /New Tab/i);
    assert.match(html, /Browser Chrome/i);
    assert.match(html, /Settings/i);
    assert.match(html, /Update\s*\/?\s*Downloads|Downloading update/i);

    // Token role & contrast labels
    assert.ok(html.includes('--accent'));
    assert.ok(html.includes('--accent-text'));
    assert.ok(html.includes('--accent-ink'));
    assert.match(html, /contrast/i);
  });
});
