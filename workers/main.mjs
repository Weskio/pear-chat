// Bare worker: P2P chat over Hyperswarm, persisted with Autobase + HyperDB.
//
// argv[2] = storage dir (from Electron main)
// argv[3] = JSON options { name, invite, reset }
//
// IPC with Electron main is newline-delimited JSON in both directions.
//   worker → main: self | invite | ready | messages | peers | peer-joined |
//                  peer-left | peer-renamed | error
//   main → worker: add-message { text } | set-name { name }
import Corestore from 'corestore'
import Hyperswarm from 'hyperswarm'
import debounce from 'debounceify'
import fs from 'bare-fs'
import path from 'bare-path'
import b4a from 'b4a'

import ChatRoom from './chat-room.js'
import Presence from './presence.js'

const storage = Bare.argv[2]
const opts = JSON.parse(Bare.argv[3] || '{}')
const corestorePath = path.join(storage, 'corestore')
const profilePath = path.join(storage, 'profile.json')

function send (event) {
  Bare.IPC.write(JSON.stringify(event) + '\n')
}

function readProfile () {
  try {
    return JSON.parse(fs.readFileSync(profilePath, 'utf8'))
  } catch {
    return {}
  }
}

function writeProfile (profile) {
  fs.mkdirSync(storage, { recursive: true })
  fs.writeFileSync(profilePath, JSON.stringify(profile))
}

if (opts.reset) {
  fs.rmSync(corestorePath, { recursive: true, force: true })
  fs.rmSync(profilePath, { force: true })
}

const store = new Corestore(corestorePath)
await store.ready()

// Stable swarm identity across restarts, so "you" and peer ids don't change
const keyPair = await store.createKeyPair('pear-chat-swarm')
const selfId = b4a.toString(keyPair.publicKey, 'hex')

const profile = readProfile()
const name =
  Presence.cleanName(opts.name) || profile.name || 'peer-' + selfId.slice(0, 4)
writeProfile({ ...profile, name })

const presence = new Presence(name)
const swarm = new Hyperswarm({ keyPair })

swarm.on('connection', (conn) => {
  conn.on('error', () => {}) // ignore transient socket errors
  store.replicate(conn) // Autobase/HyperDB replication
  presence.attach(conn) // our protocol, on the same Protomux
})

presence.on('joined', (peer) => send({ type: 'peer-joined', peer, at: Date.now() }))
presence.on('left', (peer) => send({ type: 'peer-left', peer, at: Date.now() }))
presence.on('renamed', (peer) => send({ type: 'peer-renamed', peer, at: Date.now() }))
presence.on('change', () => send({ type: 'peers', peers: presence.list() }))

send({ type: 'self', id: selfId, name })

const room = new ChatRoom(store, swarm, opts.invite)

const pushMessages = debounce(async () => {
  const messages = await room.getMessages()
  messages.sort((a, b) => (a.info?.at ?? 0) - (b.info?.at ?? 0))
  send({ type: 'messages', messages })
})
room.on('update', () => pushMessages())

// Commands from Electron main (newline-delimited JSON)
let buffered = ''
Bare.IPC.on('data', (data) => {
  buffered += b4a.toString(data)
  let nl
  while ((nl = buffered.indexOf('\n')) !== -1) {
    const line = buffered.slice(0, nl)
    buffered = buffered.slice(nl + 1)
    if (line) handle(line).catch((err) => send({ type: 'error', message: err.message }))
  }
})

async function handle (line) {
  let cmd
  try {
    cmd = JSON.parse(line)
  } catch {
    return
  }
  if (cmd.type === 'add-message') {
    const text = String(cmd.text ?? '').trim()
    if (!text || !room.opened) return
    await room.addMessage(text, { name: presence.name, from: selfId, at: Date.now() })
  } else if (cmd.type === 'set-name') {
    if (presence.setName(cmd.name)) {
      writeProfile({ ...readProfile(), name: presence.name })
      send({ type: 'self', id: selfId, name: presence.name })
    }
  }
}

// Clean shutdown when Electron closes our stdin, so RocksDB isn't left locked
let closing = null
function shutdown () {
  if (closing) return closing
  closing = (async () => {
    presence.close()
    await room.close().catch(() => {})
    await swarm.destroy().catch(() => {})
    await store.close().catch(() => {})
    Bare.exit(0)
  })()
  return closing
}
Bare.IPC.on('end', shutdown)
Bare.IPC.on('close', shutdown)

if (opts.invite) send({ type: 'status', status: 'pairing' })
try {
  await room.ready()
} catch (err) {
  send({ type: 'error', message: 'Could not open room: ' + err.message })
  throw err
}
send({ type: 'invite', invite: await room.getInvite() })
send({ type: 'ready' })
await pushMessages()
