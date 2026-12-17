import { motion } from 'motion/react'

interface BounceTextProps {
  text: string
  /** Seconds before the first letter drops in. */
  delay?: number
  /** Seconds between letters. */
  stagger?: number
  className?: string
}

/** Letters drop in one by one and land with a bounce. Decorative: the parent carries the accessible text. */
export function BounceText({ text, delay = 0, stagger = 0.05, className }: BounceTextProps) {
  return (
    <span className={className} aria-hidden="true">
      {[...text].map((char, i) => {
        const at = delay + i * stagger
        return (
          <motion.span
            // letters never reorder, so the index is a stable key
            key={i}
            className="inline-block"
            initial={{ y: '-1.4em', opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{
              y: { type: 'spring', stiffness: 560, damping: 13, delay: at },
              opacity: { duration: 0.01, delay: at },
            }}
          >
            {char === ' ' ? ' ' : char}
          </motion.span>
        )
      })}
    </span>
  )
}
