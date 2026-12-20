import { useEffect, useRef, useState } from 'react'
import { useChat } from '../store.js'

export default function Composer () {
  const send = useChat((s) => s.send)
  const ready = useChat((s) => s.status === 'ready')
  const [text, setText] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (ready) inputRef.current?.focus()
  }, [ready])

  return (
    <footer className="border-t border-zinc-800 bg-zinc-900/60 px-4 py-3">
      <input
        id="input"
        ref={inputRef}
        value={text}
        autoFocus
        disabled={!ready}
        placeholder={ready ? 'Type and press Enter' : 'Connecting…'}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !text.trim()) return
          send(text)
          setText('')
        }}
        className="w-full rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-zinc-100 placeholder:text-zinc-500 focus:border-pear/50 focus:ring-2 focus:ring-pear/20 focus:outline-none disabled:opacity-50"
      />
    </footer>
  )
}
