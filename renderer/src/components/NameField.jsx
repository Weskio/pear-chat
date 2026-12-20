import { useEffect, useRef, useState } from 'react'
import { useChat } from '../store.js'

// Click your name to edit it. Enter saves (and broadcasts to peers), Escape cancels.
export default function NameField () {
  const name = useChat((s) => s.self.name)
  const rename = useChat((s) => s.rename)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  const inputRef = useRef(null)

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  if (!editing) {
    return (
      <button
        onClick={() => {
          setDraft(name)
          setEditing(true)
        }}
        title="Change your display name"
        className="group flex items-center gap-1 rounded px-1 text-sm text-zinc-300 hover:bg-zinc-800"
      >
        {name || '…'}
        <span className="text-xs text-zinc-600 group-hover:text-zinc-400">✎</span>
      </button>
    )
  }

  const commit = () => {
    rename(draft)
    setEditing(false)
  }

  return (
    <input
      ref={inputRef}
      value={draft}
      maxLength={32}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
        if (e.key === 'Escape') setEditing(false)
      }}
      className="w-40 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-sm focus:border-pear/60 focus:outline-none"
    />
  )
}
