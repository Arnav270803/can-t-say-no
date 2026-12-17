export type Screen = 'loading' | 'question' | 'win'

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
