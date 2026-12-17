/** The loader, a question step (index into STEPS in flow.ts), or the win screen. */
export type Scene = 'loading' | 'win' | number

export type DateStop = 'coffee' | 'movie' | 'lake' | 'kasauli'
export type ShowTime = 'noon' | 'evening' | 'night'

/** Q3: where she picked for the first date (a movie needs a showtime to count). */
export interface DatePick {
  stop: DateStop
  time?: ShowTime
}

/** What a step reports; merged into the run's results, which the win screen reads. */
export interface StepResult {
  /** Q1: how many times she tried to press NO */
  noAttempts?: number
  /** Q2: where the slot machine landed (always 10) */
  score?: number
  /** Q3: her date pick */
  date?: DatePick
}

/** Props every question step screen receives from the flow. */
export interface StepProps {
  /** 1-based position in the flow: shown as LEVEL n and STAGE 0n */
  level: number
  /** the stage's name, e.g. "the big question" (shown upper-case) */
  stage: string
  /** everything stored so far this session, so a step can pick up where she left it */
  saved: StepResult
  /** store a result right away, before the step is done (e.g. a pick she may still change) */
  onUpdate: (result: StepResult) => void
  onDone: (result: StepResult) => void
}

/**
 * hold: screen fully covered (boot) · cover: blocks fill in ·
 * reveal: blocks clear away · idle: nothing on screen
 */
export type WipePhase = 'hold' | 'cover' | 'reveal' | 'idle'

export interface Point {
  x: number
  y: number
}

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export type FxItem =
  | { id: number; kind: 'ghost'; x: number; y: number; w: number; h: number }
  | { id: number; kind: 'spark'; x: number; y: number; dx: number; dy: number; color: string }
  | { id: number; kind: 'ring'; x: number; y: number }
  /** x/y: top-left where the bubble comes to rest (see lib/bubble.ts) */
  | { id: number; kind: 'bubble'; x: number; y: number; text: string }
