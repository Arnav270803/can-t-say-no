import { motion } from 'motion/react'
import { useEffect, useRef, type PointerEvent } from 'react'
import { BounceText } from '../components/BounceText'
import { PixelConfetti, type ConfettiHandle } from '../components/PixelConfetti'
import { PixelSprite } from '../components/PixelSprite'
import { PLAYER_NAME } from '../config'
import { isCompletePick, planLabel } from '../lib/datePlan'
import { stepped } from '../lib/easing'
import { sfx } from '../lib/sound'
import { STAR, TROPHY } from '../lib/sprites'
import type { DatePick } from '../types'

const NAME = PLAYER_NAME.charAt(0) + PLAYER_NAME.slice(1).toLowerCase()

const SPARKLES = [
  { x: '-34px', y: '8px', delay: '0s' },
  { x: 'calc(100% + 20px)', y: '0px', delay: '0.6s' },
  { x: '-20px', y: '88px', delay: '1.1s' },
  { x: 'calc(100% + 12px)', y: '76px', delay: '0.3s' },
]

const appear = (delay: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.3, ease: stepped(3) },
})

/** LEVEL UP! Trophy, confetti, and the message to screenshot (with her date pick, once she made one). */
export function WinScreen({ attempts, pick, onReplay }: { attempts: number; pick?: DatePick; onReplay: () => void }) {
  const plan = isCompletePick(pick) ? planLabel(pick) : null
  const confetti = useRef<ConfettiHandle>(null)
  const trophyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const burstFromTrophy = (amount: number) => {
      const r = trophyRef.current?.getBoundingClientRect()
      if (r) confetti.current?.burst(r.left + r.width / 2, r.top + r.height * 0.35, amount)
    }
    const first = window.setTimeout(() => burstFromTrophy(120), 550)
    const second = window.setTimeout(() => burstFromTrophy(60), 1300)
    return () => {
      window.clearTimeout(first)
      window.clearTimeout(second)
    }
  }, [])

  // tap anywhere for more hearts
  const onTap = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('button')) return
    confetti.current?.burst(e.clientX, e.clientY, 26)
    sfx.blip()
  }

  return (
    <div className="screen" data-testid="screen-win" onPointerDown={onTap}>
      <PixelConfetti ref={confetti} />

      {/* the block sits centred in the space above PLAY AGAIN, which stays near the bottom;
          the flex spacers shrink away (and the screen scrolls) on very short screens */}
      <div className="min-h-[12px] flex-1" />
      <div className="relative flex w-full max-w-[460px] shrink-0 flex-col items-center text-center">
        <h1
          aria-label="Level up!"
          className="font-pixel text-[44px] leading-[1.15] text-gold [text-shadow:4px_4px_0_#6b0a38,8px_8px_0_rgb(0_0_0/0.35)] short:text-[36px] min-[400px]:text-[52px] md:text-[64px]"
        >
          <BounceText text="LEVEL" stagger={0.06} />
          <br />
          <BounceText text="UP!" delay={0.32} stagger={0.06} />
        </h1>

        <motion.div
          ref={trophyRef}
          className="relative mt-7 short:mt-5"
          initial={{ y: -220, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.25, type: 'spring', stiffness: 320, damping: 11 }}
        >
          <div className="animate-bob">
            <PixelSprite
              sprite={TROPHY}
              label="A pixel trophy with a heart on it"
              className="w-[128px] drop-shadow-[6px_6px_0_#6b0a38] short:w-[96px] md:w-[160px]"
            />
          </div>
          {SPARKLES.map((s) => (
            <PixelSprite
              key={s.delay}
              sprite={STAR}
              size={10}
              className="absolute animate-twinkle"
              style={{ left: s.x, top: s.y, animationDelay: s.delay }}
            />
          ))}
        </motion.div>

        <motion.h2
          className="mt-7 font-pixel text-[18px] leading-[1.6] text-pink text-px-shadow-sm short:mt-5 min-[400px]:text-[20px]"
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.6, type: 'spring', stiffness: 520, damping: 13 }}
        >
          PLAYER 2
          <br />
          HAS JOINED
        </motion.h2>

        <motion.p
          className="mt-4 font-vt text-[26px] leading-[1.05] text-balance text-cream min-[400px]:text-[28px]"
          {...appear(0.85)}
        >
          {plan ? (
            <>
              Official date unlocked:
              <span
                data-testid="win-plan"
                className="mt-[6px] mb-2 block font-pixel text-[11px] leading-[1.5] text-gold lg:text-[13px]"
              >
                {plan}
              </span>
            </>
          ) : (
            <>
              Official date unlocked.
              <br />
            </>
          )}
          <span className="whitespace-nowrap">Screenshot this &amp;</span>{' '}
          <span className="whitespace-nowrap">
            send it to {NAME} <span className="font-sans">💌</span>
          </span>
        </motion.p>

        <motion.dl
          className="mt-6 flex w-full max-w-[300px] flex-col gap-[10px] font-pixel text-[10px] leading-none text-blush short:mt-4 lg:max-w-[380px] lg:gap-[13px] lg:text-[13px]"
          {...appear(1.05)}
        >
          <Stat label="SCORE" value="99999" />
          <Stat label="NO ATTEMPTS" value={attempts === 0 ? 'ZERO!' : String(attempts)} />
          <Stat label="CONTINUE?" value="FOREVER" />
        </motion.dl>
      </div>
      <div className="min-h-[24px] flex-1" />

      <motion.button
        type="button"
        onClick={onReplay}
        className="relative shrink-0 px-3 py-2 font-pixel text-[10px] leading-none text-blush underline decoration-2 underline-offset-[6px] lg:text-[13px]"
        {...appear(1.3)}
      >
        PLAY AGAIN
      </motion.button>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-end gap-2">
      <dt>{label}</dt>
      <span className="mb-[1px] flex-1 border-b-2 border-dotted border-blush/35" aria-hidden="true" />
      <dd className="text-gold">{value}</dd>
    </div>
  )
}
