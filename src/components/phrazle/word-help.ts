import { wordsStarting } from './prefixes'
import { seededRandom } from '@utils/seeded-random'

// WHAT HELP A HALF-TYPED WORD GETS. Not a rule: nothing here decides whether a guess is valid, and
// nothing here reads the answer or the marks. It is handed no answer, so it cannot leak one. What it
// offers is what a player could learn by typing letters until the board stopped refusing them.
export type WordHelp = { kind: 'give'; word: string } | { kind: 'list'; words: readonly string[] }

export interface WordHelpRequest {
  dictionary: ReadonlySet<string>
  familiarWords: ReadonlySet<string>
  length: number
  prefix: string
  puzzleId: string
}

// The list is offered when FEWER than this many words are left. Longer words get a longer list,
// because more typing stands between a player and a short one.
const LONG_CUTOFF = 25
const MIDDLE_CUTOFF = 15
const SHORT_CUTOFF = 10

const cutoffFor = (length: number): number => {
  if (length >= 8) return LONG_CUTOFF
  return length === 7 ? MIDDLE_CUTOFF : SHORT_CUTOFF
}

// Shorter words are easy to start, and coming up with them is the game.
const MIN_GIVEN_LENGTH = 7

// ONE RANKING PER PUZZLE, NOT ONE DRAW PER PREFIX. Each word's rank depends only on the puzzle and the
// word, and the lowest rank that fits is given. So the same letters give the same word in every
// browser with nothing stored, and typing more letters changes the word only when it stops fitting.
// Seeding on the prefix instead would let S, ST and STR each give a different word, and a player could
// cycle through words by backspacing.
const pickFor = (puzzleId: string, words: readonly string[]): string => {
  const ranked = words.map((word) => ({ rank: seededRandom(`${puzzleId}:${word}`)(), word }))
  // `<` keeps the earlier word on a tie, and the words arrive alphabetically.
  return ranked.reduce((best, next) => (next.rank < best.rank ? next : best)).word
}

/** The help for the word being typed, or null when there is none to give. */
export const wordHelp = ({ dictionary, familiarWords, length, prefix, puzzleId }: WordHelpRequest): null | WordHelp => {
  if (prefix.length === 0 || prefix.length >= length) return null

  const words = wordsStarting(prefix, length, dictionary)
  if (words.length === 0) return null
  if (words.length < cutoffFor(length)) return { kind: 'list', words }
  if (length < MIN_GIVEN_LENGTH) return null

  const familiar = wordsStarting(prefix, length, familiarWords)
  return familiar.length === 0 ? null : { kind: 'give', word: pickFor(puzzleId, familiar) }
}
