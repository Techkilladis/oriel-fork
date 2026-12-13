import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { dayOf } from '../src/ui/data/listUtils.ts'

const ROOT = process.cwd()
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8')

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const n = Number.parseInt(clean, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function parseRgba(val: string): [number, number, number, number] | null {
  if (/^#[0-9a-fA-F]{6}$/.test(val)) { const n = parseInt(val.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 1] }
  const m = val.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)/i)
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
}

function composite(fg: [number, number, number, number], bg: [number, number, number]): [number, number, number] {
  const a = fg[3]
  return [
    fg[0] * a + bg[0] * (1 - a),
    fg[1] * a + bg[1] * (1 - a),
    fg[2] * a + bg[2] * (1 - a),
  ]
}

function luminance([r, g, b]: [number, number, number]): number {
  const lin = [r, g, b].map(c => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
}

function contrastRatio(a: [number, number, number], b: [number, number, number]): number {
  const l1 = luminance(a)
  const l2 = luminance(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

describe('Downloads (Page, Float & Update Peek), History & Archived Tabs (#47)', () => {
  it('replaces rainbow .dl-tile badges and hardcoded hex status colors with 32px --frame monochrome icon boxes and semantic tokens', () => {
    const downloadsTsx = read('src/ui/settings/Downloads.tsx')
    const settingsCss = read('src/ui/settings/settings.css')

    // No rainbow tile hex colors in settings.css
    const legacyHexes = ['#8a5a00', '#1f5fbf', '#157a43', '#8a3fc0', '#b0306a', '#b3402b', '#f0c060', '#8ab8ff', '#7ed8a4', '#cfa2ff', '#ff9cc8', '#ffa08c']
    for (const hex of legacyHexes) {
      assert.equal(settingsCss.toLowerCase().includes(hex), false, `settings.css must not contain legacy rainbow hex ${hex}`)
    }
    assert.equal(settingsCss.includes('.dl-tile[data-kind='), false, 'settings.css must not style rainbow .dl-tile[data-kind=...] badges')

    // Downloads.tsx uses 32px --frame monochrome icon-box-32 with 1.5px-stroke SVG
    assert.match(downloadsTsx, /class="icon-box-32"/)
    assert.match(downloadsTsx, /stroke-width="1\.5"/)
    assert.equal(downloadsTsx.includes('class="dl-tile"'), false, 'Downloads.tsx must replace .dl-tile text badges with .icon-box-32')

    // Semantic tokens for progress, errors, and status
    assert.match(settingsCss, /\.dl-track\s+i\s*\{[^}]*background:\s*var\(--accent\)/)
    assert.match(settingsCss, /\.dl-track\.failed\s+i\s*\{[^}]*background:\s*var\(--danger(?:-text)?\)/)
    assert.match(settingsCss, /\.dl-error\s*\{[^}]*color:\s*var\(--danger-text\)/)
    assert.match(settingsCss, /\.fetch-done\s*\{[^}]*color:\s*var\(--safe\)/)
  })

  it('shares tabular-nums JetBrains Mono metrics, 4px --accent progress tracks, 28px action buttons, and 14px floating plate styling across DownloadsPage, DownloadsFloat, and UpdatePopup', () => {
    const downloadsTsx = read('src/ui/settings/Downloads.tsx')
    const settingsCss = read('src/ui/settings/settings.css')
    const updatePopupTsx = read('src/ui/settings/UpdatePopup.tsx')

    // 4px --accent progress track shared by DownloadsPage, DownloadsFloat, and UpdatePopup
    assert.match(settingsCss, /\.dl-track\s*\{[^}]*height:\s*4px/)
    assert.match(downloadsTsx, /class="dl-track"/)
    assert.match(updatePopupTsx, /class="dl-track"/)

    // tabular-nums in --font-mono for transfer metrics
    assert.match(settingsCss, /\.dl-state\s*\{[^}]*font-family:\s*var\(--font-mono\)[^}]*font-variant-numeric:\s*tabular-nums/)
    assert.match(settingsCss, /\.dl-pct\s*\{[^}]*font-family:\s*var\(--font-mono\)[^}]*font-variant-numeric:\s*tabular-nums/)
    assert.match(settingsCss, /\.dl-summary[^}]*font-family:\s*var\(--font-mono\)[^}]*font-variant-numeric:\s*tabular-nums/)
    assert.match(settingsCss, /\.up-progress-meta\s*\{[^}]*font-family:\s*var\(--font-mono\)[^}]*font-variant-numeric:\s*tabular-nums/)

    // 28px action buttons (.dl-act)
    assert.match(settingsCss, /\.dl-act\s*\{[^}]*width:\s*28px;\s*height:\s*28px/)
    assert.equal(settingsCss.includes('.dl-row.live .dl-act { width: 24px'), false, 'live row action buttons should be 28px, not 24px')

    // 14px floating plate styling on DownloadsFloat
    assert.match(settingsCss, /\.dlf\s*\{[^}]*background:\s*var\(--card-solid\)[^}]*border-radius:\s*var\(--radius-xl\)[^}]*box-shadow:\s*var\(--shadow-lg\)/)

    // DownloadsPage uses 56px header + 704px column + 44px search with / shortcut
    assert.match(downloadsTsx, /inner-header/)
    assert.match(downloadsTsx, /col-704/)
    assert.match(downloadsTsx, /compact-search/)
    assert.match(downloadsTsx, /attachSlashSearchFocus\(\(\) => huntEl\)/)
  })

  it('styles oriel://history and oriel://archive with 56px header, 44px unified :focus-within search (/ shortcut), 704px day-grouped 12px cards, and tabular-nums timestamps', () => {
    const historyTsx = read('src/ui/data/HistoryPage.tsx')
    const archiveTsx = read('src/ui/tabs/ArchivePage.tsx')
    const listUtilsTs = read('src/ui/data/listUtils.ts')
    const dataCss = read('src/ui/data/data.css')

    assert.match(listUtilsTs, /e\.key !== '\/'/, 'listUtils.ts must support / keyboard shortcut to focus search')
    const now = new Date(2026, 11, 8, 15, 0, 0)
    assert.equal(dayOf(new Date(2026, 11, 8, 9, 0, 0).getTime(), now), 'Today')
    assert.equal(dayOf(new Date(2026, 11, 7, 12, 0, 0).getTime(), now), 'Yesterday')
    assert.equal(dayOf(new Date(2026, 8, 27, 12, 0, 0).getTime(), now), '27 September')

    for (const [name, tsx] of [['HistoryPage.tsx', historyTsx], ['ArchivePage.tsx', archiveTsx]] as const) {
      assert.match(tsx, /class="inner-header"/, `${name} must use .inner-header`)
      assert.match(tsx, /class="count-chip"/, `${name} must render .count-chip in header`)
      assert.match(tsx, /class="col-704"/, `${name} must use .col-704 centered column`)
      assert.match(tsx, /class="compact-search"/, `${name} must use .compact-search 44px search field`)
      assert.match(tsx, /class="keycap">\/<\/span>/, `${name} must show / keycap hint`)
      assert.match(tsx, /attachSlashSearchFocus/, `${name} must attach / keyboard shortcut to focus search`)
      assert.match(tsx, /class="surface-card"/, `${name} must use .surface-card 12px cards`)
      assert.match(tsx, /class="icon-box-32"/, `${name} must use 32px .icon-box-32 row icon boxes`)
    }

    // CSS contract for 56px header, 44px search with :focus-within, 704px column, 12px cards, tabular-nums timestamps
    assert.match(dataCss, /\.inner-header\s*\{[^}]*min-height:\s*56px/)
    assert.match(dataCss, /\.inner-header h1\s*\{[^}]*font-size:\s*clamp\(24px,\s*2\.8vw,\s*28px\)/)
    assert.match(dataCss, /\.col-704\s*\{[^}]*max-width:\s*704px/)
    assert.match(dataCss, /\.compact-search\s*\{[^}]*height:\s*44px/)
    assert.match(dataCss, /\.compact-search:focus-within\s*\{[^}]*border-color:\s*var\(--accent\)/)
    assert.match(dataCss, /\.compact-search input:focus-visible\s*\{[^}]*outline:\s*none/)
    assert.match(dataCss, /\.surface-card\s*\{[^}]*background:\s*var\(--card-solid\)[^}]*border-radius:\s*var\(--radius-lg\)/)
    assert.match(dataCss, /\.hp-time\s*\{[^}]*font-family:\s*var\(--font-mono\)[^}]*font-variant-numeric:\s*tabular-nums/)
  })

  it('keeps row Remove buttons keyboard-reachable (:hover and :focus-within) with >= 4.5:1 hover contrast across all themes', () => {
    const dataCss = read('src/ui/data/data.css')
    const tokensCss = read('src/shared/tokens.css')

    // Must never hide Remove from pointer/keyboard interaction
    assert.doesNotMatch(dataCss, /\.hp-remove\s*\{[^}]*pointer-events:\s*none/, 'Remove button must not disable pointer-events')
    assert.match(dataCss, /\.hp-row:hover \.hp-remove,\s*\.hp-row:focus-within \.hp-remove,\s*\.hp-remove:focus-visible/)
    assert.match(dataCss, /color:\s*var\(--danger-text\)/)
    assert.match(dataCss, /background:\s*var\(--danger-wash\)/)

    // Verify --danger-text over --danger-wash composited on --card-solid meets >= 4.5:1 in all theme blocks
    const blocks = [...tokensCss.matchAll(/(:root(?:\[data-[^\]]+\])*)\s*\{([^}]+)\}/g)]
    let checked = 0
    for (const [, selector, body] of blocks) {
      const cardSolid = body.match(/--card-solid:\s*(#[0-9a-fA-F]{6})/)?.[1]
      const dangerText = body.match(/--danger-text:\s*(#[0-9a-fA-F]{6})/)?.[1]
      const dangerWash = body.match(/--danger-wash:\s*(#[0-9a-fA-F]{6}|rgba?\([^)]+\))/)?.[1]
      if (!cardSolid || !dangerText || !dangerWash) continue
      const washRgba = parseRgba(dangerWash)
      assert.ok(washRgba, `Invalid --danger-wash in ${selector}`)
      const hoverBg = composite(washRgba, parseHex(cardSolid))
      const ratio = contrastRatio(parseHex(dangerText), hoverBg)
      assert.ok(ratio >= 4.5, `${selector}: --danger-text over --danger-wash/--card-solid contrast ${ratio.toFixed(2)} < 4.5`)
      checked++
    }
    assert.ok(checked >= 2, 'Expected to check at least light and dark theme blocks')
  })

  it('requires an explicit two-step --danger confirmation before clearing history or archive', () => {
    const historyTsx = read('src/ui/data/HistoryPage.tsx')
    const archiveTsx = read('src/ui/tabs/ArchivePage.tsx')
    const dataCss = read('src/ui/data/data.css')

    // Two-step confirmation in HistoryPage
    assert.match(historyTsx, /btn-danger-outline/)
    assert.match(historyTsx, /btn-danger(?!-outline)/)
    assert.match(historyTsx, /Clear all browsing history\?/)

    // Two-step confirmation in ArchivePage
    assert.match(archiveTsx, /clearing\(\)/)
    assert.match(archiveTsx, /btn-danger-outline/)
    assert.match(archiveTsx, /btn-danger(?!-outline)/)
    assert.match(archiveTsx, /Clear all archived tabs\?/)

    // --danger button token styling in data.css
    assert.match(dataCss, /\.btn-danger\s*\{[^}]*background:\s*var\(--danger\)[^}]*color:\s*var\(--danger-ink\)/)
    assert.match(dataCss, /\.btn-danger-outline\s*\{[^}]*border-color:\s*var\(--danger\)[^}]*color:\s*var\(--danger-text\)/)
  })
})
