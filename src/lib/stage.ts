/** "stage 02 · love slots" (the Tagline shows it upper-case). */
export const stageLabel = (level: number, stage: string): string => `stage ${String(level).padStart(2, '0')} · ${stage}`

/** HUD lives grow with each stage: 3 on the first question, up to the full 5. */
export const livesFor = (level: number): number => Math.min(5, 2 + level)
