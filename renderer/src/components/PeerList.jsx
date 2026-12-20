import { useChat } from '../store.js'
import Avatar from './Avatar.jsx'

export default function PeerList () {
  const self = useChat((s) => s.self)
  const peers = useChat((s) => s.peers)

  return (
    <aside className="w-48 shrink-0 overflow-y-auto border-l border-zinc-800 bg-zinc-900/40 px-3 py-3 max-[560px]:hidden">
      <h2 className="mb-2 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
        Online — {peers.length + 1}
      </h2>
      <ul className="space-y-1.5" data-testid="peer-list">
        {self.id && (
          <li className="flex items-center gap-2 text-sm">
            <Avatar id={self.id} name={self.name} online />
            <span className="truncate">{self.name}</span>
            <span className="text-xs text-zinc-500">(you)</span>
          </li>
        )}
        {peers.map((p) => (
          <li key={p.id} className="flex items-center gap-2 text-sm" title={p.id}>
            <Avatar id={p.id} name={p.name} online />
            <span className="truncate">{p.name}</span>
          </li>
        ))}
      </ul>
      {peers.length === 0 && (
        <p className="mt-3 text-xs leading-relaxed text-zinc-500">
          Nobody else here yet. Share your invite to bring someone in.
        </p>
      )}
    </aside>
  )
}
