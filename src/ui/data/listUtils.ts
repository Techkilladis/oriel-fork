export const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const plainDateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' })

/** Group timestamp into 'Today', 'Yesterday', or a formatted day label. */
export function dayOf(ms: number, now = new Date()): string {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  if (ms >= start) return 'Today'
  if (ms >= start - 86_400_000) return 'Yesterday'
  return plainDateFormat.format(new Date(ms))
}

/** Focus and select the search input when pressing '/' outside editable controls. */
export function attachSlashSearchFocus(getInput: () => HTMLInputElement | undefined): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return
    e.preventDefault()
    const el = getInput()
    el?.focus()
    el?.select()
  }
  window.addEventListener('keydown', onKey)
  return () => window.removeEventListener('keydown', onKey)
}
