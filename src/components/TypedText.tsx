import { useEffect, useRef, useState } from 'react'

export interface TypedSegment {
  text: string
  className?: string
}

interface TypedTextProps {
  segments: TypedSegment[]
  /** ms per character */
  speed?: number
  /** ms before typing starts */
  startDelay?: number
  /** Show everything at once (e.g. the player tapped to skip). */
  instant?: boolean
  caret?: boolean
  caretClassName?: string
  onDone?: () => void
  className?: string
}

/**
 * Typewriter. Every character is laid out from the start (untyped ones are
 * invisible), so lines never re-wrap or jump while typing.
 */
export function TypedText({
  segments,
  speed = 40,
  startDelay = 0,
  instant = false,
  caret = true,
  caretClassName = 'bg-pink',
  onDone,
  className,
}: TypedTextProps) {
  const total = segments.reduce((n, s) => n + s.text.length, 0)
  const [count, setCount] = useState(0)
  const shown = instant ? total : count
  const onDoneRef = useRef(onDone)

  useEffect(() => {
    onDoneRef.current = onDone
  })

  useEffect(() => {
    if (shown >= total) {
      onDoneRef.current?.()
      return
    }
    const id = window.setTimeout(() => setCount((c) => c + 1), count === 0 ? startDelay + speed : speed)
    return () => window.clearTimeout(id)
  }, [count, shown, total, speed, startDelay])

  const caretEl = caret ? (
    // a plain (non-atomic) inline span adds no line-break opportunity mid-word
    <span className="relative" aria-hidden="true">
      <span className={`absolute top-[0.1em] left-[0.12em] h-[0.82em] w-[0.5em] animate-blink ${caretClassName}`} />
    </span>
  ) : null

  let index = 0
  return (
    <span className={className}>
      {shown === 0 && caretEl}
      {segments.map((segment, si) => (
        <span key={si} className={segment.className}>
          {[...segment.text].map((char) => {
            const i = index++
            return (
              <span key={i}>
                <span className={i < shown ? undefined : 'opacity-0'}>{char}</span>
                {i === shown - 1 && caretEl}
              </span>
            )
          })}
        </span>
      ))}
    </span>
  )
}
