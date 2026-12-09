// Focus settings page: blocklist, whitelist, hard block toggle, overlay style.
// Owned by the focus module.

import { createSignal } from 'solid-js'
import { newTabStore, useNewTabRev } from '../themes/newTabInstance'

export default function FocusPage() {
  const rev = useNewTabRev()
  const [blocklistText, setBlocklistText] = createSignal(newTabStore.getBlocklist().join('\n'))
  const [whitelistText, setWhitelistText] = createSignal(
    newTabStore.getWhitelist().map(e => `${e.type}:${e.pattern}`).join('\n'),
  )

  const hardBlockDefault = () => { rev(); return newTabStore.getHardBlockDefault() }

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
            Enter domains to block during focus sessions (one per line, supports *.example.com).
          </p>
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
        </div>
      </section>

      <section class="st-group">
        <div class="st-group-head">Hard Block</div>
        <div class="st-card" style={{ padding: '14px' }}>
          <label style={{ display: 'flex', 'align-items': 'center', 'justify-content': 'space-between', gap: '12px' }}>
            <span class="st-title">Hard Block mode by default</span>
            <input
              type="checkbox"
              checked={hardBlockDefault()}
              onChange={e => newTabStore.setHardBlockDefault(e.currentTarget.checked)}
            />
          </label>
        </div>
      </section>
    </div>
  )
}
