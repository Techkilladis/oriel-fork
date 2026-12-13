import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runChecks } from '../scripts/check-ui.mjs'
import { resolveLook, syncRootTheme } from '../src/ui/lib/theme.ts'

describe('Obsidian Token Baseline & UI Guardrails', () => {
  const tokensCss = readFileSync(new URL('../src/shared/tokens.css', import.meta.url), 'utf8')
  const block = (re: RegExp) => {
    const m = tokensCss.match(re)
    assert.ok(m, `missing token block ${re}`)
    return m[1]
  }

  it('defines the Obsidian, Graphite and Light looks with DESIGN.md radii, metrics, fonts and easing', () => {
    const obsidian = block(/:root\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/)
    assert.match(obsidian, /--frame:\s*#030003/i)
    assert.match(obsidian, /--ground:\s*#080608/i)
    assert.match(obsidian, /--card-solid:\s*#101010/i)
    assert.match(obsidian, /--raised:\s*#111111/i)
    assert.match(obsidian, /--hairline:\s*#242124/i)
    assert.match(obsidian, /--card-edge:\s*#252125/i)
    assert.match(obsidian, /--accent:\s*#2F6DF6/i)
    assert.match(obsidian, /--focus:\s*#31C48D/i)
    block(/:root\[data-palette="graphite"\]\[data-look="dark"\]\s*\{([\s\S]*?)\n\}/)
    assert.match(tokensCss, /--radius-lg:\s*12px\b/)
    assert.match(tokensCss, /--radius-xl:\s*18px\b/)
    assert.match(tokensCss, /--side-default:\s*260px\b/)
    assert.match(tokensCss, /--settings-column:\s*640px\b/)
    assert.match(tokensCss, /--settings-rail:\s*220px\b/)
    assert.match(tokensCss, /--card-bar:\s*48px\b/)
    assert.match(tokensCss, /--ease-out:\s*cubic-bezier\(0\.22,\s*1,\s*0\.36,\s*1\)/)
    assert.match(tokensCss, /--font-ui:[^;]*Inter Variable/)
    assert.match(tokensCss, /--font-mono:[^;]*Roboto Mono/)
    assert.match(tokensCss, /--shadow-lg:/)
    assert.match(tokensCss, /--danger-text:/)
    assert.match(tokensCss, /--danger-wash:/)
    for (const palette of ['linen', 'mist', 'cedar', 'vellum']) {
      assert.doesNotMatch(tokensCss, new RegExp(`data-palette="${palette}"`))
    }
  })

  it('passes check-ui.mjs WCAG contrast, a11y media guards, and zero banned CSS/brand patterns', () => {
    assert.deepEqual(runChecks(), [])
  })
})

describe('Root Theme Sync (chrome, overlay, and oriel:// page roots)', () => {
  it('resolves light/dark/system look and toggles .theme-switching for 1 frame on change', () => {
    assert.equal(resolveLook('light', true), 'light')
    assert.equal(resolveLook('dark', false), 'dark')
    assert.equal(resolveLook('system', true), 'dark')
    assert.equal(resolveLook('system', false), 'light')
    assert.equal(resolveLook(undefined, true), 'dark')

    const classes = new Set<string>()
    let reflows = 0
    const queued: (() => void)[] = []
    const root = {
      dataset: {} as Record<string, string>,
      classList: {
        add: (c: string) => classes.add(c),
        remove: (c: string) => classes.delete(c),
      },
      get offsetHeight() {
        reflows++
        return 0
      },
    }
    const raf = (cb: () => void) => { queued.push(cb) }

    // Retired palettes (linen, cedar…) fall back to Obsidian.
    syncRootTheme('light', 'cedar', root, raf)
    assert.equal(root.dataset.look, 'light')
    assert.equal(root.dataset.palette, 'obsidian')
    assert.equal(classes.has('theme-switching'), false)
    assert.equal(queued.length, 0)

    syncRootTheme('light', 'obsidian', root, raf)
    assert.equal(classes.has('theme-switching'), false)
    assert.equal(queued.length, 0)

    syncRootTheme('light', 'graphite', root, raf)
    assert.equal(root.dataset.palette, 'graphite')
    assert.equal(classes.has('theme-switching'), true)
    assert.equal(reflows, 1)
    assert.equal(queued.length, 1)
    queued.shift()!()
    assert.equal(classes.has('theme-switching'), false)

    syncRootTheme('dark', 'graphite', root, raf)
    assert.equal(root.dataset.look, 'dark')
    assert.equal(classes.has('theme-switching'), true)
    assert.equal(reflows, 2)
    queued.shift()!()
    assert.equal(classes.has('theme-switching'), false)
  })

  it('wires oriel:// page roots, preload, and main internal IPC for live look and palette updates', () => {
    const pageTsx = readFileSync(new URL('../src/ui/page.tsx', import.meta.url), 'utf8')
    const preloadTs = readFileSync(new URL('../src/preload/page/internal.ts', import.meta.url), 'utf8')
    const internalTs = readFileSync(new URL('../src/main/settings/internal.ts', import.meta.url), 'utf8')

    assert.match(pageTsx, /syncRootTheme/)
    assert.match(pageTsx, /resolveLook/)
    assert.match(pageTsx, /window\.oriel\??\.on/)
    assert.match(preloadTs, /oriel:theme/)
    assert.match(internalTs, /oriel:theme/)
    assert.match(internalTs, /tellPages\(\s*'theme'/)
  })
})

describe('Legacy Color & Font Cleanup Contract', () => {
  it('replaces legacy neutral hexes, retired fonts, and one-off alert colors with Obsidian / semantic tokens', () => {
    const legacyTargets = [
      'src/ui/app.css',
      'src/ui/settings/settings.css',
      'src/ui/settings/pictures.tsx',
      'src/ui/themes/paint.ts',
      'src/ui/tabbar/TabBar.tsx',
      'src/ui/tabs/AskPanel.tsx',
      'src/ui/sidebar/sidebar.css',
      'src/ui/data/data.css',
      'src/ui/extensions/parts.tsx',
      'src/main/pages/ground.ts',
      'src/main/window/frame.ts',
      'src/main/pages/devmode.ts',
      'src/main/tabs/pagelinks.ts',
      'src/main/tabs/sitepanel.ts',
      'src/preload/page/reader.ts',
    ]

    const legacyRe = /Plus Jakarta Sans|JetBrains Mono|#F6F3EC|#ECE7DD|#3F5E46|#151917|#1B201E|#1C1C1C|#131313|#EDEDED|#4285F5|#5fd38d|#e3a008|#FF6B5A|rgb\(237,\s*61,\s*54\)/i
    for (const file of legacyTargets) {
      const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
      assert.equal(legacyRe.test(src), false, `Found legacy color/font token in ${file}`)
    }

    const groundTs = readFileSync(new URL('../src/main/pages/ground.ts', import.meta.url), 'utf8')
    assert.match(groundTs, /DARK_GROUND\s*=\s*'#080608'/)
  })
})
