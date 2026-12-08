// The tabs module's parts of the interface for Settings' area B (studio/08 B):
// History › Archived Tabs…, and what comes with the rows that follow.

import { lazy, Show } from 'solid-js'
import { registerOutlet, registerPage, registerPanel } from '../lib/registry'
import { activeTab } from '../lib/store'
import { HomeGrid } from './HomeGrid'
import { AskPanel } from './AskPanel'
import { PrivateNote } from './PrivateNote'
import './tabs.css'

registerPage('archive', lazy(() => import('./ArchivePage').then(m => ({ default: m.ArchivePage }))))
// On regular New Tab pages, HarborHome renders HomeGrid in normal document flow.
registerOutlet('blank.over', () => <Show when={activeTab()?.shy}><HomeGrid /></Show>)
registerOutlet('blank.over', PrivateNote)
registerPanel('tabs.ask', AskPanel)
