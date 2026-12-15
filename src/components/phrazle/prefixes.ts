// WHICH WORDS IN THE LIST A HALF-TYPED WORD CAN STILL BECOME, and whether there are any, found by
// binary search on each keystroke.
//
// NOT A RULE, and it does not live in src/rules/ for the reason CLAUDE.md gives: nothing in
// lull-api/src/ imports it. It never decides whether a guess is accepted -- isValidGuess still does
// that at Guess -- it only lets the board say "no" a few letters earlier than the gate would, and
// lets the word help offer the words that are left. A prefix that survives here can still be refused at
// Guess, and a complete word is never judged by this file: the board asks everyWordInDictionary about
// those, so the verdict on a finished word is the rule's verdict and nobody else's.
//
// SORTED ARRAYS, ONE PER WORD LENGTH, rather than a trie or a set of every prefix. The list runs to
// about 141,000 words; a prefix set would hold several times that many strings, and a trie is a
// structure to maintain. A sorted array answers "does any word start with P" with one binary search:
// find the first word not less than P, and P is a live prefix exactly when that word starts with P,
// because every word that starts with P sorts into one contiguous run beginning there. Splitting by
// length first is what makes the answer "a word of THIS length", which is the only question a slot
// on the board can ask -- TOD starts TODAY, and TODAY does not fit a three-letter slot.
//
// `sort()` WITH NO COMPARATOR AND `<` IN THE SEARCH, and the pair must not be split. Both order by
// UTF-16 code unit, so the array is sorted by the same relation the search walks it with. A
// localeCompare on either side alone would put the run somewhere the other does not look.
//
// CACHED PER SET, weakly. The shell hands the board two live Sets, the list and its familiar words,
// and keeps handing it the same two, so the arrays are built once per Set rather than once per mount,
// and a superseded Set takes its arrays with it when it is collected. Rebuilding on identity rather
// than on content is right for the same reason: a new Set is a new list.
const cache = new WeakMap<ReadonlySet<string>, Map<number, string[]>>()

const byLength = (dictionary: ReadonlySet<string>): Map<number, string[]> => {
  const cached = cache.get(dictionary)
  if (cached !== undefined) return cached

  const built = new Map<number, string[]>()
  for (const word of dictionary) {
    const bucket = built.get(word.length)
    if (bucket === undefined) built.set(word.length, [word])
    else bucket.push(word)
  }
  for (const bucket of built.values()) bucket.sort()
  cache.set(dictionary, built)
  return built
}

// The index of the first word not less than `target`, or the length when every word is less.
const firstFrom = (words: readonly string[], target: string): number => {
  let low = 0
  let high = words.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (words[middle] < target) low = middle + 1
    else high = middle
  }
  return low
}

/**
 * Whether some word of exactly `length` letters in `dictionary` starts with `prefix`.
 *
 * Case-sensitive, like everyWordInDictionary: the board hands it canonical uppercase letters and the
 * list is uppercase. An empty prefix is live whenever the list has any word of that length.
 */
export const startsSomeWord = (prefix: string, length: number, dictionary: ReadonlySet<string>): boolean => {
  const words = byLength(dictionary).get(length) ?? []
  const first = firstFrom(words, prefix)
  return first < words.length && words[first].startsWith(prefix)
}

// Sorts after every A-Z letter, so `prefix + AFTER_LETTERS` sorts after every word the prefix starts
// and before the next word it does not.
const AFTER_LETTERS = '\uffff'

/** Every word of exactly `length` letters in `dictionary` that starts with `prefix`, alphabetically. */
export const wordsStarting = (prefix: string, length: number, dictionary: ReadonlySet<string>): readonly string[] => {
  const words = byLength(dictionary).get(length) ?? []
  return words.slice(firstFrom(words, prefix), firstFrom(words, `${prefix}${AFTER_LETTERS}`))
}
