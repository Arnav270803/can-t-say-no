import { motion, useAnimate, useMotionValue } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { DodgeFx } from '../components/DodgeFx'
import { GameTitle } from '../components/GameTitle'
import { Hud } from '../components/Hud'
import { OverlayPortal } from '../components/OverlayPortal'
import { PixelButton } from '../components/PixelButton'
import { PixelHeart } from '../components/PixelHeart'
import { PixelSprite } from '../components/PixelSprite'
import { Tagline } from '../components/Tagline'
import { ThinkAgainModal } from '../components/ThinkAgainModal'
import { TypedText, type TypedSegment } from '../components/TypedText'
import { PLAYER_NAME } from '../config'
import { bubbleBox, placeBubble } from '../lib/bubble'
import { boxFrom, boxGap, distanceToBox, pickDodgeSpot, readSafeInsets, viewportSize, type Insets } from '../lib/dodge'
import { stepped } from '../lib/easing'
import { C } from '../lib/palette'
import { preloadPlayerPhoto } from '../lib/photo'
import { sfx } from '../lib/sound'
import { ARROW_DOWN, ARROW_RIGHT } from '../lib/sprites'
import { livesFor, stageLabel } from '../lib/stage'
import type { Box, FxItem, Point, StepProps } from '../types'

/** idle: NO still works · warned: "THINK AGAIN" is up · armed: NO can never be pressed again */
type Phase = 'idle' | 'warned' | 'armed'

// breaks after "be" (two even lines on a phone); the \n is just a space on desktop
const QUESTION: TypedSegment[] = [
  { text: 'Will you be\n' },
  { text: 'my girl', className: 'text-gold' },
  { text: ' again?' },
]
const QUESTION_TEXT = QUESTION.map((s) => s.text)
  .join('')
  .replace(/\s+/g, ' ')
const TAUNTS = ['MISS!', 'CAN’T CATCH ME!', 'NOPE!', 'TRY YES ;)', '404: NO NOT FOUND']
/** stand-ins when a long taunt has no clean room */
const SHORT_TAUNTS = ['MISS!', 'NOPE!']
const YES_GROWTH = 0.1 // per dodge
const YES_MAX = 1.8
const FLEE_RADIUS = 120 // px between cursor and NO before it bolts
const MIN_DODGE_GAP_MS = 80
const FX_LIFETIME_MS = 900
const SPARK_COLORS = [C.pink, C.gold, C.blush, C.cream]
const RECENT_SPOTS = 3
/** Copy that NO lands on or within this many px of (its border and shadow) steps out of the way. */
const TEXT_CLEARANCE = 10
/** Hidden copy vanishes at once and comes back in a few pixel steps. */
const VEIL = { duration: 0 }
const UNVEIL = { duration: 0.24, ease: stepped(3) }

interface DodgeOptions {
  /** counts as an attempt: grows YES, bumps the HUD counter, shows a taunt */
  count: boolean
  mode: 'touch' | 'mouse'
  /** cursor movement just before the dodge (mouse) */
  heading?: Point | null
  /** skip the rate limit (intro hop, resize) */
  force?: boolean
}

const isPressKey = (key: string) => key === 'Enter' || key === ' ' || key === 'Spacebar'
const boxesOf = (selector: string): Box[] =>
  [...document.querySelectorAll(selector)].map((el) => el.getBoundingClientRect())
/** NO never lands on these (HUD, question dialog, sound toggle); YES is added separately. */
const avoidBoxes = () => boxesOf('[data-dodge-avoid]')
/** NO lands on these only when there is nowhere else (the small title). */
const softBoxes = () => boxesOf('[data-dodge-soft]')

export function QuestionScreen({ level, stage, onDone }: StepProps) {
  const [phase, setPhase] = useState<Phase>('idle')
  const [escaped, setEscaped] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [yesScale, setYesScale] = useState(1)
  const [yesMaxed, setYesMaxed] = useState(false)
  const [typed, setTyped] = useState(false)
  const [fx, setFx] = useState<FxItem[]>([])
  /** where the runaway NO landed last (top-left) */
  const [noSpot, setNoSpot] = useState<Point | null>(null)

  const noX = useMotionValue(0)
  const noY = useMotionValue(0)
  const [noScope, animate] = useAnimate<HTMLButtonElement>()
  const noInlineRef = useRef<HTMLButtonElement>(null)
  const yesRef = useRef<HTMLButtonElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const arenaRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  /** copy currently hidden because NO is sitting on it */
  const veiled = useRef({ title: false, hint: false })
  const timers = useRef(new Set<number>())
  // values the native event listeners read without re-subscribing
  const live = useRef({
    attempts: 0,
    yesScale: 1,
    lastDodge: 0,
    nextFxId: 1,
    won: false,
    insets: null as Insets | null,
    /** centres of the last few landing spots */
    recent: [] as Point[],
    /** last mouse position and the smoothed direction the cursor is moving */
    lastMove: null as { x: number; y: number; t: number } | null,
    heading: null as Point | null,
  })

  useEffect(() => {
    preloadPlayerPhoto()
    const pending = timers.current
    return () => pending.forEach((id) => window.clearTimeout(id))
  }, [])

  const spawnFx = useCallback((items: FxItem[]) => {
    setFx((prev) => [...prev, ...items])
    const ids = new Set(items.map((item) => item.id))
    const timer = window.setTimeout(() => {
      timers.current.delete(timer)
      setFx((prev) => prev.filter((item) => !ids.has(item.id)))
    }, FX_LIFETIME_MS)
    timers.current.add(timer)
  }, [])

  /** Where YES will sit at `scale` once centred in its row. */
  const yesBoxAt = useCallback((scale: number): Box | null => {
    const yes = yesRef.current
    const row = rowRef.current
    if (!yes || !row) return null
    const r = row.getBoundingClientRect()
    const w = yes.offsetWidth * scale
    const h = yes.offsetHeight * scale
    const cx = r.left + r.width / 2
    const cy = r.top + r.height / 2
    return { left: cx - w / 2, top: cy - h / 2, right: cx + w / 2, bottom: cy + h / 2 }
  }, [])

  /** YES may grow to 1.8x, or less if the arena can't fit it (leaving room for the dialog's border and shadow). */
  const yesCap = useCallback(() => {
    const yes = yesRef.current
    const arena = arenaRef.current
    if (!yes || !arena) return YES_MAX
    const fit = Math.min((arena.clientWidth - 24) / yes.offsetWidth, (arena.clientHeight - 40) / yes.offsetHeight)
    return Math.max(1.15, Math.min(YES_MAX, fit))
  }, [])

  const dodge = useCallback(
    (pointer: Point | null, { count, mode, heading = null, force = false }: DodgeOptions) => {
      const el = noScope.current
      if (!el) return
      const state = live.current
      const now = performance.now()
      if (!force && now - state.lastDodge < MIN_DODGE_GAP_MS) return
      state.lastDodge = now

      const size = { width: el.offsetWidth, height: el.offsetHeight }
      const current = { x: noX.get(), y: noY.get() }
      const nextAttempts = count ? state.attempts + 1 : state.attempts
      const cap = yesCap()
      const nextScale = count ? Math.min(cap, 1 + Math.max(0, nextAttempts - 1) * YES_GROWTH) : state.yesScale

      const avoid = avoidBoxes()
      const yesLater = yesBoxAt(nextScale)
      if (yesLater) avoid.push(yesLater)
      const yesNow = yesRef.current?.getBoundingClientRect()
      if (yesNow) avoid.push(yesNow)
      state.insets ??= readSafeInsets()

      const spot = pickDodgeSpot({
        viewport: viewportSize(),
        insets: state.insets,
        size,
        current,
        pointer,
        heading,
        avoid,
        soft: softBoxes(),
        recent: state.recent,
        mode,
      })
      state.recent = [...state.recent, { x: spot.x + size.width / 2, y: spot.y + size.height / 2 }].slice(
        -RECENT_SPOTS,
      )

      // teleport first, animate after: the finger is never on it when the tap lands
      noX.set(spot.x)
      noY.set(spot.y)
      setNoSpot({ x: spot.x, y: spot.y })
      // earlier taunts clear away (fading out): a new taunt replaces them, and one that
      // NO lands on goes instead of being half-covered
      const landing = boxFrom(spot.x, spot.y, size.width, size.height)
      setFx((prev) =>
        prev.filter((item) => item.kind !== 'bubble' || (!count && boxGap(bubbleBox(item), landing) >= 0)),
      )
      void animate(el, { scale: [0.3, 1.18, 1], opacity: [0.5, 1, 1] }, { duration: 0.28, ease: stepped(4) })

      const nextId = () => state.nextFxId++
      const cx = current.x + size.width / 2
      const cy = current.y + size.height / 2
      const items: FxItem[] = [
        { id: nextId(), kind: 'ghost', x: current.x, y: current.y, w: size.width, h: size.height },
        ...SPARK_COLORS.map((color, k): FxItem => {
          const angle = (k / SPARK_COLORS.length) * Math.PI * 2 + Math.random()
          return { id: nextId(), kind: 'spark', x: cx, y: cy, dx: Math.cos(angle) * 48, dy: Math.sin(angle) * 48, color }
        }),
      ]
      if (count) {
        // the taunt goes next to where NO was: never on YES or the dialog, and off the
        // HUD, the sound toggle and NO's new spot when there is room
        const dialog = dialogRef.current
        const bubbleSpace = {
          anchor: boxFrom(current.x, current.y, size.width, size.height),
          viewport: viewportSize(),
          insets: state.insets,
          hard: [
            ...(yesLater ? [yesLater] : []),
            ...(yesNow ? [yesNow] : []),
            ...(dialog ? [dialog, ...dialog.querySelectorAll('[data-dodge-avoid]')] : []).map((e) =>
              e.getBoundingClientRect(),
            ),
          ],
          soft: [...avoid, boxFrom(spot.x, spot.y, size.width, size.height)],
        }
        const wanted = TAUNTS[Math.max(0, nextAttempts - 2) % TAUNTS.length]
        // a long taunt with no clean room gives way to a short one
        const options = [wanted, ...SHORT_TAUNTS.filter((t) => t !== wanted)].map((text) => ({
          text,
          ...placeBubble({ text, ...bubbleSpace }),
        }))
        const bubble =
          options.find((o) => o.clean) ??
          options.reduce((a, b) =>
            b.hardOverlap < a.hardOverlap || (b.hardOverlap === a.hardOverlap && b.softOverlap < a.softOverlap) ? b : a,
          )
        items.push({ id: nextId(), kind: 'bubble', x: bubble.at.x, y: bubble.at.y, text: bubble.text })
        if (pointer) items.push({ id: nextId(), kind: 'ring', x: pointer.x, y: pointer.y })
        state.attempts = nextAttempts
        state.yesScale = nextScale
        setAttempts(nextAttempts)
        setYesScale(nextScale)
        setYesMaxed(nextScale >= cap - 0.001)
      }
      spawnFx(items)
      setEscaped(true)
      sfx.dodge()
    },
    [animate, noScope, noX, noY, spawnFx, yesBoxAt, yesCap],
  )

  // Once armed, every way of pressing NO makes it dodge instead.
  useEffect(() => {
    if (phase !== 'armed') return
    const el = noScope.current
    if (!el) return

    const center = (): Point => ({ x: noX.get() + el.offsetWidth / 2, y: noY.get() + el.offsetHeight / 2 })
    const block = (e: Event) => {
      e.preventDefault()
      e.stopPropagation()
    }
    const onPointerDown = (e: PointerEvent) => {
      block(e)
      const mode = e.pointerType === 'touch' ? 'touch' : 'mouse'
      dodge({ x: e.clientX, y: e.clientY }, { count: true, mode, heading: live.current.heading })
    }
    // preventDefault on a non-passive touchstart also cancels the click that would follow
    const onTouchStart = (e: TouchEvent) => {
      block(e)
      const t = e.changedTouches[0]
      dodge(t ? { x: t.clientX, y: t.clientY } : center(), { count: true, mode: 'touch' })
    }
    const onClick = (e: MouseEvent) => {
      block(e)
      dodge(center(), { count: true, mode: 'touch' })
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isPressKey(e.key)) return
      block(e)
      if (!e.repeat) dodge(center(), { count: true, mode: 'touch' })
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (isPressKey(e.key)) block(e)
    }
    const onFocus = () => dodge(center(), { count: true, mode: 'touch' })
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const state = live.current
      const now = performance.now()
      const p = { x: e.clientX, y: e.clientY }
      // smoothed cursor direction (unit steps, so one big jump can't outweigh the
      // real movement): NO flees the way the cursor is coming
      const last = state.lastMove
      const step = last ? Math.hypot(p.x - last.x, p.y - last.y) : 0
      if (last && now - last.t < 200 && step > 0) {
        const ux = (p.x - last.x) / step
        const uy = (p.y - last.y) / step
        state.heading = state.heading
          ? { x: state.heading.x * 0.6 + ux * 0.4, y: state.heading.y * 0.6 + uy * 0.4 }
          : { x: ux, y: uy }
      } else if (!last || now - last.t >= 200) {
        state.heading = null
      }
      state.lastMove = { ...p, t: now }
      if (distanceToBox(p, boxFrom(noX.get(), noY.get(), el.offsetWidth, el.offsetHeight)) < FLEE_RADIUS) {
        dodge(p, { count: true, mode: 'mouse', heading: state.heading })
      }
    }
    const onResize = () => {
      live.current.insets = null
      const box = boxFrom(noX.get(), noY.get(), el.offsetWidth, el.offsetHeight)
      const vp = viewportSize()
      const yes = yesBoxAt(live.current.yesScale)
      const blocked = [...avoidBoxes(), ...(yes ? [yes] : [])].some((b) => boxGap(box, b) < 8)
      const offscreen = box.left < 0 || box.top < 0 || box.right > vp.width || box.bottom > vp.height
      if (offscreen || blocked) dodge(null, { count: false, mode: 'touch', force: true })
      else setNoSpot({ x: noX.get(), y: noY.get() }) // the copy may have moved under it
    }

    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('touchstart', onTouchStart, { passive: false })
    el.addEventListener('mousedown', block)
    el.addEventListener('click', onClick)
    el.addEventListener('contextmenu', block)
    el.addEventListener('keydown', onKeyDown)
    el.addEventListener('keyup', onKeyUp)
    el.addEventListener('focus', onFocus)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('mousedown', block)
      el.removeEventListener('click', onClick)
      el.removeEventListener('contextmenu', block)
      el.removeEventListener('keydown', onKeyDown)
      el.removeEventListener('keyup', onKeyUp)
      el.removeEventListener('focus', onFocus)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('resize', onResize)
    }
  }, [phase, dodge, noScope, noX, noY, yesBoxAt])

  // Right after the pop-up closes, NO hops out of its slot on its own.
  useEffect(() => {
    if (phase !== 'armed' || escaped) return
    const id = window.setTimeout(() => dodge(null, { count: false, mode: 'touch', force: true }), 320)
    return () => window.clearTimeout(id)
  }, [phase, escaped, dodge])

  // Readable copy is never left half-covered: when NO or a taunt bubble lands on
  // (or right next to) the footer hint or the title, that copy hides until they
  // move on. Measured after layout, so it uses the hint's new wording (its width
  // changes with attempts and YES's size, hence those deps).
  useLayoutEffect(() => {
    const el = noScope.current
    const covers = fx.filter((item) => item.kind === 'bubble').map(bubbleBox)
    if (phase === 'armed' && el && noSpot) covers.push(boxFrom(noSpot.x, noSpot.y, el.offsetWidth, el.offsetHeight))
    const sync = (key: 'title' | 'hint', block: HTMLElement | null) => {
      if (!block) return
      const lines = [...block.children].map((line) => line.getBoundingClientRect())
      const hide = covers.some((c) => lines.some((line) => boxGap(c, line) < TEXT_CLEARANCE))
      if (veiled.current[key] === hide) return
      veiled.current[key] = hide
      void animate(block, { opacity: hide ? 0 : 1 }, hide ? VEIL : UNVEIL)
    }
    sync('title', titleRef.current)
    sync('hint', hintRef.current)
  }, [phase, noSpot, noScope, animate, fx, attempts, yesScale, yesMaxed])

  const pressNoFirstTime = () => {
    if (phase !== 'idle') return
    live.current.attempts = 1
    setAttempts(1)
    setPhase('warned')
    sfx.error()
  }

  const closeThinkAgain = useCallback(() => {
    const slot = noInlineRef.current?.getBoundingClientRect()
    if (slot) {
      noX.set(slot.left)
      noY.set(slot.top)
    }
    setPhase('armed')
    sfx.blip()
    yesRef.current?.focus({ preventScroll: true })
  }, [noX, noY])

  const pressYes = () => {
    if (live.current.won || phase === 'warned') return
    live.current.won = true
    sfx.win()
    // every press at NO counts as an attempt; all but the first (THINK AGAIN) made it run
    const tries = live.current.attempts
    onDone({ q1: { result: 'yes', noAttempts: tries, noDodges: Math.max(0, tries - 1) } })
  }

  const dodges = Math.max(0, attempts - 1)

  return (
    <div className="screen" data-testid="screen-question">
      <Hud left={`LEVEL ${level}`} right="PLAYER 2" lives={livesFor(level)}>
        <div className="mt-3 flex h-[1em] justify-center" aria-live="polite">
          {attempts > 0 && (
            <motion.p
              key={attempts}
              className="text-gold"
              initial={{ scale: 1.7 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 600, damping: 14 }}
            >
              NO ATTEMPTS: {attempts}
            </motion.p>
          )}
        </div>
      </Hud>

      {/* the runaway NO only covers the title when there is nowhere else to go, and then the title steps aside */}
      <div
        ref={titleRef}
        data-dodge-soft
        className="mt-[clamp(14px,3.4dvh,34px)] flex shrink-0 flex-col items-center tiny:hidden"
      >
        <GameTitle size="compact" />
        <Tagline className="mt-3">{stageLabel(level, stage)}</Tagline>
      </div>

      <div
        ref={dialogRef}
        data-dodge-avoid
        className={`px-panel mt-[clamp(30px,5dvh,52px)] w-full max-w-[560px] shrink-0 px-5 pt-7 pb-7 tiny:mt-6 tiny:pt-5 tiny:pb-4 lg:max-w-[672px] lg:px-8 lg:pt-9 lg:pb-9 ${typed ? '' : 'cursor-pointer'}`}
        onClick={() => setTyped(true)}
      >
        <span data-dodge-avoid className="px-tag">
          {PLAYER_NAME} SAYS
        </span>
        <p className="font-vt text-[34px] leading-none whitespace-pre-line text-cream short:text-[31px] min-[400px]:text-[38px] md:text-[48px] md:whitespace-normal lg:text-[56px]">
          <span className="sr-only">{QUESTION_TEXT}</span>
          <span aria-hidden="true">
            <TypedText
              segments={QUESTION}
              speed={38}
              startDelay={650}
              instant={typed}
              onDone={() => setTyped(true)}
            />
          </span>
        </p>
        {typed && <PixelSprite sprite={ARROW_DOWN} size={14} className="absolute right-4 bottom-3 animate-blink" />}
      </div>

      <motion.div
        className="mt-6 flex shrink-0 items-center gap-6 short:mt-4 tiny:hidden"
        animate={{ opacity: escaped ? 0 : 1 }}
        aria-hidden="true"
      >
        <PixelHeart variant="mini" tone="pink" size={14} className="opacity-60" />
        <PixelHeart variant="mini" tone="pink" size={7} className="opacity-40" />
        <PixelHeart tone="gold" size={27} className="animate-beat" />
        <PixelHeart variant="mini" tone="pink" size={7} className="opacity-40" />
        <PixelHeart variant="mini" tone="pink" size={14} className="opacity-60" />
      </motion.div>

      <div
        ref={arenaRef}
        className="relative flex min-h-[132px] w-full max-w-[560px] flex-1 items-center justify-center tiny:mt-4 tiny:min-h-[104px] lg:max-w-[672px]"
      >
        <motion.div
          ref={rowRef}
          className={escaped ? 'flex w-full justify-center' : 'grid w-full grid-cols-2 gap-4'}
          initial={false}
          animate={typed ? { opacity: 1, y: 0 } : { opacity: 0, y: 28 }}
          transition={{ type: 'spring', stiffness: 420, damping: 20 }}
          style={{ pointerEvents: typed ? 'auto' : 'none' }}
        >
          <motion.div
            layout="position"
            className={escaped ? 'w-[calc(50%-8px)]' : undefined}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
          >
            <motion.div
              className="relative z-10"
              animate={{ scale: yesScale }}
              transition={{ type: 'spring', stiffness: 420, damping: 10 }}
            >
              <PixelButton
                ref={yesRef}
                data-testid="btn-yes"
                onClick={pressYes}
                aria-label="Yes"
                className="h-[112px] w-full short:h-[96px] tiny:h-[80px] md:h-[136px] lg:h-[160px]"
              >
                <PixelSprite
                  sprite={ARROW_RIGHT}
                  className="absolute top-1/2 left-4 w-[12px] -translate-y-1/2 animate-blink lg:left-5 lg:w-[16px]"
                />
                <span className="font-pixel text-[32px] leading-none text-px-shadow-sm md:text-[40px] lg:text-[48px]">
                  YES
                </span>
                <span className="mt-3 px-3 text-center font-vt text-[19px] leading-none tracking-[0.08em] uppercase short:mt-2 lg:text-[23px]">
                  {dodges >= 2 ? 'only option' : 'player 2 ready'}
                </span>
              </PixelButton>
            </motion.div>
          </motion.div>

          {phase !== 'armed' && (
            <PixelButton
              ref={noInlineRef}
              data-testid="btn-no"
              variant="dark"
              onClick={pressNoFirstTime}
              aria-label="No"
              className="h-[112px] w-full short:h-[96px] tiny:h-[80px] md:h-[136px] lg:h-[160px]"
            >
              <span className="font-pixel text-[28px] leading-none md:text-[34px] lg:text-[40px]">NO</span>
              <span className="mt-3 font-vt text-[19px] leading-none tracking-[0.12em] uppercase short:mt-2 lg:text-[23px]">
                nice try
              </span>
            </PixelButton>
          )}
        </motion.div>
      </div>

      <Hint
        textRef={hintRef}
        phase={phase}
        dodges={dodges}
        growth={Math.round((yesScale - 1) * 100)}
        maxed={yesMaxed}
      />

      {phase === 'armed' && (
        <OverlayPortal>
          <motion.button
            ref={noScope}
            type="button"
            data-testid="btn-no-runner"
            aria-label="No (it runs away)"
            className="px-btn px-btn--dark pointer-events-auto fixed top-0 left-0 z-40 h-[76px] w-[124px] md:h-[92px] md:w-[148px] lg:h-[108px] lg:w-[176px]"
            style={{ x: noX, y: noY }}
          >
            <span className="font-pixel text-[22px] leading-none md:text-[26px] lg:text-[30px]">NO</span>
            <span className="mt-2 font-vt text-[17px] leading-none tracking-[0.12em] uppercase lg:text-[20px]">
              catch me
            </span>
          </motion.button>
        </OverlayPortal>
      )}

      <DodgeFx items={fx} />
      <ThinkAgainModal open={phase === 'warned'} onClose={closeThinkAgain} />
    </div>
  )
}

interface HintProps {
  phase: Phase
  dodges: number
  growth: number
  maxed: boolean
  /** the screen fades the hint out while NO sits on it */
  textRef: Ref<HTMLDivElement>
}

function Hint({ phase, dodges, growth, maxed, textRef }: HintProps) {
  let top = 'CHOOSE WISELY'
  let bottom = 'INSERT HEART TO CONTINUE'
  if (phase === 'armed' && dodges === 0) {
    top = 'WARNING: NO IS SHY'
    bottom = 'IT RUNS AWAY FROM YOU'
  } else if (phase === 'armed' && maxed) {
    top = 'YES IS MAXED OUT'
    bottom = 'JUST TAP IT ;)'
  } else if (phase === 'armed') {
    top = `NO ESCAPED! · YES +${growth}%`
    bottom = 'THERE IS ONLY ONE WAY OUT'
  }

  return (
    <div
      ref={textRef}
      className="mt-4 flex min-h-[40px] shrink-0 flex-col items-center justify-center gap-[10px] text-center font-pixel leading-none lg:min-h-[52px] lg:gap-[14px]"
    >
      <p className="flex items-center gap-3 text-[10px] text-gold lg:text-[13px]">
        {phase !== 'armed' && <PixelSprite sprite={ARROW_DOWN} className="w-[7px] animate-blink lg:w-[14px]" />}
        {top}
        {phase !== 'armed' && <PixelSprite sprite={ARROW_DOWN} className="w-[7px] animate-blink lg:w-[14px]" />}
      </p>
      <p className="text-[8px] text-blush lg:text-[11px]">{bottom}</p>
    </div>
  )
}
