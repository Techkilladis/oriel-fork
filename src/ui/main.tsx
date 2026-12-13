import { render } from 'solid-js/web'
import '@fontsource-variable/inter'
import '@fontsource/roboto-mono/400.css'
import '@fontsource/roboto-mono/500.css'
import '../shared/tokens.css'
import './app.css'
import './lib/plates.css'
import { connect } from './lib/store'

// Every module's register.ts(x): layers, outlets, keys.
import.meta.glob('./*/register.{ts,tsx}', { eager: true })
import { ChromeRoot } from './chrome/Chrome'
import { OverlayRoot } from './overlay/Overlay'

document.documentElement.dataset.root = window.search.root
connect()
render(() => (window.search.root === 'overlay' ? <OverlayRoot /> : <ChromeRoot />), document.getElementById('root')!)
