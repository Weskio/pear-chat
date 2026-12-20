import { avatarColor, initials } from '../lib.js'

export default function Avatar ({ id, name, size = 'size-7', online }) {
  return (
    <span className="relative inline-flex shrink-0">
      <span
        className={`${size} ${avatarColor(id)} inline-flex items-center justify-center rounded-full text-xs font-semibold text-white`}
      >
        {initials(name)}
      </span>
      {online && (
        <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-zinc-900 bg-emerald-500" />
      )}
    </span>
  )
}
