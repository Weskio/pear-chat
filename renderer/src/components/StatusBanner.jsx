import { useChat } from '../store.js'

export default function StatusBanner () {
  const status = useChat((s) => s.status)
  const error = useChat((s) => s.error)

  if (status === 'ready') return null
  const text = {
    starting: 'Opening your chat history…',
    pairing: 'Joining room with invite — waiting for a member to come online…',
    error: error || 'Something went wrong'
  }[status]

  return (
    <div
      className={`px-4 py-1.5 text-xs ${status === 'error' ? 'bg-rose-950/60 text-rose-300' : 'bg-zinc-900 text-zinc-400'}`}
    >
      {text}
    </div>
  )
}
