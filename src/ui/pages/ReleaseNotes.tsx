// oriel://release-notes, "What's New": every version's notes, newest first
// (WhatsNew.swift:860-919, studio/02 §8.6), read from the repository's
// GitHub Releases. Opened once after an update, and from Settings › About.

import { createResource, createSignal, For, onCleanup, Show } from 'solid-js'
import { brand } from '../../shared/brand'
import { call, onUpdate } from '../settings/bridge'
import { Nothing } from '../settings/controls'

interface Release { version: string; name: string; date: string; body: string }
type Line = { kind: 'section' | 'item' | 'text'; text: string }

/** Markdown as the notes are written: headings, bullets, lines. */
export function lines(body: string): Line[] {
  const clean = (s: string) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim()
  return body.split(/\r?\n/).map(l => l.trimEnd()).filter(l => l.trim()).map((l): Line => {
    if (/^\s*#{1,6}\s/.test(l)) return { kind: 'section', text: clean(l.replace(/^\s*#+\s*/, '')) }
    if (/^\s*[-*+]\s/.test(l)) return { kind: 'item', text: clean(l.replace(/^\s*[-*+]\s+/, '')) }
    return { kind: 'text', text: clean(l) }
  })
}

const day = (iso: string) => { try { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) } catch { return '' } }

const isRedundantTitle = (name: string, version: string) => {
  const trimmed = name.trim().replace(/^v/, '')
  return !trimmed || trimmed === version || trimmed === `${brand.name} ${version}` || trimmed === `Oriel ${version}` // check-ui-ignore
}

function rangeFromSearch(search: string): { after?: string; to?: string } {
  const params = new URLSearchParams(search)
  const after = params.get('after')?.trim() || undefined
  const to = params.get('to')?.trim() || undefined
  return { after, to }
}

export function ReleaseNotesPage() {
  document.title = "What's New"
  const [range, setRange] = createSignal(rangeFromSearch(location.search))
  onCleanup(onUpdate('go', v => {
    try { setRange(rangeFromSearch(new URL(String(v)).search)) } catch {}
  }))
  const [data] = createResource(range, r => call<{ list: Release[]; error: string | null }>({ do: 'update.notes', ...r }))
  return (
    <div class="pg-shell">
      <header class="pg-header">
        <div class="pg-header-inner">
          <div class="pg-header-left">
            <h1>What's New</h1>
            <Show when={data()?.list.length}>
              <span class="pg-count">{data()!.list.length}</span>
            </Show>
          </div>
        </div>
      </header>

      <div class="pg-scroll">
        <div class="pg-col">
          <Show when={data()}>{d => (
            <Show when={d().list.length} fallback={
              <div class="pg-card">
                <Nothing text={d().error ?? 'No notes yet.'} />
              </div>
            }>
              <div class="rn">
                <For each={d().list}>{r => {
                  const parsedLines = lines(r.body)
                  return (
                    <section class="pg-card rn-version" data-version={r.version}>
                      <div class="rn-head">
                        <span class="rn-name">{brand.name} {r.version}</span>
                        <span class="rn-date">{day(r.date)}</span>
                      </div>
                      <Show when={!isRedundantTitle(r.name, r.version)}><div class="rn-title">{r.name}</div></Show>
                      <Show when={parsedLines.length} fallback={<div class="rn-section">No release notes for this version.</div>}>
                        <For each={parsedLines}>{l => (
                          l.kind === 'section' ? <div class="rn-section">{l.text}</div>
                            : l.kind === 'item' ? <div class="rn-item"><span class="rn-dot">•</span><span>{l.text}</span></div>
                              : <div class="rn-text">{l.text}</div>
                        )}</For>
                      </Show>
                    </section>
                  )
                }}</For>
              </div>
            </Show>
          )}</Show>
        </div>
      </div>
    </div>
  )
}
