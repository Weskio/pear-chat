// One chat window + its Bare worker. Used by electron/main.js and the demo recorder.
const { BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const PearRuntime = require('pear-runtime') // spawn Bare workers from Node

const WORKER_PATH = path.join(__dirname, '..', 'workers', 'main.mjs')
const RENDERER_HTML = path.join(__dirname, '..', 'renderer', 'dist', 'index.html')

let handlersInstalled = false
const byWebContents = new Map() // webContents.id -> worker

function installIpc () {
  if (handlersInstalled) return
  handlersInstalled = true
  // Renderer → worker. Each command is one JSON line on the worker's Bare.IPC.
  ipcMain.handle('chat:send', (evt, cmd) => {
    const worker = byWebContents.get(evt.sender.id)
    if (worker && !worker.destroyed) worker.write(JSON.stringify(cmd) + '\n')
  })
}

function createChatWindow ({ storage, name, invite, reset, bounds = {}, title } = {}) {
  installIpc()

  const win = new BrowserWindow({
    width: 760,
    height: 560,
    minWidth: 420,
    minHeight: 360,
    backgroundColor: '#09090b',
    title: title || 'Pear chat',
    ...bounds,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false
    }
  })

  const worker = PearRuntime.run(WORKER_PATH, [storage, JSON.stringify({ name, invite, reset })])
  const wcId = win.webContents.id
  byWebContents.set(wcId, worker)

  // Worker → renderer. Re-split on newlines: one IPC chunk may hold several events.
  let buffered = ''
  const pending = [] // events that arrive before the page has loaded
  let loaded = false
  const deliver = (line) => {
    if (win.isDestroyed()) return
    if (!loaded) pending.push(line)
    else win.webContents.send('chat:from-worker', line)
  }
  win.webContents.once('did-finish-load', () => {
    loaded = true
    for (const line of pending.splice(0)) deliver(line)
  })

  worker.on('data', (data) => {
    buffered += data.toString()
    let nl
    while ((nl = buffered.indexOf('\n')) !== -1) {
      const line = buffered.slice(0, nl)
      buffered = buffered.slice(nl + 1)
      if (line) deliver(line)
    }
  })
  worker.stderr.on('data', (data) => console.error(`[worker ${name || ''}]`, data.toString()))
  worker.on('exit', (code) => {
    if (code) deliver(JSON.stringify({ type: 'error', message: `worker exited with code ${code}` }))
  })

  const stop = () => stopWorker(worker)
  win.on('closed', () => {
    byWebContents.delete(wcId)
    stop()
  })

  win.loadFile(RENDERER_HTML)
  return { win, worker, stop }
}

// Ask the worker to shut down cleanly (closes its stdin), then force it after a timeout
function stopWorker (worker, timeout = 4000) {
  if (worker._stopping) return worker._stopping
  worker._stopping = new Promise((resolve) => {
    if (worker.destroyed) return resolve()
    const timer = setTimeout(() => {
      worker.destroy()
      resolve()
    }, timeout)
    worker.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
    worker.end()
  })
  return worker._stopping
}

module.exports = { createChatWindow, stopWorker }
