// Stable color per peer id, so a person keeps their color across renames and restarts
const PALETTE = [
  'bg-sky-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-teal-500',
  'bg-fuchsia-500',
  'bg-orange-500',
  'bg-indigo-500'
]
const TEXT = [
  'text-sky-400',
  'text-violet-400',
  'text-amber-400',
  'text-rose-400',
  'text-teal-400',
  'text-fuchsia-400',
  'text-orange-400',
  'text-indigo-400'
]

function hash (id = '') {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return Math.abs(h)
}

export const avatarColor = (id) => PALETTE[hash(id) % PALETTE.length]
export const nameColor = (id) => TEXT[hash(id) % TEXT.length]
export const initials = (name = '?') => name.trim().slice(0, 1).toUpperCase() || '?'

export function formatTime (at) {
  return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}
