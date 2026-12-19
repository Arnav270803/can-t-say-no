import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { GameTitle } from '../components/GameTitle'
import { Hud } from '../components/Hud'
import { PixelButton } from '../components/PixelButton'
import { PixelHeart } from '../components/PixelHeart'
import { PixelSprite } from '../components/PixelSprite'
import { PlayerPhoto } from '../components/PlayerPhoto'
import { Tagline } from '../components/Tagline'
import { TypedText, type TypedSegment } from '../components/TypedText'
import { PLAYER_NAME } from '../config'
import {
  CAR_RISE,
  NODE_AT,
  mapArt,
  measureGeometry,
  pathOf,
  pointAt,
  roadPaths,
  sharedLength,
  type MapGeometry,
  type Rect,
  type Size,
} from '../lib/dateMap'
import { SHOW_TIMES, STOP_NAME, TIME_NAME, isCompletePick, isMapStop, ticketLabel } from '../lib/datePlan'
import { stepped } from '../lib/easing'
import { C } from '../lib/palette'
import { preloadPlayerPhoto } from '../lib/photo'
import { sfx } from '../lib/sound'
import { ARROW_DOWN, ARROW_RIGHT, ARROW_UP, CAR, CLAPPER, GIFT, MOMOS, STAR, SUITCASE, type Sprite } from '../lib/sprites'
import { livesFor, stageLabel } from '../lib/stage'
import type { DateStop, ShowTime, StepProps } from '../types'

/** select: nothing picked yet · driving · showtime: at the movies, no time yet · arrived: the plan is set */
type MapState = 'select' | 'driving' | 'showtime' | 'arrived'

const PROMPT: TypedSegment[] = [{ text: 'Pick our ' }, { text: 'first date', className: 'text-gold' }, { text: '.' }]

/** before her first pick: the next one after ~5 s without a tap */
const IDLE_LINES = [
  'Take your time. All four end with me, so pick your favourite adventure.',
  "Still deciding? I'll wait. I've been practising.",
  'No tricks here. Whatever you tap is the plan. Promise.',
]
/** hovering a stop on desktop, or tapping it (while the car drives there) */
const TEASES: Record<DateStop, string> = {
  movie: 'Hovering on the movie? I already picked the snacks.',
  travel: 'Road trip? I call shotgun next to you.',
  mkt: "Majnu ka Tila? I'll order the momos, you pick the cafe.",
  dealer: "Dealer's choice? Brave. I have plans.",
}
/** when the car arrives */
const STOP_LINES: Record<Exclude<DateStop, 'movie'>, string> = {
  travel: "You, me, and a window seat. I'll fight you for it. (You can have it.)",
  mkt: "Momos, laphing, prayer flags and you. That's a full heart bar.",
  dealer: "Trusting me with the surprise? Bold. I won't let you down.",
}
const MOVIE_LINES: Record<ShowTime, string> = {
  noon: 'Noon movie. Popcorn for breakfast. I respect the chaos.',
  evening: "Evening show. I'll share my popcorn. That's basically a proposal.",
  night: "Night movie. I'll save you the seat next to me.",
}

/** A plan on this map (older saved picks, e.g. coffee, aren't on it any more). */
type MapPick = { pick: DateStop; showtime?: ShowTime }

/** A finished plan, or null while the movie still needs a showtime. */
const pickOf = (stop: DateStop, time: ShowTime | null): MapPick | null =>
  stop !== 'movie' ? { pick: stop } : time ? { pick: stop, showtime: time } : null

const reactionTo = (date: MapPick): string =>
  date.pick === 'movie' ? (date.showtime ? MOVIE_LINES[date.showtime] : TEASES.movie) : STOP_LINES[date.pick]

interface StopInfo {
  stop: DateStop
  icon: Sprite
  sub?: string
  /** accessible name */
  name: string
}

const MAP_STOPS: StopInfo[] = [
  { stop: 'dealer', icon: GIFT, name: 'Dealer’s choice: a surprise' },
  { stop: 'movie', icon: CLAPPER, name: 'Movie date' },
  { stop: 'mkt', icon: MOMOS, sub: 'momos & cafes', name: 'Majnu ka Tila: momos and cafes' },
  { stop: 'travel', icon: SUITCASE, sub: 'some place, just us', name: 'Travel together: some place, just us' },
]
const ICON: Record<DateStop, Sprite> = { movie: CLAPPER, travel: SUITCASE, mkt: MOMOS, dealer: GIFT }

const IDLE_MS = 5000
const SPEED = 240 // px per second
const STEP_PX = 6 // the car hops along in whole steps, like an 8-bit sprite
const LEG_SECONDS = { min: 0.45, max: 2.4 }
const PUTT_MS = 115

const WIDE = 'w-full max-w-[560px] lg:max-w-[672px]'
const LABEL = 'map-label px-[5px] py-[3px] text-[8px] short:text-[7px] lg:px-[6px] lg:py-1 lg:text-[10px]'

/**
 * Q3 "Date Map": she taps a stop and a pixel car drives there along stepped
 * roads, which turn gold behind it. Completely fair: nothing dodges, nothing is
 * preselected, and whatever she picks (and re-picks) is the plan.
 */
export function DateMapScreen({ level, stage, saved, onUpdate, onDone }: StepProps) {
  const reduced = useReducedMotion() ?? false
  // back here again (PLAY AGAIN)? the plan she made is still on the map (if it's a stop on this map)
  const [restored] = useState((): MapPick | null => {
    const q3 = saved.q3
    return isCompletePick(q3) && isMapStop(q3.pick) ? { pick: q3.pick, showtime: q3.showtime } : null
  })
  const [state, setState] = useState<MapState>(restored ? 'arrived' : 'select')
  const [target, setTarget] = useState<DateStop | null>(restored?.pick ?? null)
  const [time, setTime] = useState<ShowTime | null>(restored?.showtime ?? null)
  /** after the first arrival the ticket and CONTINUE take the big dialog's place */
  const [planned, setPlanned] = useState(restored !== null)
  const [touched, setTouched] = useState(restored !== null)
  const [line, setLine] = useState(restored ? reactionTo(restored) : IDLE_LINES[0])
  const [idle, setIdle] = useState(0)
  const [pokes, setPokes] = useState(0)
  const [hover, setHover] = useState<DateStop | null>(null)
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })

  const mapRef = useRef<HTMLDivElement>(null)
  const carRef = useRef<HTMLDivElement>(null)
  const trailRef = useRef<SVGPathElement>(null)
  const geo = useRef<MapGeometry | null>(null)
  /** px along live.route */
  const dist = useMotionValue(0)
  // read by the async drive and DOM callbacks without re-subscribing
  const live = useRef({
    alive: true,
    done: false,
    token: 0,
    target: (restored?.pick ?? null) as DateStop | null,
    time: (restored?.showtime ?? null) as ShowTime | null,
    /** where the car stands: a stop, 'home' beside START, or null while it drives */
    parked: (restored?.pick ?? 'home') as DateStop | 'home' | null,
    /** the route it's on (they all leave START the same way) */
    route: (restored?.pick ?? 'dealer') as DateStop,
    trail: restored !== null,
    anim: null as ReturnType<typeof animate> | null,
    putt: 0,
  })

  useEffect(() => {
    preloadPlayerPhoto()
    const s = live.current
    s.alive = true
    return () => {
      s.alive = false
      s.token++
      s.anim?.stop()
      window.clearInterval(s.putt)
    }
  }, [])

  /** Puts the car where `dist` says and draws the gold road behind it (straight to the DOM, every step). */
  const paint = useCallback(() => {
    const g = geo.current
    const car = carRef.current
    const trail = trailRef.current
    if (!g || !car || !trail) return
    const s = live.current
    const points = g.routes[s.route]
    const d = dist.get()
    const p = pointAt(points, d)
    // a 1px engine shudder on every other step while it drives
    const shudder = s.parked === null && Math.floor(d / STEP_PX) % 2 === 1 ? 1 : 0
    car.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y) - shudder}px) translate(-50%, -${CAR_RISE * 100}%)`
    car.style.visibility = 'visible'
    trail.setAttribute('d', s.trail ? pathOf(points, d) : '')
  }, [dist])

  useLayoutEffect(() => dist.on('change', paint), [dist, paint])

  /** Reads the map's size and where its tiles and signs ended up, then works out the roads and parking spots. */
  const measure = useCallback(() => {
    const map = mapRef.current
    const car = carRef.current
    const tile = map?.querySelector('[data-start-tile]')
    if (!map || !car || !tile) return
    const w = map.clientWidth
    const h = map.clientHeight
    if (!w || !h) return
    const origin = map.getBoundingClientRect()
    const rectOf = (el: Element, grow = 0): Rect => {
      const r = el.getBoundingClientRect()
      return {
        left: r.left - origin.left - grow,
        top: r.top - origin.top - grow,
        right: r.right - origin.left + grow,
        bottom: r.bottom - origin.top + grow,
      }
    }
    // data-block="n": a tile, sign or chip row the parked car keeps clear of (n: px of ring around it)
    const blockersOf = (stop: DateStop) =>
      [...map.querySelectorAll<HTMLElement>(`[data-stop="${stop}"] [data-block]`)].map((el) =>
        rectOf(el, Number(el.dataset.block) || 0),
      )
    const g = measureGeometry(
      { w, h },
      { dealer: blockersOf('dealer'), movie: blockersOf('movie'), mkt: blockersOf('mkt'), travel: blockersOf('travel') },
      rectOf(tile),
      { w: car.offsetWidth, h: car.offsetHeight },
    )
    geo.current = g
    setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }))
    // a parked car moves with the map (a driving one finishes its drive first)
    const s = live.current
    if (s.parked !== null) {
      dist.set(s.parked === 'home' ? g.home : g.park[s.parked])
      paint()
    }
  }, [dist, paint])

  useLayoutEffect(() => {
    const map = mapRef.current
    if (!map) return
    let alive = true
    const observer = new ResizeObserver(() => measure())
    observer.observe(map)
    map.querySelectorAll('[data-block], [data-start-tile], [data-testid="car"]').forEach((el) => observer.observe(el))
    void document.fonts?.ready.then(() => {
      if (alive) measure()
    })
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [measure])

  // before her first pick, Arnav fills the silence every ~5 s without a tap
  useEffect(() => {
    if (touched) return
    const id = window.setTimeout(() => setIdle((n) => n + 1), IDLE_MS)
    return () => window.clearTimeout(id)
  }, [touched, idle, pokes])

  const engine = useCallback((on: boolean) => {
    const s = live.current
    window.clearInterval(s.putt)
    s.putt = 0
    if (!on) return
    sfx.putt()
    s.putt = window.setInterval(() => sfx.putt(), PUTT_MS)
  }, [])

  /** The car is at `stop`: the plan is set (or, at the movies, waits for a showtime). */
  const settle = useCallback(
    (stop: DateStop) => {
      const s = live.current
      s.parked = stop
      s.route = stop
      const pick = pickOf(stop, s.time)
      setState(pick ? 'arrived' : 'showtime')
      setPlanned(true)
      setLine(pick ? reactionTo(pick) : TEASES.movie)
      // straight into the run's results, so the win screen (and a replay) can show it
      if (pick) onUpdate({ q3: pick })
    },
    [onUpdate],
  )

  const driveTo = useCallback(
    async (stop: DateStop) => {
      const s = live.current
      const token = ++s.token
      s.anim?.stop()
      s.anim = null
      s.trail = true
      const g = geo.current
      if (!g || reduced) {
        // no drive to watch: the car is simply there, the road behind it already gold
        engine(false)
        if (g) {
          s.route = stop
          dist.set(g.park[stop])
          paint()
        }
        sfx.arrive()
        settle(stop)
        return
      }
      s.parked = null
      setState('driving')
      // back up to where the two routes part, then on to the stop
      const legs: Array<{ route: DateStop; to: number }> = []
      const fork = sharedLength(g.routes[s.route], g.routes[stop])
      if (dist.get() > fork + 0.5) legs.push({ route: s.route, to: fork })
      legs.push({ route: stop, to: g.park[stop] })
      engine(true)
      for (const leg of legs) {
        s.route = leg.route
        paint()
        const span = Math.abs(leg.to - dist.get())
        if (span < 1) continue
        s.anim = animate(dist, leg.to, {
          duration: Math.min(LEG_SECONDS.max, Math.max(LEG_SECONDS.min, span / SPEED)),
          ease: stepped(Math.max(1, Math.round(span / STEP_PX))),
        })
        await s.anim
        if (token !== s.token || !s.alive) return
      }
      s.anim = null
      engine(false)
      sfx.arrive()
      settle(stop)
      // the map was resized mid-drive: park on the new layout
      const now = geo.current
      if (now && now !== g) {
        dist.set(now.park[stop])
        paint()
      }
    },
    [reduced, dist, paint, engine, settle],
  )

  /** Her pick, honoured exactly: a stop, or the movies at a showtime (a chip). */
  const choose = (stop: DateStop, pickedTime: ShowTime | null = null) => {
    const s = live.current
    if (s.done) return
    const onTheWay = s.target === stop && s.parked === null
    s.target = stop
    s.time = stop === 'movie' ? pickedTime : null
    setTarget(stop)
    setTime(s.time)
    setTouched(true)
    setHover(null)
    sfx.blip()
    if (s.parked === stop) {
      // already here: a showtime chip, or MOVIE DATE again to change the showtime
      settle(stop)
      return
    }
    setLine(TEASES[stop])
    if (!onTheWay) void driveTo(stop)
  }

  const finish = () => {
    const s = live.current
    if (s.done || !s.target || s.parked !== s.target) return
    const pick = pickOf(s.target, s.time)
    if (!pick) return
    s.done = true
    sfx.start()
    onDone({ q3: pick })
  }

  const roads = useMemo(() => (size.w > 0 ? roadPaths(size) : []), [size])

  const arrived = state === 'arrived'
  const shown = hover ? TEASES[hover] : touched ? line : IDLE_LINES[idle % IDLE_LINES.length]
  const mapTag =
    !target || state === 'select'
      ? 'WORLD 3-1 · PICK A STOP'
      : `${state === 'driving' ? 'EN ROUTE' : 'ARRIVED'} · ${STOP_NAME[target]}`
  const ticket =
    target === 'movie' && !time ? `${STOP_NAME.movie} · SHOWTIME?` : target ? ticketLabel({ pick: target, showtime: time ?? undefined }) : ''
  const bubble =
    arrived && target === 'movie' && time
      ? { text: `${TIME_NAME[time]} SHOW`, icon: STAR, iconClass: 'w-[10px]' }
      : state === 'showtime'
        ? { text: 'PICK A SHOWTIME', icon: ARROW_UP, iconClass: 'w-[7px] lg:w-[14px]' }
        : null
  const announce =
    arrived && target
      ? `Date set: ${ticket}.`
      : state === 'showtime'
        ? 'Arrived at the movies. Pick a showtime: noon, evening or night.'
        : ''

  return (
    <div className="screen" data-testid="screen-q3" data-state={state} onPointerDownCapture={() => !touched && setPokes((n) => n + 1)}>
      <Hud left={`LEVEL ${level}`} right="PLAYER 2" lives={livesFor(level)} />

      {/* two-line logo on phones, as on the concept; one line on short screens and desktop */}
      <div className="mt-[10px] flex shrink-0 flex-col items-center short:mt-2 lg:mt-4">
        <GameTitle size="snug" className="short:hidden lg:hidden" />
        <GameTitle size="compact" className="hidden short:block lg:block" />
        <Tagline pixel small className="mt-2 short:mt-[6px] lg:mt-3">
          {stageLabel(level, arrived ? 'destination set' : stage)}
        </Tagline>
      </div>

      {planned ? (
        <p className="mt-[10px] shrink-0 font-pixel text-[10px] leading-none text-cream short:mt-2 short:text-[9px] lg:mt-3 lg:text-[13px]">
          PICK OUR <span className="text-gold">FIRST DATE</span>.
        </p>
      ) : (
        <div
          className={`px-panel mt-6 shrink-0 px-[18px] pt-3 pb-[11px] short:mt-5 short:pt-[10px] short:pb-[9px] lg:mt-8 lg:px-7 lg:py-5 ${WIDE}`}
        >
          <span className="px-tag">{PLAYER_NAME} SAYS</span>
          <p className="font-vt text-[30px] leading-none text-cream short:text-[26px] lg:text-[44px]">
            <span className="sr-only">Pick our first date.</span>
            <span aria-hidden="true">
              <TypedText segments={PROMPT} speed={34} startDelay={650} />
            </span>
          </p>
        </div>
      )}

      <div
        ref={mapRef}
        className={`date-map ${arrived ? 'date-map--gold' : ''} relative mt-[18px] max-h-[480px] min-h-[240px] flex-1 overflow-hidden short:mt-4 lg:mt-6 ${WIDE}`}
      >
        <svg
          className="absolute inset-0 size-full"
          viewBox={`0 0 ${Math.max(1, size.w)} ${Math.max(1, size.h)}`}
          shapeRendering="crispEdges"
          aria-hidden="true"
        >
          {size.w > 0 && <MapArt size={size} />}
          {roads.map((d, i) => (
            <path key={i} d={d} fill="none" stroke={C.wine600} strokeWidth={8} />
          ))}
          <path ref={trailRef} fill="none" stroke={C.gold} strokeWidth={8} />
        </svg>

        <p className="pointer-events-none absolute top-2 left-[10px] z-30 font-pixel text-[8px] leading-none text-gold lg:top-3 lg:left-[14px] lg:text-[10px]">
          {mapTag}
        </p>

        {/* under the stops, so it slips behind a tile it drives through; placed by paint() */}
        <div ref={carRef} data-testid="car" aria-hidden="true" className="pointer-events-none invisible absolute top-0 left-0 z-10">
          <PixelSprite sprite={CAR} className="block w-[48px] lg:w-[64px]" />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-20 flex w-max -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[5px] short:gap-1 lg:gap-[6px]"
          style={{ left: `${NODE_AT.start.x}%`, top: `${NODE_AT.start.y}%` }}
        >
          <span data-start-tile className="map-start flex size-[28px] items-center justify-center short:size-[24px] lg:size-[34px]">
            <PixelHeart tone="cream" className="w-[18px] lg:w-[27px]" />
          </span>
          <span className={`${LABEL} text-pink-light`}>START</span>
        </div>

        {MAP_STOPS.map((info) => (
          <MapStop
            key={info.stop}
            info={info}
            hot={target === info.stop && state !== 'select'}
            chosen={arrived && target === info.stop}
            onPick={() => choose(info.stop)}
            onHover={setHover}
          >
            {info.stop === 'movie' && (
              <ShowTimes
                lit={target === 'movie' ? time : null}
                calling={state === 'showtime'}
                onPick={(t) => choose('movie', t)}
              />
            )}
          </MapStop>
        ))}

        <AnimatePresence>
          {bubble && (
            <motion.p
              key={bubble.text}
              className="map-bubble pointer-events-none absolute right-[10px] bottom-3 z-30 flex items-center gap-[6px] px-[9px] pt-2 pb-[7px] font-pixel text-[9px] leading-none whitespace-nowrap text-gold short:bottom-[6px] short:pt-[6px] short:pb-[5px] short:text-[8px] lg:right-[14px] lg:bottom-4 lg:gap-2 lg:text-[11px]"
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.15 } }}
              transition={{ type: 'spring', stiffness: 700, damping: 18 }}
            >
              <PixelSprite sprite={bubble.icon} className={bubble.iconClass} />
              {bubble.text}
              <PixelSprite sprite={bubble.icon} className={bubble.iconClass} />
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {planned && target && (
        <div
          data-testid="ticket"
          className={`date-ticket mt-[14px] flex shrink-0 items-center justify-between gap-3 px-[14px] py-2 short:mt-3 short:py-[6px] lg:mt-5 lg:px-5 lg:py-3 ${WIDE}`}
        >
          <div className="min-w-0">
            <p className="font-pixel text-[8px] leading-[1.6] text-pink-dark short:text-[7px] lg:text-[10px]">
              DATE TICKET · ADMIT TWO
            </p>
            <motion.p
              key={`${ticket}${state === 'driving' ? '…' : ''}`}
              className={`origin-left font-pixel text-[11px] leading-[1.5] text-wine-950 short:text-[10px] lg:text-[15px] ${state === 'driving' ? 'opacity-45' : ''}`}
              initial={{ scale: 1.2 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.18, ease: stepped(3) }}
            >
              {ticket}
            </motion.p>
          </div>
          {/* a fixed-height slot: taller icons poke into the padding instead of growing the ticket */}
          <div className="flex h-[30px] shrink-0 items-center short:h-[26px] lg:h-[38px]">
            <PixelSprite sprite={ICON[target]} className="w-[36px] short:w-[24px] lg:w-[48px]" />
          </div>
        </div>
      )}

      {/* Arnav reacts: his photo (or pixel stand-in with a mood) and a speech box */}
      <div
        className={`${planned ? 'mt-3 short:mt-[10px] lg:mt-4' : 'mt-4 short:mt-3 lg:mt-5'} flex shrink-0 items-center gap-[14px] lg:gap-5 ${WIDE}`}
      >
        <PlayerPhoto size="sm" mood={arrived ? 'love' : 'smug'} />
        <div
          className={`flex min-h-[94px] flex-1 items-center border-[3px] ${arrived ? 'border-gold' : 'border-blush'} bg-wine-950 px-[11px] py-[9px] font-vt text-[22px] leading-[1.05] text-cream short:min-h-[84px] short:text-[19px] lg:min-h-[104px] lg:px-5 lg:text-[30px]`}
        >
          <p aria-live="polite">
            <TypedText key={shown} segments={[{ text: shown }]} speed={22} caret={false} />
          </p>
        </div>
      </div>

      {planned && (
        <div className={`mt-3 flex h-[50px] shrink-0 justify-center short:mt-[10px] short:h-[44px] lg:mt-5 lg:h-[64px] ${WIDE}`}>
          <PixelButton
            variant="gold"
            data-testid="btn-continue"
            disabled={!arrived}
            onClick={finish}
            className="h-full w-[calc(100%-8px)]"
          >
            <span className="flex items-center gap-3 font-pixel text-[15px] leading-none short:text-[13px] lg:gap-4 lg:text-[20px]">
              CONTINUE
              <PixelSprite sprite={ARROW_RIGHT} tint="#0e0209" className="w-[8px] lg:w-[12px]" />
            </span>
          </PixelButton>
        </div>
      )}

      <div className="mt-auto flex shrink-0 flex-col items-center gap-2 pt-2 text-center font-pixel leading-[1.6] lg:gap-3">
        {planned ? (
          <p className="text-[8px] text-blush short:text-[7px] lg:text-[11px]">SAVED TO YOUR DATE PLAN · SHOWN AT THE END</p>
        ) : (
          <>
            <p className="text-[10px] text-gold short:text-[9px] lg:text-[13px]">
              <DownArrow /> TAP A STOP · THE CAR DRIVES{' '}
              <span className="whitespace-nowrap">
                THERE <DownArrow />
              </span>
            </p>
            <p className="text-[8px] text-blush lg:text-[11px]">WHEREVER YOU POINT, I DRIVE.</p>
          </>
        )}
      </div>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </div>
  )
}

function DownArrow() {
  return <PixelSprite sprite={ARROW_DOWN} className="inline-block w-[7px] animate-blink align-middle lg:w-[14px]" />
}

/** A stop on the map: its tile, sign and (for Majnu ka Tila and the travel stop) a subtitle. */
function MapStop({
  info,
  hot,
  chosen,
  onPick,
  onHover,
  children,
}: {
  info: StopInfo
  /** the stop the car is heading to (or parked at): gold */
  hot: boolean
  chosen: boolean
  onPick: () => void
  onHover: (stop: DateStop | null) => void
  children?: ReactNode
}) {
  const { x, y } = NODE_AT[info.stop]
  return (
    <div
      data-stop={info.stop}
      data-hot={hot || undefined}
      className="map-node absolute z-20 flex w-max -translate-x-1/2 -translate-y-1/2 flex-col items-center"
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <button
        type="button"
        data-testid={`stop-${info.stop}`}
        aria-label={info.name}
        aria-pressed={chosen}
        onClick={onPick}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') onHover(info.stop)
        }}
        onPointerLeave={() => onHover(null)}
        className="map-stop flex flex-col items-center gap-[5px] short:gap-1 lg:gap-[6px]"
      >
        <span
          data-block="6"
          className="map-pad flex size-[62px] items-center justify-center short:size-[52px] lg:size-[72px]"
        >
          <PixelSprite sprite={info.icon} className="w-[36px] lg:w-[48px]" />
        </span>
        <span data-block className={LABEL}>
          {STOP_NAME[info.stop]}
        </span>
        {info.sub && (
          <span
            data-block
            className="map-sub -mt-[3px] max-w-[92px] text-left font-vt text-[16px] leading-none text-blush short:max-w-[80px] short:text-[14px] lg:max-w-none lg:text-[20px]"
          >
            {info.sub}
          </span>
        )}
      </button>
      {children}
    </div>
  )
}

/** NOON / EVENING / NIGHT under MOVIE DATE; the chosen one is gold. */
function ShowTimes({
  lit,
  calling,
  onPick,
}: {
  lit: ShowTime | null
  /** parked at the movies without a showtime: the chips blink for one */
  calling: boolean
  onPick: (time: ShowTime) => void
}) {
  return (
    <div data-block="2" role="group" aria-label="Showtime" className="mt-[2px] flex gap-1 lg:mt-1 lg:gap-[5px]">
      {SHOW_TIMES.map((t) => (
        <button
          key={t}
          type="button"
          data-testid={`time-${t}`}
          aria-pressed={lit === t}
          onClick={() => onPick(t)}
          className={`map-chip px-1 pt-1 pb-[3px] text-[7px] lg:px-[6px] lg:pt-[6px] lg:pb-[5px] lg:text-[9px] ${calling ? 'map-chip--call' : ''}`}
        >
          {TIME_NAME[t]}
        </button>
      ))}
    </div>
  )
}

/** Ground band, the river and prayer flags by Majnu ka Tila, and the hills, behind the roads. */
function MapArt({ size }: { size: Size }) {
  const art = useMemo(() => mapArt(size), [size])
  return (
    <>
      <rect x={0} y={art.groundTop} width={size.w} height={size.h - art.groundTop} fill="#3a0d2c" />
      <rect x={0} y={art.groundTop} width={size.w} height={4} fill={C.wine600} />
      {art.river.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill="#1f3f7a" />
      ))}
      {art.ripples.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill="#6ea8ff" />
      ))}
      <rect x={art.flagLine.x} y={art.flagLine.y} width={art.flagLine.w} height={art.flagLine.h} fill={C.lilac} />
      {art.flags.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} fill={b.color} />
      ))}
      <polygon points={art.hills[0]} fill="#4a2a55" />
      <polygon points={art.hills[1]} fill="#3d2148" />
      <polygon points={art.snow} fill={C.lilac} />
    </>
  )
}
