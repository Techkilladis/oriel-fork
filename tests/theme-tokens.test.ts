import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runChecks } from '../scripts/check-ui.mjs'
import { resolveLook, syncRootTheme } from '../src/ui/lib/theme.ts'

describe('Sunlit Study (Linen & Stone) Token Baseline & UI Guardrails', () => {
  const tokensCss = readFileSync(new URL('../src/shared/tokens.css', import.meta.url), 'utf8')

  it('defines DESIGN.md hairlines, concentric radii, layout metrics, fonts, easing, shadows, and Rain tokens', () => {
    assert.match(tokensCss, /--hairline:\s*rgba\(30,\s*36,\s*33,\s*0?\.09\)/)
    assert.match(tokensCss, /--radius-sm:\s*6px\b/)
    assert.match(tokensCss, /--radius-md:\s*8px\b/)
    assert.match(tokensCss, /--radius-lg:\s*12px\b/)
    assert.match(tokensCss, /--radius-xl:\s*14px\b/)
    assert.match(tokensCss, /--side-default:\s*240px\b/)
    assert.match(tokensCss, /--settings-column:\s*704px\b/)
    assert.match(tokensCss, /--settings-rail:\s*208px\b/)
    assert.match(tokensCss, /--ease-out:\s*cubic-bezier\(0\.22,\s*1,\s*0\.36,\s*1\)/)
    assert.match(tokensCss, /--font-ui:[^;]*Plus Jakarta Sans Variable/)
    assert.match(tokensCss, /--font-mono:[^;]*JetBrains Mono/)
    assert.match(tokensCss, /--shadow-sm:/)
    assert.match(tokensCss, /--shadow-md:/)
    assert.match(tokensCss, /--shadow-lg:/)
    assert.match(tokensCss, /--danger-text:/)
    assert.match(tokensCss, /--danger-wash:/)

    const rainMatch = tokensCss.match(/:root\[data-variant="rain"\]\s*\{([\s\S]*?)\n\}/)
    assert.ok(rainMatch, 'Missing :root[data-variant="rain"] token block')
    assert.match(rainMatch[1], /--ground:\s*#F2F4F1/i)
    assert.match(rainMatch[1], /--frame:\s*#E6EBE6/i)

    for (const palette of ['mist', 'cedar', 'vellum']) {
      assert.match(tokensCss, new RegExp(`:root\\[data-palette="${palette}"\\]`))
      assert.match(tokensCss, new RegExp(`:root\\[data-palette="${palette}"\\]\\[data-look="dark"\\]`))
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

    syncRootTheme('light', 'unknown-palette', root, raf)
    assert.equal(root.dataset.look, 'light')
    assert.equal(root.dataset.palette, 'linen')
    assert.equal(classes.has('theme-switching'), false)
    assert.equal(queued.length, 0)

    syncRootTheme('light', 'linen', root, raf)
    assert.equal(classes.has('theme-switching'), false)
    assert.equal(queued.length, 0)

    syncRootTheme('light', 'cedar', root, raf)
    assert.equal(root.dataset.palette, 'cedar')
    assert.equal(classes.has('theme-switching'), true)
    assert.equal(reflows, 1)
    assert.equal(queued.length, 1)
    queued.shift()!()
    assert.equal(classes.has('theme-switching'), false)

    syncRootTheme('dark', 'cedar', root, raf)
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
  it('replaces legacy neutral hexes, Inter Variable, and one-off alert colors with Linen & Stone / semantic tokens', () => {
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

    const legacyRe = /Inter Variable|#1C1C1C|#131313|#EDEDED|#171717|#4285F5|#5fd38d|#e3a008|#FF6B5A|rgb\(229 72 77|rgb\(237,\s*61,\s*54\)/i
    for (const file of legacyTargets) {
      const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
      assert.equal(legacyRe.test(src), false, `Found legacy color/font token in ${file}`)
    }

    const paintTs = readFileSync(new URL('../src/ui/themes/paint.ts', import.meta.url), 'utf8')
    assert.match(paintTs, /#151917/)
    assert.match(paintTs, /#F6F3EC/)

    const groundTs = readFileSync(new URL('../src/main/pages/ground.ts', import.meta.url), 'utf8')
    assert.match(groundTs, /DARK_GROUND\s*=\s*'#151917'/)
  })
})
