import { wordHelp } from './word-help'

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

// `count` different words of `length` letters that start with `prefix`.
const madeWords = (prefix: string, length: number, count: number): string[] =>
  Array.from({ length: count }, (_unused, index) =>
    `${prefix}${LETTERS[Math.floor(index / 26)]}${LETTERS[index % 26]}`.padEnd(length, 'X'),
  )

const helpWith = (
  prefix: string,
  length: number,
  words: string[],
  familiar: string[] = [],
  puzzleId = 'puzzle-one',
): ReturnType<typeof wordHelp> =>
  wordHelp({ dictionary: new Set(words), familiarWords: new Set(familiar), length, prefix, puzzleId })

describe('wordHelp', () => {
  describe('the list', () => {
    it.each([
      [4, 9],
      [6, 9],
      [7, 14],
      [8, 24],
      [9, 24],
    ])('lists every word when a %i-letter word has %i left', (length, count) => {
      const words = madeWords('B', length, count)

      expect(helpWith('B', length, words)).toStrictEqual({ kind: 'list', words })
    })

    it.each([
      [4, 10],
      [6, 10],
      [7, 15],
      [8, 25],
      [9, 25],
    ])('offers no list when a %i-letter word has %i left', (length, count) => {
      expect(helpWith('B', length, madeWords('B', length, count))).toBeNull()
    })

    it('lists a single word', () => {
      expect(helpWith('WEAT', 7, ['WEATHER', 'WEARING'])).toStrictEqual({ kind: 'list', words: ['WEATHER'] })
    })

    it('puts the words in alphabetical order', () => {
      expect(helpWith('BEA', 4, ['BEAT', 'BEAD', 'BEAN'])).toStrictEqual({
        kind: 'list',
        words: ['BEAD', 'BEAN', 'BEAT'],
      })
    })

    it('lists rather than gives when both would apply', () => {
      expect(helpWith('WEAT', 7, ['WEATHER'], ['WEATHER'])).toStrictEqual({ kind: 'list', words: ['WEATHER'] })
    })
  })

  describe('the given word', () => {
    const FAMILIAR = ['SOMETHING', 'SPACESHIP', 'STRANGELY', 'STRESSFUL', 'STRUCTURE', 'SUSTAINED']
    const WORDS = [...madeWords('S', 9, 40), ...madeWords('ST', 9, 40), ...FAMILIAR]
    const given = (prefix: string, puzzleId: string): unknown => helpWith(prefix, 9, WORDS, FAMILIAR, puzzleId)

    it('is familiar and starts with the letters typed', () => {
      expect(given('ST', 'puzzle-one')).toStrictEqual({
        kind: 'give',
        word: expect.stringMatching(/^(STRANGELY|STRESSFUL|STRUCTURE)$/),
      })
    })

    it('is the same word however the lists were ordered', () => {
      const reordered = wordHelp({
        dictionary: new Set([...WORDS].reverse()),
        familiarWords: new Set([...FAMILIAR].reverse()),
        length: 9,
        prefix: 'S',
        puzzleId: 'puzzle-one',
      })

      expect(reordered).toStrictEqual(given('S', 'puzzle-one'))
    })

    // AC-011. Each puzzle gives some word W for S. Whatever W is, its own first two letters must give W
    // again, or a player could cycle by backspacing.
    it.each(['one', 'two', 'three', 'four', 'five', 'six'])('does not change while it still fits: %s', (puzzleId) => {
      const first = helpWith('S', 9, WORDS, FAMILIAR, puzzleId) as { word: string }
      const longer = first.word.slice(0, 2)
      const crowded = [...WORDS, ...madeWords(longer, 9, 40)]

      expect(helpWith(longer, 9, crowded, FAMILIAR, puzzleId)).toStrictEqual({ kind: 'give', word: first.word })
    })

    it('differs between puzzles', () => {
      const words = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => JSON.stringify(given('S', id)))

      expect(new Set(words).size).toBeGreaterThan(1)
    })

    it('is never offered for a word of six letters or fewer', () => {
      expect(helpWith('S', 6, madeWords('S', 6, 40), ['SAAXXX'])).toBeNull()
    })

    it.each([7, 8, 9])('is offered for a word of %i letters', (length) => {
      const words = madeWords('S', length, 40)

      expect(helpWith('S', length, words, [words[3]])).toStrictEqual({ kind: 'give', word: words[3] })
    })
  })

  describe('no help', () => {
    it.each([
      ['no letters are typed', '', 4, ['BEAD']],
      ['the word is complete', 'BEAD', 4, ['BEAD']],
      ['no word can finish it', 'QX', 4, ['BEAD']],
      ['the word list is empty', 'B', 4, []],
    ])('is given when %s', (_label, prefix, length, words) => {
      expect(helpWith(prefix, length, words)).toBeNull()
    })

    it('is given when many words are left and none is familiar', () => {
      expect(helpWith('S', 9, madeWords('S', 9, 40), ['TABLEWARE'])).toBeNull()
    })
  })
})
