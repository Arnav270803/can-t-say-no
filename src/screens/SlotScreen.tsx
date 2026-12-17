import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { GameTitle } from '../components/GameTitle'
import { Hud } from '../components/Hud'
import { PixelButton } from '../components/PixelButton'
import { PixelConfetti, type ConfettiHandle } from '../components/PixelConfetti'
import { PixelHeart } from '../components/PixelHeart'
import { PixelSprite } from '../components/PixelSprite'
import { PlayerPhoto } from '../components/PlayerPhoto'
import { SlotLever, type LeverHandle } from '../components/SlotLever'
import { SlotReel, type ReelHandle, type ReelSpin, type ReelSymbol } from '../components/SlotReel'
import { Tagline } from '../components/Tagline'
import { TypedText, type TypedSegment } from '../components/TypedText'
import { PLAYER_NAME } from '../config'
import { stepped } from '../lib/easing'
import { preloadPlayerPhoto } from '../lib/photo'
import { sfx } from '../lib/sound'
import { ARROW_DOWN, ARROW_RIGHT, STAR } from '../lib/sprites'
import { livesFor, stageLabel } from '../lib/stage'
import type { StepProps } from '../types'

type SlotState = 'idle' | 'spinning' | 'jackpot'
type CSSVars = CSSProperties & Record<`--${string}`, string | number>

const NAME = PLAYER_NAME.charAt(0) + PLAYER_NAME.slice(1).toLowerCase()
const QUESTION: TypedSegment[] = [
  { text: 'On a scale of ' },
  { text: '1–10', className: 'text-gold' },
  { text: `,\nhow much do you\nlike ${NAME}?` },
]
const QUESTION_TEXT = `On a scale of 1–10, how much do you like ${NAME}?`

/** 1 · 0 · ♥ = 10. There is no other outcome. */
const TARGETS: ReelSymbol[] = ['1', '0', '♥']
/** Left, middle, right: each reel lands later than the last, the right one slowest. */
const SPINS: Array<Pick<ReelSpin, 'duration' | 'distance' | 'teasers'>> = [
  { duration: 1500, distance: 18, teasers: ['3', '2'] },
  { duration: 2300, distance: 27, teasers: ['2', '1'] },
  { duration: 3500, distance: 40, teasers: ['4', '3', '2', '1'] },
]
const REDUCED_SPIN_MS = [500, 800, 1100]

const LINES = {
  idle: "Go ahead. Try your luck. Or don't.",
  spinning: 'Come on... come on...',
  respin: ["Again? It won't change.", 'Spin it all you like.', 'Same machine. Same answer.'],
  stop: [
    'Trying to stop it early? Cute.',
    'STOP is just for decoration.',
    'The reels already decided.',
    "Nice try. It's rigged. For you.",
  ],
  jackpot: 'Jackpot! You hit the only number I was hoping for.',
  again: ['Still 10. The machine agrees with me.', 'Told you. 10, every single time.', "10 again. I'd call that fate."],
}
const BUBBLES = ['NICE TRY!', 'NOPE!', 'NICE TRY!', 'DENIED!']
const BUBBLE_MS = 1100
const LEVER_RESET_MS = 900
const TICK_GAP_MS = 55

const cycle = <T,>(list: readonly T[], n: number): T => list[n % list.length]

const BUTTON_ROW =
  'flex h-[56px] w-full max-w-[560px] shrink-0 justify-center short:h-[48px] lg:h-[64px] lg:max-w-[672px]'

/** Q2 "Lucky in Love": a slot machine that always lands on 1 · 0 · ♥. */
export function SlotScreen({ level, stage, onDone }: StepProps) {
  const reduced = useReducedMotion() ?? false
  const [state, setState] = useState<SlotState>('idle')
  const [faces, setFaces] = useState<ReelSymbol[]>(['?', '?', '?'])
  const [line, setLine] = useState(LINES.idle)
  const [typed, setTyped] = useState(false)
  const [bubble, setBubble] = useState<{ id: number; text: string } | null>(null)

  const reels = useRef<Array<ReelHandle | null>>([])
  const lever = useRef<LeverHandle>(null)
  const confetti = useRef<ConfettiHandle>(null)
  const machineRef = useRef<HTMLDivElement>(null)
  const [cabScope, animate] = useAnimate<HTMLDivElement>()
  const timers = useRef(new Set<number>())
  // read by async spin code and callbacks without re-subscribing
  const live = useRef({
    state: 'idle' as SlotState,
    spins: 0,
    jackpots: 0,
    stops: 0,
    bubbles: 0,
    done: false,
    alive: true,
    ticks: [0, 0, 0],
  })

  useEffect(() => {
    preloadPlayerPhoto()
    const s = live.current
    const pending = timers.current
    s.alive = true
    return () => {
      s.alive = false
      pending.forEach((id) => window.clearTimeout(id))
      pending.clear()
    }
  }, [])

  const later = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id)
      fn()
    }, ms)
    timers.current.add(id)
  }, [])

  const shake = useCallback(
    (px: number) => {
      if (reduced || !cabScope.current) return
      void animate(cabScope.current, { x: [0, -px, px, -px / 2, 0] }, { duration: 0.18, ease: stepped(4) })
    },
    [reduced, animate, cabScope],
  )

  const spinReels = useCallback(async () => {
    const s = live.current
    await Promise.all(
      TARGETS.map((target, i) => {
        const reel = reels.current[i]
        if (!reel) return Promise.resolve()
        const onTick = () => {
          const now = performance.now()
          if (now - s.ticks[i] < TICK_GAP_MS) return
          s.ticks[i] = now
          sfx.tick(i)
        }
        const plan: ReelSpin = reduced
          ? { target, duration: REDUCED_SPIN_MS[i], distance: 0, teasers: [], reduced: true }
          : { target, ...SPINS[i], reduced: false, onTick }
        return reel.spin(plan).then(() => {
          if (!s.alive) return
          setFaces((prev) => prev.map((face, j) => (j === i ? target : face)))
          sfx.reelStop()
          shake(2)
        })
      }),
    )
    if (!s.alive) return

    // every spin is a jackpot
    s.state = 'jackpot'
    const first = s.jackpots === 0
    s.jackpots++
    setState('jackpot')
    setBubble(null)
    setLine(first ? LINES.jackpot : cycle(LINES.again, s.jackpots - 2))
    sfx.jackpot()
    const box = machineRef.current?.getBoundingClientRect()
    if (box) confetti.current?.burst(box.left + box.width / 2, box.top + box.height / 2, 70)
    confetti.current?.shower(3200)
    later(() => {
      if (live.current.state === 'jackpot') lever.current?.reset()
    }, LEVER_RESET_MS)
  }, [reduced, shake, later])

  const pull = useCallback(() => {
    const s = live.current
    if (s.state === 'spinning' || s.done) return
    const first = s.spins === 0
    s.spins++
    s.state = 'spinning'
    s.stops = 0
    setState('spinning')
    setTyped(true)
    setBubble(null)
    setLine(first ? LINES.spinning : cycle(LINES.respin, s.spins - 2))
    lever.current?.pull()
    confetti.current?.clear()
    sfx.clunk()
    shake(3)
    void spinReels()
  }, [shake, spinReels])

  /** STOP does nothing to the reels. It only gets teased. */
  const pressStop = () => {
    const s = live.current
    if (s.state !== 'spinning') return
    const n = s.stops++
    const id = ++s.bubbles
    setLine(cycle(LINES.stop, n))
    setBubble({ id, text: cycle(BUBBLES, n) })
    later(() => setBubble((b) => (b?.id === id ? null : b)), BUBBLE_MS)
    sfx.nope()
    shake(2)
  }

  const finish = () => {
    const s = live.current
    if (s.state !== 'jackpot' || s.done) return
    s.done = true
    sfx.start()
    onDone({ score: 10 })
  }

  const jackpot = state === 'jackpot'
  const status = state === 'idle' ? 'PULL TO PLAY' : state === 'spinning' ? 'SPINNING...' : 'WINNER: YOU'
  const buttonText = 'flex items-center gap-3 font-pixel text-[15px] leading-none short:text-[13px] lg:text-[18px]'

  return (
    <div className="screen" data-testid="screen-q2" data-state={state}>
      <Hud left={`LEVEL ${level}`} right="PLAYER 2" lives={jackpot ? 5 : livesFor(level)} />

      {/* two-line logo on phones, as on the concept; one line on short screens and desktop */}
      <div className="mt-4 flex shrink-0 flex-col items-center short:mt-3 lg:mt-[clamp(14px,3.4dvh,34px)]">
        <GameTitle size="stacked" className="short:hidden lg:hidden" />
        <GameTitle size="compact" className="hidden short:block lg:block" />
        <Tagline pixel className="mt-3 short:mt-2">
          {stageLabel(level, jackpot ? 'jackpot' : stage)}
        </Tagline>
      </div>

      <div
        className={`px-panel ${jackpot ? 'px-panel--gold' : ''} mt-[30px] w-full max-w-[560px] shrink-0 p-5 short:mt-5 short:px-4 short:py-[14px] lg:max-w-[672px] lg:px-8 lg:py-6 ${typed ? '' : 'cursor-pointer'}`}
        onClick={() => setTyped(true)}
      >
        <span className="px-tag">{PLAYER_NAME} SAYS</span>
        <p className="font-vt text-[34px] leading-none whitespace-pre-line text-cream short:text-[30px] md:text-[40px] lg:text-[42px]">
          <span className="sr-only">{QUESTION_TEXT}</span>
          <span aria-hidden="true">
            <TypedText segments={QUESTION} speed={34} startDelay={650} instant={typed} onDone={() => setTyped(true)} />
          </span>
        </p>
      </div>

      <div
        ref={cabScope}
        className="relative mt-[30px] flex w-full max-w-[560px] shrink-0 gap-[10px] short:mt-[18px] lg:max-w-[672px] lg:gap-3"
      >
        <div
          ref={machineRef}
          className="px-panel px-panel--cabinet min-w-0 flex-1 px-3 pt-3 pb-[14px] short:p-[10px] lg:p-4"
        >
          <Marquee state={state} />
          <div className="slot-reels" aria-hidden="true">
            {TARGETS.map((_, i) => (
              <SlotReel
                key={i}
                ref={(handle) => {
                  reels.current[i] = handle
                }}
                face={faces[i]}
                gold={jackpot}
                testId={`reel-${i + 1}`}
              />
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between px-1 font-pixel text-[9px] leading-none text-blush short:mt-2 lg:text-[11px]">
            <span className="flex items-center gap-[6px]">
              CREDITS
              <span className="flex gap-[2px]" aria-hidden="true">
                {[0, 1, 2].map((i) => (
                  <PixelHeart key={i} variant="mini" tone="pink" size={7} />
                ))}
              </span>
            </span>
            <span>{status}</span>
          </div>
        </div>

        <SlotLever ref={lever} onPull={pull} disabled={state === 'spinning'} />

        <AnimatePresence>
          {bubble && (
            <motion.div
              key={bubble.id}
              role="status"
              className="absolute top-[54px] right-[44px] z-20 border-[3px] border-gold bg-wine-950 px-[9px] pt-2 pb-[7px] font-pixel text-[10px] leading-none whitespace-nowrap text-gold shadow-[3px_3px_0_rgb(0_0_0/0.5)] short:top-[44px] lg:top-[62px] lg:right-[52px]"
              initial={{ scale: 0.3, opacity: 0, y: 6 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10, transition: { duration: 0.25, ease: stepped(3) } }}
              transition={{ type: 'spring', stiffness: 700, damping: 16 }}
            >
              {bubble.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* pull / stop sit above Arnav's reaction; on a jackpot CONTINUE comes after it (concept C) */}
      {!jackpot && (
        <div className={`mt-5 short:mt-[14px] lg:mt-6 ${BUTTON_ROW}`}>
          {state === 'idle' ? (
            <PixelButton data-testid="btn-pull" onClick={pull} className="h-full w-[calc(100%-56px)]">
              <span className={buttonText}>
                <PixelSprite sprite={ARROW_RIGHT} tint="#ffffff" className="w-[8px] lg:w-[12px]" />
                PULL THE LEVER
              </span>
            </PixelButton>
          ) : (
            <PixelButton variant="dark" data-testid="btn-stop" onClick={pressStop} className="h-full w-[calc(100%-56px)]">
              <span className={buttonText}>
                <span className="inline-block size-[8px] bg-current lg:size-[10px]" aria-hidden="true" />
                STOP
              </span>
            </PixelButton>
          )}
        </div>
      )}

      {/* Arnav reacts: his photo (or pixel stand-in with a mood) and a speech box */}
      <div
        className={`${jackpot ? 'mt-5' : 'mt-[18px]'} flex w-full max-w-[560px] shrink-0 items-center gap-[14px] short:mt-3 lg:max-w-[672px] lg:gap-5`}
      >
        <PlayerPhoto size="sm" mood={jackpot ? 'love' : 'smug'} />
        <div className="flex min-h-[76px] flex-1 items-center border-[3px] border-blush bg-wine-950 px-3 py-[10px] font-vt text-[23px] leading-[1.05] text-cream short:min-h-[60px] short:text-[20px] lg:min-h-[92px] lg:px-4 lg:text-[26px]">
          <p aria-live="polite">
            <TypedText key={line} segments={[{ text: line }]} speed={22} caret={false} />
          </p>
        </div>
      </div>

      {jackpot && (
        <motion.div
          className={`mt-4 short:mt-3 lg:mt-6 ${BUTTON_ROW}`}
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.45, type: 'spring', stiffness: 520, damping: 15 }}
        >
          <PixelButton variant="gold" data-testid="btn-continue" onClick={finish} className="h-full w-[calc(100%-56px)]">
            <span className={buttonText}>
              CONTINUE
              <PixelSprite sprite={ARROW_RIGHT} tint="#0e0209" className="w-[8px] lg:w-[12px]" />
            </span>
          </PixelButton>
        </motion.div>
      )}

      <SlotFooter state={state} />

      <p className="sr-only" aria-live="polite">
        {jackpot ? 'Jackpot! The reels landed on 1, 0 and a heart: 10 out of 10.' : ''}
      </p>
      <PixelConfetti ref={confetti} variant="jackpot" className="z-30" />
    </div>
  )
}

/** "LUCKY IN LOVE" between bulbs that chase while spinning; "★ JACKPOT ★" flashes on a win. */
function Marquee({ state }: { state: SlotState }) {
  const mode = state === 'spinning' ? 'marquee-bulb--chase' : state === 'jackpot' ? 'marquee-bulb--flash' : ''
  const bulbs = (
    <span className="flex gap-[6px]" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <i key={i} className={`marquee-bulb ${mode}`} style={{ '--i': i } as CSSVars} />
      ))}
    </span>
  )
  return (
    <div className="flex items-center justify-between px-1 pt-[2px] pb-[10px] font-pixel text-[10px] leading-none text-gold short:pb-2 lg:text-[12px]">
      {bulbs}
      {state === 'jackpot' ? (
        <span className="jackpot-flash flex items-center gap-2">
          <PixelSprite sprite={STAR} size={10} />
          JACKPOT
          <PixelSprite sprite={STAR} size={10} />
        </span>
      ) : (
        <span>LUCKY IN LOVE</span>
      )}
      {bulbs}
    </div>
  )
}

const FOOTER: Record<SlotState, { top: string; bottom: string; tone: string }> = {
  idle: { top: 'ONE PULL · ONE ANSWER', bottom: 'ODDS OF LOSING: 0%', tone: 'text-gold' },
  spinning: { top: 'STOP BUTTON IS DECORATIVE', bottom: 'THE REELS KNOW THE ANSWER', tone: 'text-pink-light' },
  jackpot: { top: 'JACKPOT · 10/10', bottom: `PRIZE: ONE DATE WITH ${PLAYER_NAME}`, tone: 'text-gold' },
}

function SlotFooter({ state }: { state: SlotState }) {
  const { top, bottom, tone } = FOOTER[state]
  const arrow = state === 'idle' && <PixelSprite sprite={ARROW_DOWN} className="w-[7px] animate-blink lg:w-[14px]" />
  return (
    <div className="mt-auto flex shrink-0 flex-col items-center gap-[10px] pt-2 text-center font-pixel leading-none lg:gap-[14px]">
      <p className={`flex items-center gap-3 text-[10px] lg:text-[13px] ${tone}`}>
        {arrow}
        {top}
        {arrow}
      </p>
      <p className="text-[8px] text-blush lg:text-[11px]">{bottom}</p>
    </div>
  )
}
