import type { ComponentType } from 'react'
import { DateMapScreen } from './screens/DateMapScreen'
import { LetterScreen } from './screens/LetterScreen'
import { QuestionScreen } from './screens/QuestionScreen'
import { SlotScreen } from './screens/SlotScreen'
import type { StepProps } from './types'

export interface Step {
  /** stable id, also the screen key (q1, q2, ...) */
  id: string
  /** stage name under the logo: "STAGE 0n · <stage>" */
  stage: string
  Screen: ComponentType<StepProps>
}

/**
 * The questions, in order. The loader leads into the first one and each step's
 * onDone moves to the next; after the last comes the win screen. To add a
 * question, append an entry. ?q=N in the URL jumps straight to step N.
 */
export const STEPS: Step[] = [
  { id: 'q1', stage: 'the big question', Screen: QuestionScreen },
  { id: 'q2', stage: 'love slots', Screen: SlotScreen },
  { id: 'q3', stage: 'date map', Screen: DateMapScreen },
  { id: 'q4', stage: 'sealed letter', Screen: LetterScreen },
]
