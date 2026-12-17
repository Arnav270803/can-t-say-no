import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef } from 'react'
import { stepped } from '../lib/easing'
import { ARROW_RIGHT, CLOSE_X, WARNING } from '../lib/sprites'
import { BounceText } from './BounceText'
import { OverlayPortal } from './OverlayPortal'
import { PixelButton } from './PixelButton'
import { PixelSprite } from './PixelSprite'
import { PlayerPhoto } from './PlayerPhoto'

interface ThinkAgainModalProps {
  open: boolean
  onClose: () => void
}

/** "SYSTEM MESSAGE" window shown the first time NO is pressed. */
export function ThinkAgainModal({ open, onClose }: ThinkAgainModalProps) {
  return (
    <OverlayPortal>
      <AnimatePresence>{open && <SystemWindow key="think-again" onClose={onClose} />}</AnimatePresence>
    </OverlayPortal>
  )
}

function SystemWindow({ onClose }: { onClose: () => void }) {
  const windowRef = useRef<HTMLDivElement>(null)
  const okRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const id = window.setTimeout(() => okRef.current?.focus({ preventScroll: true }), 80)
    return () => window.clearTimeout(id)
  }, [])

  // Esc closes; Tab stays inside the window.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      const win = windowRef.current
      if (e.key !== 'Tab' || !win || !win.contains(document.activeElement)) return
      const focusables = [...win.querySelectorAll<HTMLElement>('button')]
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last?.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <motion.div
      className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: stepped(3) }}
    >
      <div className="absolute inset-0 bg-wine-950/80" />
      <motion.div
        ref={windowRef}
        data-testid="modal-think-again"
        role="dialog"
        aria-modal="true"
        aria-labelledby="think-again-title"
        aria-describedby="think-again-text"
        className="px-panel px-panel--gold relative w-full max-w-[340px]"
        initial={{ scale: 0.4, y: 30 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.8, y: 10 }}
        transition={{ type: 'spring', stiffness: 520, damping: 20 }}
      >
        {/* window chrome */}
        <div className="flex h-[34px] items-center gap-2 border-b-4 border-wine-950 bg-gold pr-[5px] pl-2 text-wine-950">
          <PixelSprite sprite={WARNING} size={14} />
          <span className="font-pixel text-[10px] leading-none whitespace-nowrap">SYSTEM MESSAGE</span>
          <span className="title-stripes h-[15px] flex-1" aria-hidden="true" />
          <PixelButton variant="cream" small onClick={onClose} aria-label="Close" className="h-[22px] w-[24px]">
            <PixelSprite sprite={CLOSE_X} size={14} />
          </PixelButton>
        </div>

        <div className="px-5 pt-7 pb-6 text-center">
          <PlayerPhoto />
          <motion.h2
            id="think-again-title"
            aria-label="Think again"
            className="mt-7 font-pixel text-[30px] leading-[1.25] text-pink text-px-shadow min-[400px]:text-[34px]"
            animate={{ x: [0, -5, 5, -4, 4, 0] }}
            transition={{ delay: 0.55, duration: 0.36, ease: stepped(6) }}
          >
            <BounceText text="THINK" delay={0.12} stagger={0.04} />
            <br />
            <BounceText text="AGAIN" delay={0.3} stagger={0.04} />
          </motion.h2>
          <p id="think-again-text" className="mt-4 font-vt text-[24px] leading-[1.05] text-cream">
            “No” is not in this game’s code.
            <br />
            Look at him. Look. At. Him.
          </p>
          <PixelButton ref={okRef} data-testid="btn-modal-ok" onClick={onClose} className="mt-6 h-[48px] gap-0 px-5">
            <span className="flex items-center gap-3 font-pixel text-[12px] leading-none">
              <PixelSprite sprite={ARROW_RIGHT} size={8} tint="#ffffff" />
              OK, FINE
            </span>
          </PixelButton>
        </div>
      </motion.div>
    </motion.div>
  )
}
