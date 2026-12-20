// Records docs/demo.gif: two chat windows (alice + bob) side by side.
//
//   npm run demo:gif
//
// Opens two real app windows in one Electron process, each with its own Bare
// worker and storage dir, drives them with real key events, captures both
// windows ~10x/second and encodes a GIF with gifenc (pure JS, no ffmpeg).
// Script: bob joins via invite → they chat → bob quits → bob restarts and his
// history is still there.
const { app } = require('electron')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { GIFEncoder, quantize, applyPalette } = require('gifenc')
const { createChatWindow } = require('../electron/chat-window')

const OUT = path.join(__dirname, '..', 'docs', 'demo.gif')
const W = 560 // window content size (CSS px), captured at 1x
const H = 440
const GAP = 12
const PAD = 12
const FPS = 10
const BG = [24, 24, 27] // zinc-900 frame around the windows

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pear-chat-demo-'))
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// --- worker event helpers ------------------------------------------------------

function watch (chat) {
  const events = []
  let buf = ''
  chat.worker.on('data', (d) => {
    buf += d.toString()
    let nl
    while ((nl = buf.indexOf('\n')) !== -1) {
      events.push(JSON.parse(buf.slice(0, nl)))
      buf = buf.slice(nl + 1)
    }
  })
  chat.waitFor = async (pred, ms = 90000) => {
    const start = Date.now()
    while (Date.now() - start < ms) {
      const hit = events.find(pred)
      if (hit) return hit
      await sleep(50)
    }
    throw new Error('timed out waiting for worker event')
  }
  chat.events = events
  return chat
}

function open (name, opts) {
  const x = name === 'alice' ? 60 : 60 + W + GAP
  return watch(
    createChatWindow({
      storage: path.join(tmp, name),
      name,
      title: name,
      bounds: { x, y: 80, useContentSize: true, width: W, height: H, resizable: false },
      ...opts
    })
  )
}

// --- input -----------------------------------------------------------------------

async function type (chat, text, { cps = 18 } = {}) {
  const wc = chat.win.webContents
  wc.focus()
  await wc.executeJavaScript("document.getElementById('input').focus()")
  for (const ch of text) {
    wc.sendInputEvent({ type: 'char', keyCode: ch })
    await sleep(1000 / cps + Math.random() * 30)
  }
  await sleep(250)
  wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' })
  wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' })
}

// --- capture ---------------------------------------------------------------------

const FW = PAD * 2 + W * 2 + GAP
const FH = PAD * 2 + H
const panes = { alice: null, bob: null } // live chat handles (null = window closed)
const gif = GIFEncoder()
let last = null
let lastDelay = 0
let frames = 0

function blank () {
  const buf = Buffer.alloc(FW * FH * 4)
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = BG[0]
    buf[i + 1] = BG[1]
    buf[i + 2] = BG[2]
    buf[i + 3] = 255
  }
  return buf
}

async function grab (chat) {
  if (!chat || chat.win.isDestroyed()) return null
  const img = await chat.win.webContents.capturePage()
  if (img.isEmpty()) return null
  return img.resize({ width: W, height: H, quality: 'best' }).toBitmap() // BGRA on macOS
}

function blit (dst, bgra, ox) {
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const s = (y * W + x) * 4
      const d = ((y + PAD) * FW + x + ox) * 4
      dst[d] = bgra[s + 2]
      dst[d + 1] = bgra[s + 1]
      dst[d + 2] = bgra[s]
      dst[d + 3] = 255
    }
  }
}

function flush () {
  if (!last) return
  const palette = quantize(last, 256)
  gif.writeFrame(applyPalette(last, palette), FW, FH, { palette, delay: lastDelay })
  frames++
}

async function captureFrame () {
  const [a, b] = await Promise.all([grab(panes.alice), grab(panes.bob)])
  const frame = blank()
  if (a) blit(frame, a, PAD)
  if (b) blit(frame, b, PAD + W + GAP)
  const delay = 1000 / FPS
  // Identical to the previous frame? Just hold that frame longer.
  if (last && Buffer.compare(frame, last) === 0) {
    lastDelay += delay
    return
  }
  flush()
  last = frame
  lastDelay = delay
}

let recording = false
async function recordLoop () {
  recording = true
  while (recording) {
    const t = Date.now()
    await captureFrame()
    await sleep(Math.max(0, 1000 / FPS - (Date.now() - t)))
  }
}

// --- the script ------------------------------------------------------------------

async function main () {
  panes.alice = open('alice', { reset: true })
  const { invite } = await panes.alice.waitFor((e) => e.type === 'invite')
  await sleep(600)
  const loop = recordLoop()
  await sleep(800)

  panes.bob = open('bob', { reset: true, invite })
  await panes.bob.waitFor((e) => e.type === 'ready')
  await panes.alice.waitFor((e) => e.type === 'peer-joined')
  await sleep(900)

  await type(panes.alice, 'hey bob! no server in between us')
  await sleep(900)
  await type(panes.bob, 'hi alice - straight over hyperswarm')
  await sleep(700)
  await type(panes.alice, 'try quitting, your history stays')
  await sleep(1200)

  // bob quits: alice sees "bob left"
  const bobStorage = panes.bob
  panes.bob = null
  await bobStorage.stop()
  bobStorage.win.destroy()
  await panes.alice.waitFor((e) => e.type === 'peer-left')
  await sleep(1800)

  // bob restarts from the same storage: history is loaded from disk
  panes.bob = open('bob', {})
  await panes.bob.waitFor((e) => e.type === 'messages' && e.messages.length >= 3)
  await panes.bob.waitFor((e) => e.type === 'peer-joined')
  await sleep(1000)
  await type(panes.bob, 'back - and everything is still here')
  await sleep(2500)

  recording = false
  await loop
  lastDelay += 1500 // linger on the final frame
  flush()
  gif.finish()

  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, gif.bytes())
  console.log(`wrote ${OUT} (${frames} frames, ${(gif.bytes().length / 1e6).toFixed(1)} MB)`)

  await Promise.all([panes.alice.stop(), panes.bob.stop()])
  fs.rmSync(tmp, { recursive: true, force: true })
  app.exit(0)
}

app.whenReady().then(() =>
  main().catch((err) => {
    console.error(err)
    app.exit(1)
  })
)
app.on('window-all-closed', () => {}) // the script decides when to quit
