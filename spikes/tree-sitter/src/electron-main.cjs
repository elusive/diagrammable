// Electron spike harness. Runs the parser in (1) the main process and (2) a
// sandbox-off renderer window, with ALL network blocked and counted, then prints JSON and exits.
const { app, BrowserWindow, session } = require('electron')
const path = require('path')
const fs = require('fs')

let blocked = []
const out = { electron: process.versions.electron, node: process.versions.node, chrome: process.versions.chrome }

app.whenReady().then(async () => {
  // Block every http(s)/ws request; record attempts so we can prove none were made.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => {
    blocked.push(d.url)
    cb({ cancel: true })
  })
  try {
    const { runAll } = require('./load.cjs')
    out.main = await runAll('electron-main')
  } catch (e) { out.main = { error: String(e && e.stack || e) } }

  const win = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: true, contextIsolation: false, sandbox: false } })
  win.loadFile(path.join(__dirname, 'renderer.html'))
  const result = await new Promise((resolve) => {
    require('electron').ipcMain.once('renderer-result', (_e, r) => resolve(r))
    setTimeout(() => resolve({ error: 'renderer timeout' }), 60000)
  })
  out.renderer = result
  out.blockedNetworkAttempts = blocked
  const file = process.env.SPIKE_OUT
  const json = JSON.stringify(out)
  if (file) fs.writeFileSync(file, json); else console.log(json)
  app.quit()
})
