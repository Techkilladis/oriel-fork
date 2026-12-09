// Focus settings page: blocklist, whitelist, hard block toggle, overlay style.
// Owned by the focus module.

import { For, Show, createSignal } from 'solid-js'
import { cmd, state } from '../lib/store'
import { newTabStore, useNewTabRev } from '../themes/newTabInstance'

export const SUGGESTED_DISTRACTION_SITES = [
  { id: 'twitter', label: 'Twitter / X', patterns: ['*.twitter.com', '*.x.com'] },
  { id: 'reddit', label: 'Reddit', patterns: ['*.reddit.com'] },
  { id: 'youtube', label: 'YouTube', patterns: ['*.youtube.com'] },
  { id: 'facebook', label: 'Facebook', patterns: ['*.facebook.com'] },
  { id: 'tiktok', label: 'TikTok', patterns: ['*.tiktok.com'] },
  { id: 'instagram', label: 'Instagram', patterns: ['*.instagram.com'] },
] as const

export default function FocusPage() {
  const rev = useNewTabRev()
  const [blocklistText, setBlocklistText] = createSignal(newTabStore.getBlocklist().join('\n'))
  const [whitelistText, setWhitelistText] = createSignal(
    newTabStore.getWhitelist().map(e => `${e.type}:${e.pattern}`).join('\n'),
  )

  const blocklist = () => { rev(); return newTabStore.getBlocklist() }
  const hardBlockDefault = () => { rev(); return newTabStore.getHardBlockDefault() }
  const overlayStyle = () => { rev(); return newTabStore.getOverlayStyle() }
  const [sessionTabs, setSessionTabs] = createSignal<Set<string>>(new Set())
  const openExternalTabs = () => state.tabs.filter(t => t.url && !t.url.startsWith('oriel://'))

  async function toggleTabWhitelist(tabId: string): Promise<void> {
    const res = await cmd({ do: 'focus.whitelistTab', tabId }) as { whitelisted: boolean; tabs: string[] } | undefined
    if (res?.tabs) setSessionTabs(new Set(res.tabs))
  }

  function isSuggestedActive(patterns: readonly string[]): boolean {
    const current = new Set(blocklist().map(s => s.trim().toLowerCase()))
    return patterns.some(p => current.has(p.toLowerCase()))
  }

  function toggleSuggested(patterns: readonly string[]): void {
    const current = blocklist()
    const lowerSet = new Set(patterns.map(p => p.toLowerCase()))
    const active = current.some(s => lowerSet.has(s.trim().toLowerCase()))
    const next = active
      ? current.filter(s => !lowerSet.has(s.trim().toLowerCase()))
      : [...current, ...patterns.filter(p => !current.some(c => c.trim().toLowerCase() === p.toLowerCase()))]
    newTabStore.setBlocklist(next)
    setBlocklistText(next.join('\n'))
  }

  function saveBlocklist(): void {
    const lines = blocklistText().split('\n').map(l => l.trim()).filter(Boolean)
    newTabStore.setBlocklist(lines)
  }

  function saveWhitelist(): void {
    const entries: { type: 'domain' | 'tab'; pattern: string }[] = whitelistText()
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .map(line => {
        const idx = line.indexOf(':')
        if (idx === -1) return { type: 'domain' as const, pattern: line }
        const rawType = line.slice(0, idx).trim()
        const pattern = line.slice(idx + 1).trim()
        return { type: (rawType === 'tab' ? 'tab' : 'domain') as 'domain' | 'tab', pattern }
      })
      .filter(e => e.pattern.length > 0)
    newTabStore.setWhitelist(entries)
  }

  return (
    <div class="focus-page">
      <section class="st-group">
        <div class="st-group-head">Blocking</div>
        <div class="st-card" style={{ padding: '14px' }}>
          <p class="st-detail" style={{ 'margin-bottom': '8px' }}>
            Quick-toggle common distraction sites or enter domains below (one per line, supports *.example.com).
          </p>
          <div style={{ display: 'flex', 'flex-wrap': 'wrap', gap: '6px', 'margin-bottom': '10px' }}>
            <For each={SUGGESTED_DISTRACTION_SITES}>
              {site => {
                const active = () => isSuggestedActive(site.patterns)
                return (
                  <button
                    type="button"
                    class={`pill-st${active() ? ' filled' : ''}`}
                    aria-pressed={active()}
                    onClick={() => toggleSuggested(site.patterns)}
                  >
                    {site.label}
                  </button>
                )
              }}
            </For>
          </div>
          <textarea
            class="st-field"
            style={{ width: '100%', 'min-height': '100px', resize: 'vertical' }}
            value={blocklistText()}
            onInput={e => setBlocklistText(e.currentTarget.value)}
            placeholder={'example.com\n*.social.com'}
            rows={5}
          />
          <div style={{ 'margin-top': '8px' }}>
            <button type="button" class="st-btn" onClick={saveBlocklist}>Save Blocklist</button>
          </div>
        </div>
      </section>

      <section class="st-group">
        <div class="st-group-head">Whitelist</div>
        <div class="st-card" style={{ padding: '14px' }}>
          <p class="st-detail" style={{ 'margin-bottom': '8px' }}>
            Sites or tabs accessible during Hard Block (domain:example.com or tab:123).
          </p>
          <textarea
            class="st-field"
            style={{ width: '100%', 'min-height': '80px', resize: 'vertical' }}
            value={whitelistText()}
            onInput={e => setWhitelistText(e.currentTarget.value)}
            placeholder={'domain:github.com\ndomain:*.wikipedia.org'}
            rows={4}
          />
          <div style={{ 'margin-top': '8px' }}>
            <button type="button" class="st-btn" onClick={saveWhitelist}>Save Whitelist</button>
          </div>
          <Show when={openExternalTabs().length > 0}>
            <div style={{ 'margin-top': '12px', 'padding-top': '12px', 'border-top': '1px solid var(--border)' }}>
              <p class="st-detail" style={{ 'margin-bottom': '6px' }}>
                Exempt open tabs for this session only:
              </p>
              <div style={{ display: 'flex', 'flex-wrap': 'wrap', gap: '6px' }}>
                <For each={openExternalTabs()}>
                  {tab => {
                    const active = () => sessionTabs().has(tab.id)
                    return (
                      <button
                        type="button"
                        class={`pill-st${active() ? ' filled' : ''}`}
                        aria-pressed={active()}
                        onClick={() => void toggleTabWhitelist(tab.id)}
                      >
                        {tab.title || tab.url}
                      </button>
                    )
                  }}
                </For>
              </div>
            </div>
          </Show>
        </div>
      </section>

      <section class="st-group">
        <div class="st-group-head">Hard Block</div>
        <div class="st-card" style={{ padding: '14px', display: 'flex', 'flex-direction': 'column', gap: '12px' }}>
          <label style={{ display: 'flex', 'align-items': 'center', 'justify-content': 'space-between', gap: '12px' }}>
            <span class="st-title">Hard Block mode by default</span>
            <input
              type="checkbox"
              checked={hardBlockDefault()}
              onChange={e => newTabStore.setHardBlockDefault(e.currentTarget.checked)}
            />
          </label>
          <div style={{ display: 'flex', 'align-items': 'center', 'justify-content': 'space-between', gap: '12px' }}>
            <span class="st-title">Overlay style</span>
            <div style={{ display: 'flex', gap: '6px' }} role="group" aria-label="Hard block overlay style">
              <button
                type="button"
                class={`pill-st${overlayStyle() === 'dim' ? ' filled' : ''}`}
                aria-pressed={overlayStyle() === 'dim'}
                onClick={() => newTabStore.setOverlayStyle('dim')}
              >
                Dim overlay
              </button>
              <button
                type="button"
                class={`pill-st${overlayStyle() === 'placeholder' ? ' filled' : ''}`}
                aria-pressed={overlayStyle() === 'placeholder'}
                onClick={() => newTabStore.setOverlayStyle('placeholder')}
              >
                Placeholder card
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
