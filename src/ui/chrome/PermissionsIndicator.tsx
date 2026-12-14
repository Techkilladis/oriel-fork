// Site permissions indicator: a shield icon in the chrome-end that toggles a
// translucent popover showing the current site's permissions with dropdown
// selectors (Allow / Block / Ask). Only permissions the site has asked for
// are shown. Owned by the permissions indicator feature.

import { createEffect, For, on, onCleanup, Show } from 'solid-js'
import { state, setState, cmd, activeTab } from '../lib/store'
import type { PermissionKind } from '../../shared/modules/settings'

/** Permission kinds the backend tracks, in display order. */
const listedKinds: PermissionKind[] = ['camera', 'microphone', 'location', 'notifications']

/** Saved answers are kept by origin (https://meet.google.com), not by the
 * tab's registrable domain (tab.site). */
function originOf(url: string | undefined): string {
  if (!url || !/^https?:/i.test(url)) return ''
  try { return new URL(url).origin } catch { return '' }
}

const currentOrigin = () => originOf(activeTab()?.url)
const sitePerms = () => {
  const origin = currentOrigin()
  return origin ? state.settings?.permissions?.saved?.[origin] : undefined
}

/** Whether any site has at least one non-'ask' saved permission. */
function hasPermissions(): boolean {
  const saved = state.settings?.permissions?.saved
  if (!saved) return false
  return Object.values(saved).some(kinds => Object.values(kinds).some(v => v !== 'ask'))
}

/** Whether the current tab's site has any saved non-'ask' permission. */
const currentHas = () => Object.values(sitePerms() ?? {}).some(v => v !== 'ask')

const close = () => setState('permissionsPopover', false)

export function PermissionsIndicator() {
  // Close on navigation or tab switch, not on opening.
  createEffect(on(() => activeTab()?.url, close, { defer: true }))

  // Close on a click anywhere else in the window's interface, or Escape.
  createEffect(() => {
    if (!state.permissionsPopover) return
    const down = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.('.permissions-indicator')) close() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key, true)
    onCleanup(() => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key, true)
    })
  })

  return (
    <Show when={hasPermissions()}>
      <div
        class="permissions-indicator"
        classList={{ active: currentHas() }}
      >
        <button
          type="button"
          class="permissions-trigger"
          onClick={() => setState('permissionsPopover', !state.permissionsPopover)}
          title="Site permissions"
          aria-label="Site permissions"
          aria-expanded={state.permissionsPopover}
        >
          <svg width="14" height="16" viewBox="0 0 14 19" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M7 1L1 3.5V7.5C1 12.19 4.05 16.5 7 17.5C9.95 16.5 13 12.19 13 7.5V3.5L7 1Z"
              stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M5 8L6.5 9.5L9 6.5"
              stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
        <PermissionsPopover />
      </div>
    </Show>
  )
}

// --- Popover ---

function PermissionsPopover() {
  const titles = () => state.settings?.permissions?.titles

  function handlePermissionChange(kind: PermissionKind, value: string) {
    const origin = currentOrigin()
    if (!origin) return
    const boolValue = value === 'allow' ? true : value === 'refuse' ? false : null
    void cmd({ do: 'permission.set', origin, kind, value: boolValue })
  }

  return (
    <Show when={state.permissionsPopover}>
      {/* Clicks inside don't reach the indicator's toggle. */}
      <div class="permissions-popover" onClick={e => e.stopPropagation()}>
        <div class="permissions-popover-header">
          <span class="permissions-popover-site">
            {currentOrigin().replace(/^https?:\/\//, '') || 'No site selected'}
          </span>
        </div>
        <div class="permissions-popover-list">
          <For each={listedKinds}>
            {kind => (
              <Show when={sitePerms()?.[kind]}>
                {value => (
                  <div class="permissions-popover-row" data-key={kind}>
                    <span class="permissions-popover-label">{titles()?.[kind] ?? kind}</span>
                    <select
                      class="permissions-popover-select"
                      value={value()}
                      onChange={e => handlePermissionChange(kind, e.currentTarget.value)}
                    >
                      <option value="allow">Allow</option>
                      <option value="refuse">Block</option>
                      <option value="ask">Ask</option>
                    </select>
                  </div>
                )}
              </Show>
            )}
          </For>
          <Show when={!sitePerms() || Object.keys(sitePerms()!).length === 0}>
            <div class="permissions-popover-empty">No permissions set for this site</div>
          </Show>
          <Show when={activeTab()?.shy}>
            <div class="permissions-popover-private">Permissions aren't saved in private tabs.</div>
          </Show>
        </div>
      </div>
    </Show>
  )
}
