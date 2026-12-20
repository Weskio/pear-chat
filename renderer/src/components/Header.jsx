import { useState } from 'react'
import { useChat } from '../store.js'
import PearLogo from './PearLogo.jsx'
import NameField from './NameField.jsx'

export default function Header () {
  const peerCount = useChat((s) => s.peers.length)
  const status = useChat((s) => s.status)

  return (
    <header className="flex items-center gap-3 border-b border-zinc-800 bg-zinc-900/60 px-4 py-2.5">
      <PearLogo className="h-5 w-auto" />
      <h1 className="text-sm font-semibold">Pear chat</h1>
      <span className="text-zinc-700">/</span>
      <NameField />
      <div className="ml-auto flex items-center gap-3 text-xs text-zinc-400">
        <span className="flex items-center gap-1.5" data-testid="peer-count">
          <span
            className={`size-2 rounded-full ${status === 'ready' ? (peerCount ? 'bg-emerald-500' : 'bg-amber-500') : 'bg-zinc-600'}`}
          />
          {peerCount} {peerCount === 1 ? 'peer' : 'peers'}
        </span>
        <InviteButton />
      </div>
    </header>
  )
}

function InviteButton () {
  const invite = useChat((s) => s.invite)
  const [copied, setCopied] = useState(false)
  if (!invite) return null

  const copy = async () => {
    await navigator.clipboard.writeText(invite)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <button
      onClick={copy}
      title={invite}
      className="rounded-md border border-zinc-700 px-2 py-1 text-zinc-300 transition hover:border-pear/60 hover:text-pear"
    >
      {copied ? 'Copied ✓' : 'Copy invite'}
    </button>
  )
}
