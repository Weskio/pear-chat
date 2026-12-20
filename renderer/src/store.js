import { create } from 'zustand'

// Single store for everything the worker tells us. Components select slices.
export const useChat = create((set, get) => ({
  status: 'starting', // starting | pairing | ready | error
  error: null,
  self: { id: null, name: '' },
  invite: null,
  peers: [], // [{ id, name }] currently online, excluding self
  messages: [], // persisted history from the Autobase/HyperDB view
  notices: [], // ephemeral join/leave/rename lines, this session only

  send (text) {
    const trimmed = text.trim()
    if (!trimmed || get().status !== 'ready') return
    window.chat.send(trimmed)
  },

  rename (name) {
    const trimmed = name.trim()
    if (trimmed && trimmed !== get().self.name) window.chat.setName(trimmed)
  },

  handle (event) {
    switch (event.type) {
      case 'self':
        return set({ self: { id: event.id, name: event.name } })
      case 'status':
        return set({ status: event.status })
      case 'invite':
        return set({ invite: event.invite })
      case 'ready':
        return set({ status: 'ready' })
      case 'messages':
        return set({ messages: event.messages })
      case 'peers':
        return set({ peers: event.peers })
      case 'peer-joined':
        return notice(set, event.at, `${event.peer.name} joined`, 'join')
      case 'peer-left':
        return notice(set, event.at, `${event.peer.name} left`, 'leave')
      case 'peer-renamed':
        return notice(set, event.at, `${event.peer.previous} is now ${event.peer.name}`, 'rename')
      case 'error':
        return set({ status: 'error', error: event.message })
    }
  }
}))

let noticeSeq = 0
function notice (set, at, text, kind) {
  set((s) => ({ notices: [...s.notices, { id: 'n' + noticeSeq++, at, text, kind }].slice(-100) }))
}

let connected = false
export function connectWorker () {
  if (connected || !window.chat) return
  connected = true
  window.chat.onMessage((event) => useChat.getState().handle(event))
}

// Messages and notices merged into one time-ordered list
export function selectTimeline (s) {
  return timelineCache(s.messages, s.notices)
}

let lastMessages, lastNotices, lastTimeline
function timelineCache (messages, notices) {
  if (messages === lastMessages && notices === lastNotices) return lastTimeline
  lastMessages = messages
  lastNotices = notices
  lastTimeline = [
    ...messages.map((m) => ({ kind: 'message', at: m.info?.at ?? 0, key: m.id, message: m })),
    ...notices.map((n) => ({ kind: 'notice', at: n.at, key: n.id, notice: n }))
  ].sort((a, b) => a.at - b.at)
  return lastTimeline
}
