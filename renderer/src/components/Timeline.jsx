import { useLayoutEffect, useRef } from 'react'
import { useChat, selectTimeline } from '../store.js'
import { formatTime, nameColor } from '../lib.js'
import Avatar from './Avatar.jsx'

const GROUP_WINDOW = 5 * 60 * 1000

export default function Timeline () {
  const items = useChat(selectTimeline)
  const selfId = useChat((s) => s.self.id)
  const ref = useRef(null)
  const stick = useRef(true)

  // Follow new messages only if the user is already at the bottom
  const onScroll = () => {
    const el = ref.current
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  }
  useLayoutEffect(() => {
    if (stick.current && ref.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [items])

  return (
    <main ref={ref} onScroll={onScroll} className="flex-1 overflow-y-auto px-4 py-3 text-sm">
      {items.length === 0 && (
        <p className="mt-8 text-center text-zinc-600">No messages yet. Say hi 👋</p>
      )}
      {items.map((item, i) => {
        if (item.kind === 'notice') return <Notice key={item.key} notice={item.notice} />
        const prev = items[i - 1]
        const grouped =
          prev?.kind === 'message' &&
          prev.message.info?.from === item.message.info?.from &&
          item.at - prev.at < GROUP_WINDOW
        return (
          <Message key={item.key} message={item.message} grouped={grouped} mine={item.message.info?.from === selfId} />
        )
      })}
    </main>
  )
}

function Message ({ message, grouped, mine }) {
  const { text, info = {} } = message
  if (grouped) {
    return (
      <div className="group flex gap-3 py-0.5 pl-10">
        <p className="min-w-0 break-words whitespace-pre-wrap text-zinc-200">{text}</p>
      </div>
    )
  }
  return (
    <div className="mt-2.5 flex gap-3 first:mt-0">
      <Avatar id={info.from} name={info.name} />
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <span className={`font-medium ${mine ? 'text-emerald-400' : nameColor(info.from)}`}>
            {info.name || 'unknown'}
            {mine && <span className="ml-1 text-xs font-normal text-zinc-500">(you)</span>}
          </span>
          {info.at && <span className="text-[11px] text-zinc-600">{formatTime(info.at)}</span>}
        </div>
        <p className="break-words whitespace-pre-wrap text-zinc-200">{text}</p>
      </div>
    </div>
  )
}

const NOTICE_DOT = { join: 'bg-emerald-500', leave: 'bg-zinc-500', rename: 'bg-sky-500' }

function Notice ({ notice }) {
  return (
    <div className="my-2 flex items-center gap-2 text-xs text-zinc-500 italic">
      <span className={`size-1.5 rounded-full ${NOTICE_DOT[notice.kind]}`} />
      {notice.text}
      <span className="text-zinc-700 not-italic">· {formatTime(notice.at)}</span>
    </div>
  )
}
