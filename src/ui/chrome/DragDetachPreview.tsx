import './drag-detach-preview.css'
import { createSignal, Show } from 'solid-js'
import type { DragTargetResult } from '../../shared/modules/tabs'
import { state } from '../lib/store'
import { clampDragPreviewPosition, dragBadgeLabel } from '../lib/dragBoundary'
import { label } from '../sidebar/derive'
import { Mark } from '../sidebar/Row'

export interface DetachPreviewState {
  tabId: string
  x: number
  y: number
  target: DragTargetResult | null
}

export const [detachPreview, setDetachPreview] = createSignal<DetachPreviewState | null>(null)

const PREVIEW_W = 216
const PREVIEW_H = 34

export function DragDetachPreview() {
  return (
    <Show when={detachPreview()}>
      {p => {
        const tab = () => state.tabs.find(t => t.id === p().tabId)
        const badge = () => dragBadgeLabel(p().target)
        const pos = () => clampDragPreviewPosition({
          x: p().x - PREVIEW_W / 2,
          y: p().y - PREVIEW_H / 2,
          width: Math.min(PREVIEW_W, Math.max(148, window.innerWidth - 12)),
          height: PREVIEW_H,
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
        })
        return (
          <Show when={tab()}>
            {t => (
              <div
                class="drag-detach-preview"
                data-drag-target={p().target?.kind ?? 'pending'}
                style={{ translate: `${pos().x}px ${pos().y}px` }}
              >
                <Show when={!t().empty}>
                  <Mark tab={{ ...t(), label: label(t()) }} size={15} />
                </Show>
                <span class="drag-detach-title">{label(t())}</span>
                <Show when={badge()}>
                  {b => (
                    <span class="drag-detach-badge" data-kind={p().target!.kind}>
                      {b()}
                    </span>
                  )}
                </Show>
              </div>
            )}
          </Show>
        )
      }}
    </Show>
  )
}
