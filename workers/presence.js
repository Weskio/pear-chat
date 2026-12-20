// Presence protocol: display names + live peer list.
//
// Each Hyperswarm connection already carries a Protomux (Corestore replication
// and blind-pairing share it). We open one more channel on that mux,
// `pear-chat/presence`, with a single JSON message:
//
//   { name: string }   sent on open, and again whenever the local name changes
//
// A peer counts as "online" once its first hello arrives, and "left" when
// the channel closes (socket dropped, app quit, etc.).
const { EventEmitter } = require('bare-events')
const Protomux = require('protomux')
const c = require('compact-encoding')
const b4a = require('b4a')

const PROTOCOL = 'pear-chat/presence'
const MAX_NAME = 32

function cleanName (name) {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME)
}

class Presence extends EventEmitter {
  constructor (name) {
    super()
    this.name = cleanName(name)
    this.channels = new Set()
    this.peers = new Map() // id -> { id, name }
  }

  attach (conn) {
    const id = b4a.toString(conn.remotePublicKey, 'hex')
    const mux = Protomux.from(conn)
    let hello = null

    const channel = mux.createChannel({
      protocol: PROTOCOL,
      id: null,
      onopen: () => hello.send({ name: this.name }),
      onclose: () => {
        this.channels.delete(channel)
        const peer = this.peers.get(id)
        // Only announce a leave if this channel owned the entry (guards against
        // a reconnect racing the old socket's close)
        if (peer && peer.channel === channel) {
          this.peers.delete(id)
          this.emit('left', publicPeer(peer))
          this.emit('change')
        }
      }
    })
    if (!channel) return // channel already open on this mux

    hello = channel.addMessage({
      encoding: c.json,
      onmessage: (msg) => this._onhello(id, channel, msg)
    })

    this.channels.add(channel)
    channel.open()
  }

  _onhello (id, channel, msg) {
    const name = cleanName(msg && msg.name) || 'anon-' + id.slice(0, 4)
    const existing = this.peers.get(id)
    this.peers.set(id, { id, name, channel })
    if (!existing) this.emit('joined', { id, name })
    else if (existing.name !== name) this.emit('renamed', { id, name, previous: existing.name })
    this.emit('change')
  }

  setName (name) {
    const next = cleanName(name)
    if (!next || next === this.name) return false
    this.name = next
    for (const ch of this.channels) ch.messages[0].send({ name: next })
    return true
  }

  list () {
    return [...this.peers.values()].map(publicPeer).sort((a, b) => a.name.localeCompare(b.name))
  }

  close () {
    for (const ch of this.channels) ch.close()
  }
}

function publicPeer ({ id, name }) {
  return { id, name }
}

Presence.cleanName = cleanName
module.exports = Presence
