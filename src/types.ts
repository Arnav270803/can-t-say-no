/** The loader, a question step (index into STEPS in flow.ts), or the win screen. */
export type Scene = 'loading' | 'win' | number

/** Q3's stops on the map */
export type DateStop = 'movie' | 'travel' | 'mkt' | 'dealer'
/** stops from the first version of the map: still accepted and shown for answers saved back then */
export type LegacyDateStop = 'coffee' | 'lake' | 'kasauli'
export type ShowTime = 'noon' | 'evening' | 'night'

/** Q3: where she picked for the first date (the movies need a showtime to count). */
export interface DatePick {
  pick: DateStop | LegacyDateStop
  showtime?: ShowTime
}

/**
 * Everything she answered, one key per question. The flow keeps this one
 * object; each step adds its part, the win screen reads it, and it is handed
 * to submitAnswers() once the letter is sealed.
 */
export interface Answers {
  /**
   * Q1: always YES. noAttempts: every press at NO (the first opens THINK AGAIN);
   * noDodges: how many of those the runaway NO dodged.
   */
  q1?: { result: 'yes'; noAttempts: number; noDodges: number }
  /** Q2: where the slot machine landed (always 10) */
  q2?: number
  /** Q3: the date pick */
  q3?: DatePick
  /** Q4: her sealed letter */
  q4?: { message: string }
}

/** Props every question step screen receives from the flow. */
export interface StepProps {
  /** 1-based position in the flow: shown as LEVEL n and STAGE 0n */
  level: number
  /** the stage's name, e.g. "the big question" (shown upper-case) */
  stage: string
  /** everything answered so far this session, so a step can pick up where she left it */
  saved: Answers
  /** store an answer right away, before the step is done (e.g. a pick she may still change) */
  onUpdate: (answer: Answers) => void
  onDone: (answer: Answers) => void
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
