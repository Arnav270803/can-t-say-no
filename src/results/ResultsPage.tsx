import { AnimatePresence, MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { CrtOverlay } from '../components/CrtOverlay'
import { FloatingHearts } from '../components/FloatingHearts'
import { GameTitle } from '../components/GameTitle'
import { Hud } from '../components/Hud'
import { PixelButton } from '../components/PixelButton'
import { PixelSprite } from '../components/PixelSprite'
import { Tagline } from '../components/Tagline'
import { PLAYER_NAME } from '../config'
import { planLabel } from '../lib/datePlan'
import { stepped } from '../lib/easing'
import { C } from '../lib/palette'
import { HEARTS, LOCK, WAX } from '../lib/sprites'
import type { Answers } from '../types'

/** As stored by api/submit (see api/_lib/store.ts). */
interface Submission {
  id: string
  submittedAt: string
  answers: Answers
}

type View =
  | { kind: 'locked'; wrong: boolean }
  | { kind: 'loading' }
  | { kind: 'error' }
  /** RESULTS_KEY or the Blob store isn't set up on Vercel yet */
  | { kind: 'unconfigured' }
  | { kind: 'list'; submissions: Submission[] }

/** the key lives only as long as this tab (sessionStorage) */
const KEY_STORE = 'cant-say-no:results-key'
const NAME = PLAYER_NAME.charAt(0) + PLAYER_NAME.slice(1).toLowerCase()

function remember(key: string) {
  try {
    window.sessionStorage.setItem(KEY_STORE, key)
  } catch {
    // private mode: the key just isn't kept
  }
}
function forget() {
  try {
    window.sessionStorage.removeItem(KEY_STORE)
  } catch {
    // nothing kept
  }
}
function recall(): string {
  try {
    return window.sessionStorage.getItem(KEY_STORE) ?? ''
  } catch {
    return ''
  }
}

/** ?key= wins (and is wiped from the address bar and history); otherwise this tab's session. */
function initialKey(): string {
  const params = new URLSearchParams(window.location.search)
  const fromUrl = params.get('key')?.trim()
  if (!fromUrl) return recall()
  remember(fromUrl)
  params.delete('key')
  const rest = params.toString()
  window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`)
  return fromUrl
}

/** The API's 503 { error: "not_configured" }: no RESULTS_KEY or Blob store on the server yet. */
async function isNotConfigured(response: Response): Promise<boolean> {
  if (response.status !== 503) return false
  try {
    const data = (await response.clone().json()) as { error?: unknown }
    return data.error === 'not_configured'
  } catch {
    return false
  }
}

/** Before asking for a key: are results set up at all? (anything else: show the key box) */
async function probe(): Promise<View> {
  try {
    const response = await fetch('/api/results', { cache: 'no-store' })
    return (await isNotConfigured(response)) ? { kind: 'unconfigured' } : { kind: 'locked', wrong: false }
  } catch {
    return { kind: 'locked', wrong: false }
  }
}

async function fetchResults(key: string): Promise<View> {
  try {
    const response = await fetch('/api/results', { headers: { authorization: `Bearer ${key}` }, cache: 'no-store' })
    if (response.status === 401) return { kind: 'locked', wrong: true }
    if (await isNotConfigured(response)) return { kind: 'unconfigured' }
    if (!response.ok) return { kind: 'error' }
    const data = (await response.json()) as { submissions?: unknown }
    if (!Array.isArray(data.submissions)) return { kind: 'error' }
    const submissions = (data.submissions as Submission[]).toSorted((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    return { kind: 'list', submissions }
  } catch {
    return { kind: 'error' }
  }
}

const IST = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
})

/** "17 DEC 2026 · 4:30 PM IST" */
function istLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'UNKNOWN TIME'
  const parts = IST.formatToParts(date)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  const month = part('month').replace('.', '').toUpperCase()
  return `${part('day')} ${month} ${part('year')} · ${part('hour')}:${part('minute')} ${part('dayPeriod').toUpperCase()} IST`
}

/**
 * /results: Arnav's private mailbox. Needs the RESULTS_KEY (?key= or typed in),
 * then lists every sealed set of answers, newest first. Never linked from her
 * flow, and kept out of search engines.
 */
export function ResultsPage() {
  const [key, setKey] = useState(initialKey)
  const [view, setView] = useState<View>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex, nofollow'
    document.head.appendChild(robots)
    const title = document.title
    document.title = 'Mailbox · Can’t say no'
    return () => {
      robots.remove()
      document.title = title
    }
  }, [])

  // no key yet: check results are set up at all before showing the key box
  useEffect(() => {
    if (key) return
    let alive = true
    void probe().then((next) => {
      if (alive) setView(next)
    })
    return () => {
      alive = false
    }
  }, [key])

  useEffect(() => {
    if (!key) return
    let alive = true
    void fetchResults(key).then((next) => {
      if (!alive) return
      if (next.kind === 'locked') forget()
      setView(next)
    })
    return () => {
      alive = false
    }
  }, [key, attempt])

  const unlock = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const value = String(new FormData(e.currentTarget).get('key') ?? '').trim()
    if (!value) return
    remember(value)
    setView({ kind: 'loading' })
    setKey(value)
    setAttempt((n) => n + 1)
  }
  const retry = () => {
    setView({ kind: 'loading' })
    setAttempt((n) => n + 1)
  }
  const lock = () => {
    forget()
    setKey('')
    setView({ kind: 'locked', wrong: false })
  }

  const count = view.kind === 'list' ? view.submissions.length : 0

  return (
    <MotionConfig reducedMotion="user">
      <div className="stage-bg fixed inset-x-0 top-0 h-dvh overflow-hidden">
        <FloatingHearts />
        <main className="screen" data-testid="screen-results" data-state={view.kind}>
          <Hud left="MAILBOX" right="PLAYER 1" lives={5} />
          <div className="mt-4 flex shrink-0 flex-col items-center">
            <GameTitle size="compact" />
            <Tagline pixel small className="mt-3">
              {view.kind === 'list' ? `${count} sealed ${count === 1 ? 'letter' : 'letters'}` : 'private mailbox'}
            </Tagline>
          </div>

          <div className="mt-8 flex w-full max-w-[560px] shrink-0 flex-col items-center gap-9 pb-4 lg:max-w-[672px]">
            {view.kind === 'locked' && <KeyForm wrong={view.wrong} onSubmit={unlock} />}
            {view.kind === 'loading' && <Notice blink>CHECKING THE MAILBOX…</Notice>}
            {view.kind === 'error' && (
              <Notice
                action={
                  <PixelButton variant="gold" onClick={retry} className="h-[44px] px-6">
                    <span className="font-pixel text-[12px]">TRY AGAIN</span>
                  </PixelButton>
                }
              >
                CAN&apos;T REACH THE MAILBOX
              </Notice>
            )}
            {view.kind === 'unconfigured' && (
              <Notice detail="ADD RESULTS_KEY AND A BLOB STORE ON VERCEL, THEN REDEPLOY.">RESULTS NOT CONFIGURED YET</Notice>
            )}
            {view.kind === 'list' && count === 0 && <Notice>NO LETTERS YET</Notice>}
            {view.kind === 'list' && view.submissions.map((s) => <SubmissionCard key={s.id} submission={s} />)}
          </div>

          {(view.kind === 'list' || view.kind === 'error') && (
            <button
              type="button"
              onClick={lock}
              className="mt-auto shrink-0 px-3 py-2 font-pixel text-[9px] text-blush underline decoration-2 underline-offset-[5px] lg:text-[11px]"
            >
              LOCK THE MAILBOX
            </button>
          )}
        </main>
        <CrtOverlay />
      </div>
    </MotionConfig>
  )
}

function Notice({
  children,
  blink = false,
  detail,
  action,
}: {
  children: ReactNode
  blink?: boolean
  detail?: string
  action?: ReactNode
}) {
  return (
    <div role="status" className="flex flex-col items-center gap-5 py-10 text-center">
      <p className={`font-pixel text-[12px] leading-[1.6] text-gold lg:text-[14px] ${blink ? 'animate-blink' : ''}`}>{children}</p>
      {detail && <p className="max-w-[300px] font-pixel text-[8px] leading-[1.8] text-blush lg:max-w-none lg:text-[10px]">{detail}</p>}
      {action}
    </div>
  )
}

function KeyForm({ wrong, onSubmit }: { wrong: boolean; onSubmit: (e: FormEvent<HTMLFormElement>) => void }) {
  return (
    <form onSubmit={onSubmit} className="px-panel w-full px-5 pt-7 pb-6" data-testid="results-key-form">
      <span className="px-tag">KEY REQUIRED</span>
      <label htmlFor="results-key" className="flex items-center gap-2 font-pixel text-[10px] leading-[1.6] text-blush lg:text-[12px]">
        <PixelSprite sprite={LOCK} className="w-[12px] shrink-0" />
        ONLY {PLAYER_NAME} HAS THE KEY.
      </label>
      <input
        id="results-key"
        name="key"
        type="password"
        autoComplete="off"
        spellCheck={false}
        className="mt-4 w-full border-[3px] border-gold-dark bg-cream px-3 py-2 font-vt text-[26px] leading-none text-wine-950 outline-none focus:border-pink"
      />
      {wrong && (
        <p role="alert" className="mt-4 font-pixel text-[11px] text-pink">
          WRONG KEY
        </p>
      )}
      <PixelButton variant="gold" type="submit" className="mt-6 h-[48px] w-[calc(100%-8px)]">
        <span className="font-pixel text-[13px]">OPEN MAILBOX</span>
      </PixelButton>
    </form>
  )
}

function SubmissionCard({ submission }: { submission: Submission }) {
  const { q1, q2, q3, q4 } = submission.answers ?? {}
  const none = <span className="text-blush/60">—</span>
  return (
    <article className="px-panel w-full px-4 pt-7 pb-5 lg:px-6" data-testid="submission">
      <span className="px-tag" data-testid="submission-time">
        {istLabel(submission.submittedAt)}
      </span>
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-3 font-pixel text-[10px] leading-[1.6] lg:text-[12px]">
        <dt className="text-blush">Q1</dt>
        <dd className="text-cream" data-testid="answer-q1">
          {q1 ? (
            <>
              <span className="text-gold">YES</span> · NO ATTEMPTS {q1.noAttempts} · NO DODGES {q1.noDodges}
            </>
          ) : (
            none
          )}
        </dd>
        <dt className="text-blush">Q2</dt>
        <dd className="text-gold" data-testid="answer-q2">
          {q2 === undefined ? none : `${q2} / 10`}
        </dd>
        <dt className="text-blush">Q3</dt>
        <dd className="text-gold" data-testid="answer-q3">
          {q3 ? planLabel(q3) : none}
        </dd>
        <dt className="text-blush">Q4</dt>
        <dd className="text-cream">{q4 ? 'A SEALED LETTER' : none}</dd>
      </dl>
      {q4 && <SealedLetter message={q4.message} />}
    </article>
  )
}

/** Her letter, sealed in an envelope that opens on a tap (and seals again). */
function SealedLetter({ message }: { message: string }) {
  const [open, setOpen] = useState(false)
  // reduced motion: it simply opens (no fold, no fade)
  const instant = useReducedMotion() ?? false
  const step = (duration: number, frames: number) => (instant ? { duration: 0 } : { duration, ease: stepped(frames) })
  return (
    <div className="mt-5">
      <button
        type="button"
        data-testid="letter-toggle"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="envelope relative block h-[118px] w-full overflow-hidden"
      >
        <svg className="absolute inset-0 size-full" viewBox="0 0 350 120" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 120 L175 55 L350 120 Z" fill="#f6e2cf" />
          <path d="M0 120 L175 55 L350 120" stroke="#d9bba3" strokeWidth={3} fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        <motion.svg
          className="absolute inset-0 size-full"
          viewBox="0 0 350 120"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{ originY: 0 }}
          animate={{ scaleY: open ? 0 : 1 }}
          transition={step(0.22, 3)}
        >
          <path d="M0 0 L175 62 L350 0 Z" fill="#f0d3bd" />
          <path d="M0 0 L175 62 L350 0" stroke="#c9a98f" strokeWidth={3} fill="none" vectorEffect="non-scaling-stroke" />
        </motion.svg>
        <motion.span
          className="absolute top-[48%] left-1/2 -translate-x-1/2 -translate-y-1/2"
          animate={{ opacity: open ? 0 : 1, scale: open ? 0.6 : 1 }}
          transition={step(0.2, 3)}
        >
          <PixelSprite sprite={WAX} className="block w-[48px]" />
          <PixelSprite sprite={LOCK} className="absolute -right-[8px] -bottom-[4px] block w-[24px]" />
        </motion.span>
        <span className="absolute inset-x-0 bottom-2 text-center font-pixel text-[8px] text-pink-dark">
          {open ? 'TAP TO SEAL IT AGAIN' : 'TAP TO OPEN'}
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="letter"
            data-testid="letter"
            className="letter-paper relative mt-4 overflow-hidden px-[18px] pt-6 pb-4 lg:px-6"
            style={{ originY: 0 }}
            initial={{ opacity: 0, y: -16, scaleY: 0.5 }}
            animate={{ opacity: 1, y: 0, scaleY: 1 }}
            exit={{ opacity: 0, y: -12, scaleY: 0.5 }}
            transition={step(0.26, 4)}
          >
            <p className="font-pixel text-[8px] tracking-[0.05em] text-pink-dark lg:text-[10px]">TO: {PLAYER_NAME} · PRIVATE</p>
            <p className="mt-3 font-vt text-[24px] leading-none text-pink-dark">Dear {NAME},</p>
            <p className="mt-3 font-vt text-[22px] leading-[1.25] break-words whitespace-pre-wrap text-[#3a0d2c] select-text lg:text-[24px]">
              {message}
            </p>
            <p className="mt-3 flex items-center justify-end gap-2 font-vt text-[21px] leading-none text-pink-dark">
              — her
              <PixelSprite sprite={HEARTS.full.pink} tint={C.pinkDark} className="w-[18px]" />
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
