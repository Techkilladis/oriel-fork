import { createSignal } from 'solid-js'
import { cmd, state } from '../lib/store'
import { CANOPY_PREF_KEYS, createNewTabStore } from './newTabStore'

const [rev, setRev] = createSignal(0)

// Migrate any legacy localStorage Canopy settings once into state.prefs if unset.
function readPrefWithLegacy<T>(key: string): T | undefined {
  const fromPrefs = state.prefs?.[key] as T | undefined
  if (fromPrefs !== undefined) return fromPrefs
  if (typeof localStorage !== 'undefined') {
    try {
      const legacy = localStorage.getItem(key)
      if (legacy !== null) {
        if (key === CANOPY_PREF_KEYS.use24h || key === CANOPY_PREF_KEYS.focusAnchor) {
          return (legacy !== 'false') as unknown as T
        }
        return legacy as unknown as T
      }
    } catch { /* ignore */ }
  }
  return undefined
}

export const newTabStore = createNewTabStore({
  prefs: {
    get: readPrefWithLegacy,
    set: (key, value) => {
      void cmd({ do: 'prefs.set', key, value })
    },
  },
  onChange: () => setRev(r => r + 1),
  onFocusActiveChange: (active, resetBypass) => {
    void cmd({
      do: 'focus.setActive',
      active,
      ...(resetBypass ? { resetBypass: true } : {}),
      hardBlock: newTabStore.getHardBlockEnabled(),
    })
  },
  onHardBlockChange: enabled => {
    void cmd({ do: 'focus.setHardBlock', enabled })
  },
})

export const useNewTabRev = () => rev
