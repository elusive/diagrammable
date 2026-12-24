// Runs in the renderer under a strict CSP (no network, wasm allowed only via 'wasm-unsafe-eval').
const { ipcRenderer } = require('electron')
const { runAll } = require('./load.cjs')
runAll('electron-renderer').then((r) => ipcRenderer.send('renderer-result', r)).catch((e) => ipcRenderer.send('renderer-result', { error: String(e && e.stack || e) }))
