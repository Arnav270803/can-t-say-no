import { AnimatePresence, motion, useAnimate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react'
import { GameTitle } from '../components/GameTitle'
import { Hud } from '../components/Hud'
import { PixelButton } from '../components/PixelButton'
import { PixelSprite } from '../components/PixelSprite'
import { PlayerPhoto } from '../components/PlayerPhoto'
import { Tagline } from '../components/Tagline'
import { TypedText, type TypedSegment } from '../components/TypedText'
import { PLAYER_NAME } from '../config'
import { stepped } from '../lib/easing'
import { C } from '../lib/palette'
import { preloadPlayerPhoto } from '../lib/photo'
import { sfx } from '../lib/sound'
import { ARROW_RIGHT, HEARTS, LOCK, WAX } from '../lib/sprites'
import { livesFor, stageLabel } from '../lib/stage'
import { submitAnswers } from '../lib/submitAnswers'
import type { StepProps } from '../types'

/** write: the letter · sealing: it folds into the envelope · sealed */
type LetterState = 'write' | 'sealing' | 'sealed'

/** a long letter scrolls inside the paper; the page layout never grows with it */
const MAX_CHARS = 1000
const NAME = PLAYER_NAME.charAt(0) + PLAYER_NAME.slice(1).toLowerCase()

const WRITE_PROMPT: TypedSegment[] = [
  { text: 'Say the thing you\n' },
  { text: "haven't said yet.", className: 'text-gold' },
]
const SEALED_PROMPT: TypedSegment[] = [
  { text: 'Sealed with a wax heart.\n' },
  { text: 'On its way to me.', className: 'text-gold' },
]

/** while the page is blank: the next one on a tap of SEAL, or after ~5 s idle */
const NUDGES = [
  "No wrong answers here. Take your time, I'm not going anywhere.",
  'Blank page? Even one word counts.',
  'Psst… a single ♥ is a valid letter.',
]
const WRITING_LINE = NUDGES[0]
const SEALED_LINE = 'Whatever it says, thank you for trusting me with it.'
const NUDGE_MS = 5000

/** the seal, in ms: the letter folds and slips in, the flap shuts, the wax stamps, the padlock drops */
const AT = { flap: 700, stamp: 1000, lock: 1350, done: 1800 }

const WIDE = 'w-full max-w-[560px] lg:max-w-[672px]'

/**
 * Q4 "Sealed Love Letter": she writes to Arnav (up to 1000 characters), then it
 * folds into an envelope under a wax heart and a gold padlock. The letter joins
 * her answers; nothing is sent anywhere (see lib/submitAnswers.ts).
 */
export function LetterScreen({ level, stage, saved, onUpdate, onDone }: StepProps) {
  const reduced = useReducedMotion() ?? false
  // back again (PLAY AGAIN)? her letter is still here, to keep or change
  const [text, setText] = useState(() => saved.q4?.message ?? '')
  const [state, setState] = useState<LetterState>('write')
  const [nudge, setNudge] = useState(0)
  const [pokes, setPokes] = useState(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const [slot, animate] = useAnimate<HTMLDivElement>()
  const live = useRef({ done: false, lastKey: 0 })

  const empty = text.trim() === ''
  const writing = state === 'write'
  const sealed = state === 'sealed'

  useEffect(() => {
    preloadPlayerPhoto()
  }, [])

  // a blank page gets a gentle nudge every ~5 s without a tap
  useEffect(() => {
    if (!writing || !empty) return
    const id = window.setTimeout(() => setNudge((n) => n + 1), NUDGE_MS)
    return () => window.clearTimeout(id)
  }, [writing, empty, nudge, pokes])

  // sounds and the stamp's jolt keep time with the envelope's animation (see Envelope)
  useEffect(() => {
    if (state !== 'sealing') return
    sfx.fold()
    const ids = [
      window.setTimeout(() => sfx.fold(), AT.flap),
      window.setTimeout(() => {
        sfx.stamp()
        if (slot.current) void animate(slot.current, { x: [0, -4, 4, -2, 0] }, { duration: 0.2, ease: stepped(4) })
      }, AT.stamp + 120),
      window.setTimeout(() => sfx.lock(), AT.lock + 120),
      window.setTimeout(() => setState('sealed'), AT.done),
    ]
    return () => ids.forEach((id) => window.clearTimeout(id))
  }, [state, animate, slot])

  const write = (e: ChangeEvent<HTMLTextAreaElement>) => {
    if (!writing) return
    setText(e.target.value.slice(0, MAX_CHARS))
    const s = live.current
    const now = performance.now()
    if (now - s.lastKey > 45) {
      s.lastKey = now
      sfx.key()
    }
  }

  const seal = () => {
    if (!writing || live.current.done) return
    if (empty) {
      // nothing to seal yet: Arnav nudges instead
      setNudge((n) => n + 1)
      sfx.nope()
      return
    }
    const message = text.trim()
    inputRef.current?.blur()
    // the letter joins her answers, which are handed on once, now (nothing is sent anywhere yet)
    onUpdate({ q4: { message } })
    void submitAnswers({ ...saved, q4: { message } })
    if (reduced) {
      // no fold: straight to the sealed envelope
      sfx.stamp()
      setState('sealed')
    } else {
      setState('sealing')
    }
  }

  const finish = () => {
    const s = live.current
    if (!sealed || s.done) return
    s.done = true
    sfx.start()
    onDone({ q4: { message: text.trim() } })
  }

  const line = sealed ? SEALED_LINE : empty ? NUDGES[nudge % NUDGES.length] : WRITING_LINE
  const buttonText = 'flex items-center gap-3 font-pixel text-[14px] leading-none short:text-[12px] lg:gap-4 lg:text-[19px]'
  const buttonRow = `flex h-[50px] shrink-0 justify-center short:h-[44px] lg:h-[64px] ${WIDE}`

  return (
    <div
      className="screen"
      data-testid="screen-q4"
      data-state={state}
      onPointerDownCapture={() => writing && empty && setPokes((n) => n + 1)}
    >
      <Hud left={`LEVEL ${level}`} right="PLAYER 2" lives={livesFor(level)} />

      {/* two-line logo on phones, as on the concept; one line on short screens and desktop */}
      <div className="mt-[10px] flex shrink-0 flex-col items-center short:mt-2 lg:mt-4">
        <GameTitle size="snug" className="short:hidden lg:hidden" />
        <GameTitle size="compact" className="hidden short:block lg:block" />
        <Tagline pixel small className="mt-2 short:mt-[6px] lg:mt-3">
          {stageLabel(level, sealed ? 'letter sealed' : stage)}
        </Tagline>
      </div>

      <div
        className={`px-panel mt-6 shrink-0 px-[18px] pt-3 pb-[11px] short:mt-5 short:pt-[10px] short:pb-[9px] lg:mt-8 lg:px-6 lg:py-5 ${WIDE}`}
      >
        <span className="px-tag">{PLAYER_NAME} SAYS</span>
        {/* two lines on phones, as on the concept; one on desktop (both prompts fit, so nothing jumps) */}
        <p className="font-vt text-[30px] leading-none whitespace-pre-line text-cream short:text-[26px] lg:text-[36px] lg:whitespace-normal">
          <span className="sr-only">
            {sealed ? 'Sealed with a wax heart. On its way to me.' : "Say the thing you haven't said yet."}
          </span>
          <span aria-hidden="true">
            <TypedText
              key={sealed ? 'sealed' : 'write'}
              segments={sealed ? SEALED_PROMPT : WRITE_PROMPT}
              speed={34}
              startDelay={sealed ? 0 : 650}
            />
          </span>
        </p>
      </div>

      {/* the letter, then the envelope, share this space */}
      <div
        ref={slot}
        className={`relative mt-[26px] max-h-[320px] min-h-[150px] flex-1 short:mt-4 lg:mt-8 ${WIDE}`}
      >
        {/* its own AnimatePresence: the app's initial={false} (first page load, e.g. ?q=4) must not skip the seal */}
        <AnimatePresence>{!writing && <Envelope key="envelope" animated={state === 'sealing'} />}</AnimatePresence>
        {!sealed && (
          <motion.div
            className="absolute inset-0 z-10"
            style={{ originY: 0 }}
            initial={false}
            animate={writing ? { scaleY: 1, y: 0, opacity: 1 } : { scaleY: [1, 0.6, 0.3, 0.3], y: [0, 0, 0, 60], opacity: [1, 1, 1, 0] }}
            transition={{ duration: 0.7, times: [0, 0.3, 0.6, 1], ease: [stepped(2), stepped(2), stepped(3)] }}
          >
            <Letter text={text} readOnly={!writing} inputRef={inputRef} onChange={write} />
          </motion.div>
        )}
      </div>

      {writing ? (
        <div className="mt-4 flex shrink-0 items-center justify-center gap-3 short:mt-3 lg:mt-5 lg:gap-4">
          <PixelSprite sprite={WAX} label="Wax heart seal" className="w-[64px] short:w-[48px]" />
          <p className="font-pixel text-[8px] leading-[1.7] text-blush short:text-[7px] lg:text-[10px]">
            WRITE IT. I&apos;LL
            <br />
            SEAL IT FOR YOU.
          </p>
        </div>
      ) : (
        <div
          className={`mt-4 flex shrink-0 items-center justify-between border-[3px] border-gold bg-wine-950 px-3 py-[9px] short:mt-3 short:py-[6px] lg:mt-5 lg:px-4 lg:py-3 ${WIDE} ${sealed ? '' : 'invisible'}`}
        >
          <p className="font-pixel text-[7px] leading-[1.7] text-blush lg:text-[9px]">
            STATUS
            <br />
            OPENED BY
          </p>
          <p className="text-right font-pixel text-[9px] leading-[1.7] text-gold lg:text-[12px]">
            SEALED &amp; DELIVERED
            <br />
            <span className="inline-flex items-center gap-[6px]">
              NO ONE YET
              <PixelSprite sprite={HEARTS.mini.gold} className="w-[7px] lg:w-[14px]" />
            </span>
          </p>
        </div>
      )}

      {/* Arnav reacts: his photo (or pixel stand-in with a mood) and a speech box */}
      <div className={`mt-[14px] flex shrink-0 items-center gap-[14px] short:mt-3 lg:mt-5 lg:gap-5 ${WIDE}`}>
        <PlayerPhoto size="sm" mood={sealed ? 'love' : 'smile'} />
        <div
          className={`flex min-h-[94px] flex-1 items-center border-[3px] ${sealed ? 'border-gold' : 'border-blush'} bg-wine-950 px-[11px] py-2 font-vt text-[22px] leading-[1.05] text-cream short:min-h-[84px] short:text-[19px] lg:min-h-[104px] lg:px-5 lg:text-[30px]`}
        >
          <p aria-live="polite">
            <TypedText key={line} segments={[{ text: line }]} speed={22} caret={false} />
          </p>
        </div>
      </div>

      {writing ? (
        <div className={`mt-4 short:mt-3 lg:mt-6 ${buttonRow}`}>
          {/* not `disabled`: a tap on an empty letter still gets a word from Arnav */}
          <PixelButton
            data-testid="btn-seal"
            aria-disabled={empty}
            onClick={seal}
            className="h-full w-[calc(100%-8px)]"
          >
            <span className={buttonText}>
              SEAL IT &amp; SEND
              <PixelSprite sprite={ARROW_RIGHT} tint="#ffffff" className="w-[8px] lg:w-[12px]" />
            </span>
          </PixelButton>
        </div>
      ) : (
        <div className={`mt-4 short:mt-3 lg:mt-6 ${buttonRow} ${sealed ? '' : 'invisible'}`}>
          <PixelButton
            variant="gold"
            data-testid="btn-continue"
            disabled={!sealed}
            onClick={finish}
            className="h-full w-[calc(100%-8px)]"
          >
            <span className={buttonText}>
              CONTINUE
              <PixelSprite sprite={ARROW_RIGHT} tint="#0e0209" className="w-[8px] lg:w-[12px]" />
            </span>
          </PixelButton>
        </div>
      )}

      <div className="mt-auto flex shrink-0 flex-col items-center gap-[6px] pt-[10px] text-center font-pixel lg:gap-2">
        <p className="flex items-center gap-[7px] text-[9px] leading-[1.3] text-gold lg:text-[12px]">
          <PixelSprite sprite={LOCK} className="w-[12px] shrink-0" />
          {sealed ? `ONLY ${PLAYER_NAME} HAS THE KEY.` : `SEALED FOR ${PLAYER_NAME} ONLY.`}
        </p>
        <p className="text-[7px] tracking-[0.06em] text-blush lg:text-[9px]">NOT EVEN THE ARCADE IS WATCHING.</p>
      </div>

      <p className="sr-only" aria-live="polite">
        {sealed ? `Letter sealed with a wax heart and a padlock. Only ${NAME} has the key.` : ''}
      </p>
    </div>
  )
}

/** The cream letter she writes in: airmail stripe, "Dear Arnav,", ruled lines, a count and a signature. */
function Letter({
  text,
  readOnly,
  inputRef,
  onChange,
}: {
  text: string
  readOnly: boolean
  inputRef: RefObject<HTMLTextAreaElement | null>
  onChange: (e: ChangeEvent<HTMLTextAreaElement>) => void
}) {
  return (
    <div
      className="letter-paper flex size-full flex-col px-[18px] pt-4 pb-[14px] short:px-[14px] short:pt-3 short:pb-[10px] lg:px-[26px] lg:pt-5 lg:pb-[18px]"
      onClick={() => !readOnly && inputRef.current?.focus()}
    >
      <p className="mt-1 font-pixel text-[8px] leading-none tracking-[0.05em] text-pink-dark lg:text-[10px]">
        TO: {PLAYER_NAME} · PRIVATE
      </p>
      <p className="mt-3 font-vt text-[26px] leading-none text-pink-dark short:mt-2 short:text-[22px] lg:text-[30px]">
        Dear {NAME},
      </p>
      <textarea
        ref={inputRef}
        data-testid="letter-input"
        aria-label={`Your letter to ${NAME} (up to ${MAX_CHARS} characters)`}
        value={text}
        onChange={onChange}
        readOnly={readOnly}
        maxLength={MAX_CHARS}
        rows={2}
        placeholder="Write it here… messy, shy or dramatic is fine."
        autoCapitalize="sentences"
        className="letter-lines mt-2 min-h-[70px] w-full flex-1 resize-none bg-transparent p-0 font-vt text-[27px] text-[#3a0d2c] [--lh:35px] short:mt-[6px] short:min-h-[62px] short:text-[24px] short:[--lh:31px] lg:text-[30px] lg:[--lh:39px]"
      />
      <div className="mt-[6px] flex shrink-0 items-end justify-between">
        <p className="font-pixel text-[7px] text-[#9a6a80] lg:text-[9px]">
          {text.length} / {MAX_CHARS}
        </p>
        <p className="flex items-center gap-2 font-vt text-[23px] leading-none text-pink-dark short:text-[20px] lg:text-[26px]">
          — me
          <PixelSprite sprite={HEARTS.full.pink} tint={C.pinkDark} className="w-[18px]" />
        </p>
      </div>
    </div>
  )
}

/**
 * The sealed envelope: flaps, an "ARNAV ONLY" stamp, the wax heart with its
 * gold padlock and the address. `animated`: the flap shuts, the wax stamps on
 * and the padlock drops in (timed with LetterScreen's sounds).
 */
function Envelope({ animated }: { animated: boolean }) {
  return (
    <div data-testid="envelope" className="envelope absolute inset-0 overflow-hidden">
      <svg className="absolute inset-0 size-full" viewBox="0 0 350 250" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 250 L175 120 L350 250 Z" fill="#f6e2cf" />
        <path d="M0 250 L175 120 L350 250" stroke="#d9bba3" strokeWidth={3} fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
      <motion.svg
        className="absolute inset-0 size-full"
        viewBox="0 0 350 250"
        preserveAspectRatio="none"
        aria-hidden="true"
        style={{ originY: 0 }}
        initial={animated ? { scaleY: 0 } : false}
        animate={{ scaleY: 1 }}
        transition={{ delay: AT.flap / 1000, duration: 0.25, ease: stepped(3) }}
      >
        <path d="M0 0 L175 125 L350 0 Z" fill="#f0d3bd" />
        <path d="M0 0 L175 125 L350 0" stroke="#c9a98f" strokeWidth={3} fill="none" vectorEffect="non-scaling-stroke" />
      </motion.svg>

      <p className="absolute top-3 right-3 rotate-[8deg] border-[3px] border-pink-dark px-[6px] pt-[5px] pb-1 text-center font-pixel text-[7px] leading-[1.6] text-pink-dark lg:text-[9px]">
        {PLAYER_NAME}
        <br />
        ONLY
        <br />
        <PixelSprite sprite={HEARTS.mini.pink} tint={C.pinkDark} className="mx-auto mt-[2px] w-[7px]" />
      </p>

      {/* the wax sits where the flaps meet; the address hangs just below it */}
      <div className="absolute top-[48%] left-1/2 -translate-x-1/2 -translate-y-1/2">
        <motion.div
          className="relative"
          initial={animated ? { scale: 2.4, opacity: 0 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: AT.stamp / 1000, duration: 0.22, ease: stepped(3) }}
        >
          <PixelSprite sprite={WAX} label="Wax heart seal" className="block w-[80px] short:w-[64px] lg:w-[96px]" />
          <motion.div
            className="absolute -right-[10px] -bottom-[6px]"
            initial={animated ? { y: -22, opacity: 0 } : false}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: AT.lock / 1000, duration: 0.2, ease: stepped(3) }}
          >
            <PixelSprite sprite={LOCK} label="Gold padlock" className="block w-[36px] short:w-[24px]" />
          </motion.div>
        </motion.div>
        <p className="absolute top-[calc(100%+14px)] left-1/2 -translate-x-1/2 text-center font-pixel text-[10px] leading-[1.8] whitespace-nowrap text-wine-950 lg:text-[12px]">
          TO: {PLAYER_NAME}
          <span className="block text-[7px] text-pink-dark lg:text-[9px]">HANDLE WITH FEELINGS</span>
        </p>
      </div>
    </div>
  )
}
