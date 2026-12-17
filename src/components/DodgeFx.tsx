import { AnimatePresence, motion } from 'motion/react'
import { stepped } from '../lib/easing'
import type { FxItem } from '../types'
import { OverlayPortal } from './OverlayPortal'

const BUBBLE_FONT = 10
const BUBBLE_PAD = 9

/** Afterimages, sparks, tap rings and taunt bubbles left behind when NO dodges. */
export function DodgeFx({ items }: { items: FxItem[] }) {
  return (
    <OverlayPortal>
      <AnimatePresence>
        {items.map((item) => (
          <Effect key={item.id} item={item} />
        ))}
      </AnimatePresence>
    </OverlayPortal>
  )
}

function Effect({ item }: { item: FxItem }) {
  switch (item.kind) {
    case 'ghost':
      return (
        <motion.div
          className="fixed z-[35] flex items-center justify-center border-4 border-dashed border-lilac/70 font-pixel text-[20px] text-lilac/70"
          style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
          initial={{ opacity: 0.7 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: stepped(5) }}
        >
          NO
        </motion.div>
      )
    case 'spark':
      return (
        <motion.div
          className="fixed z-[36] size-[8px]"
          style={{ left: item.x, top: item.y, background: item.color }}
          initial={{ x: 0, y: 0, opacity: 1 }}
          animate={{ x: item.dx, y: item.dy, opacity: 0 }}
          transition={{ duration: 0.55, ease: stepped(4) }}
        />
      )
    case 'ring':
      return (
        <motion.div
          className="fixed z-[36] -mt-[22px] -ml-[22px] size-[44px] border-[3px] border-gold"
          style={{ left: item.x, top: item.y }}
          initial={{ scale: 0.4, opacity: 1 }}
          animate={{ scale: 1.6, opacity: 0 }}
          transition={{ duration: 0.45, ease: stepped(4) }}
        />
      )
    case 'bubble': {
      // Press Start 2P is monospaced (1em per glyph), so the width is known up front.
      const width = item.text.length * BUBBLE_FONT + BUBBLE_PAD * 2 + 6
      const left = Math.max(8, Math.min(window.innerWidth - width - 8, item.x - width / 2))
      const top = Math.max(8, item.y - 40)
      return (
        <motion.div
          role="status"
          className="fixed z-[45] border-[3px] border-gold bg-wine-950 font-pixel leading-none whitespace-nowrap text-gold"
          style={{ left, top, fontSize: BUBBLE_FONT, padding: `8px ${BUBBLE_PAD}px` }}
          initial={{ scale: 0.3, y: 6, opacity: 0 }}
          animate={{ scale: 1, y: -10, opacity: 1 }}
          exit={{ opacity: 0, y: -22, transition: { duration: 0.3, ease: stepped(3) } }}
          transition={{ type: 'spring', stiffness: 700, damping: 16 }}
        >
          {item.text}
        </motion.div>
      )
    }
  }
}
