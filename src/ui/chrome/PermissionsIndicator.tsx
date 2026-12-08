// Site permissions indicator: a shield icon in the chrome-end that toggles a
// translucent popover showing the current site's permissions with dropdown
// selectors (Allow / Block / Ask). Only permissions the site has asked for
// are shown. Owned by the permissions indicator feature.

import { createEffect, Show } from 'solid-js'
import { state, setState, cmd, activeTab } from '../lib/store'
import type { PermissionKind } from '../../shared/modules/settings'

/** Permission kinds the backend tracks, in display order. */
const listedKinds: PermissionKind[] = ['camera', 'microphone', 'location', 'notifications']

/** Whether any site has at least one non-'ask' saved permission. */
function hasPermissions(): boolean {
  const saved = state.settings?.permissions?.saved
  if (!saved) return false
  for (const origin of Object.keys(saved)) {
    const kinds = saved[origin]
    for (const v of Object.values(kinds)) {
      if (v !== 'ask') return true
    }
  }
  return false
}

/** Whether the current tab has any saved non-'ask' permission. */
function currentSiteHasPermissions(): boolean | undefined {
  const tab = activeTab()
  const site = tab?.site ?? ''
  if (!site) return undefined
  const saved = state.settings?.permissions?.saved
  if (!saved || !saved[site]) return undefined
  for (const v of Object.values(saved[site])) {
    if (v !== 'ask') return true
  }
  return false
}

export function PermissionsIndicator() {
  const visible = () => hasPermissions()
  const currentHas = () => currentSiteHasPermissions()

  function toggle() {
    setState('permissionsPopover', !state.permissionsPopover)
  }

  // Close popover on tab URL change (navigation).
  createEffect(() => {
    const url = activeTab()?.url
    if (url && state.permissionsPopover) {
      setState('permissionsPopover', false)
    }
  })

  return (
    <Show when={visible()}>
      <div
        class="permissions-indicator"
        classList={{ active: currentHas() }}
        onClick={toggle}
        title="Site permissions"
      >
        <svg width="14" height="16" viewBox="0 0 14 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M7 1L1 3.5V7.5C1 12.19 4.05 16.5 7 17.5C9.95 16.5 13 12.19 13 7.5V3.5L7 1Z"
            stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M5 8L6.5 9.5L9 6.5"
            stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <PermissionsPopover />
      </div>
    </Show>
  )
}

// --- Popover ---

function PermissionsPopover() {
  const show = () => state.permissionsPopover
  const perms = state.settings?.permissions
  const tab = activeTab()
  const site = tab?.site ?? ''
  const sitePerms = site ? perms?.saved?.[site] : undefined
  const titles = perms?.titles

  function handlePermissionChange(kind: PermissionKind, value: string) {
    if (!site) return
    const boolValue = value === 'allow' ? true : value === 'refuse' ? false : null
    cmd({
      do: 'permission.set',
      origin: site,
      kind,
      value: boolValue
    })
  }

  // Close on outside click.
  function handleOutsideClick(e: MouseEvent) {
    const el = (e.target as HTMLElement).closest('.permissions-indicator')
    if (!el) setState('permissionsPopover', false)
  }

  return (
    <Show when={show()}>
      <div class="permissions-popover" onClick={handleOutsideClick}>
        <div class="permissions-popover-header">
          <span class="permissions-popover-site">
            {site || 'No site selected'}
          </span>
        </div>
        <div class="permissions-popover-list">
          {listedKinds.map(kind => {
            const value = sitePerms?.[kind]
            if (!value) return null
            return (
              <div class="permissions-popover-row" data-key={kind}>
                <span class="permissions-popover-label">{titles?.[kind] ?? kind}</span>
                <select
                  class="permissions-popover-select"
                  value={value}
                  onClick={e => e.stopPropagation()}
                  onChange={e => handlePermissionChange(kind, e.target.value)}
                >
                  <option value="allow">Allow</option>
                  <option value="refuse">Block</option>
                  <option value="ask">Ask</option>
                </select>
              </div>
            )
          })}
          <Show when={!sitePerms || Object.keys(sitePerms).length === 0}>
            <div class="permissions-popover-empty">No permissions set for this site</div>
          </Show>
          <Show when={tab?.shy}>
            <div class="permissions-popover-private">Permissions aren't saved in private tabs.</div>
          </Show>
        </div>
      </div>
    </Show>
  )
}
