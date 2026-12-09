import React, { useEffect, useId, useRef, useState } from 'react'

import { isRight } from './answers'
import { drawnRun, isGivenAway, usedTiles } from './display'
import { decode, decodeHints, encode, Guesses, MAX_GUESS } from './progress'
import { pinnedIndices } from './rungs'
import { Button } from '@components/button'
import { CategoryHeading } from '@components/category-heading'
import { FloorBar } from '@components/floor-bar'
import { LookUp, SETTLE } from '@components/look-up'
import { AnagramEntry, PuzzleComponentProps, ThemedAnagramsData } from '@types'

// THE ARRANGEMENTS A ROW CAN BE DRAWN IN, in wire order, or none at all if this board cannot draw
// the row. Every read of the letters on this bench goes through here.
//
// TWO SHAPES, AND BOTH ARE LIVE. lull-api now ships `scrambles`, a list of 1 to 4 that the reshuffle
// control cycles through; before that it shipped one `scramble`. The old shape is not history: it is
// what the deployed API answers with until the list change ships, and it is what every `lull:pack:`
// a device has already cached holds for as long as that pack is kept -- so it outlives the deploy
// rather than ending at it. A reader that took `scrambles` alone would refuse all four rows and draw
// a sign row over nothing, on a pack that is perfectly good.
//
// A SINGULAR ENTRY YIELDS A ONE-MEMBER LIST rather than a special case downstream, so exactly one
// thing in this file knows there were ever two shapes. It also lands in the state the new contract
// already has a rule for: length 1 means nothing to cycle to, and the control hides itself.
//
// THE LIST IS TAKEN AS GIVEN. It is never sorted, deduped, re-shuffled or extended here -- every
// member is separated from every other by a rule lull-api applied, and each was checked against the
// charged-string blocklist as a composed string. An arrangement this app invented would have passed
// neither gate, which is why this bench no longer permutes anything itself.
//
// EVERY MEMBER IS CHECKED, not just the first. `data` is opaque JSON, so `["ELKTET", 42]` is a list
// whose second press hands a number to spellOut and throws during render -- and the press that
// reaches it can be minutes after the mount that would have caught it.
const arrangementsOf = (entry: unknown): string[] => {
  // `typeof null` IS 'object', which is why the null clause is written out rather than assumed. A
  // pack can hold a null member -- JSON says so -- and without it the very next read is
  // `null.scrambles`.
  if (typeof entry !== 'object' || entry === null) {
    return []
  }

  const { scramble, scrambles } = entry as { scramble?: unknown; scrambles?: unknown }

  if (Array.isArray(scrambles)) {
    // An empty list is refused rather than falling through to `scramble`. The contract says there is
    // never a zero -- an entry that drew nothing costs the whole puzzle rather than shipping empty --
    // so a list that is present and empty is a malformed entry and not a legacy one.
    return scrambles.length > 0 && scrambles.every((run) => typeof run === 'string') ? scrambles : []
  }

  return typeof scramble === 'string' ? [scramble] : []
}

// A row this board can actually draw.
//
// STRUCTURAL, in isValidPuzzle's and hintsOf's spirit: it checks what this component DEREFERENCES
// and nothing else. The letters go to spellOut, which calls .split on them, so a non-string throws
// during render -- and a throw during render is not a blank row. ErrorBoundary catches it and swaps
// the whole app for "Lull got stuck", which its own comment calls the last resort for what storage
// and the registry were supposed to have validated.
//
// `answer` IS DELIBERATELY NOT CHECKED HERE, and that is not an oversight. isRight already carries
// `typeof answer === 'string'`, and a fixture depends on a row with an unusable answer still
// RENDERING: a board that refused those rows would hide the state rather than survive it, and the
// guards that stop a blank answer winning the game for the player would have nothing left to be
// tested against.
//
// ONE fixture against the clause named above, and TWO against the stricter one it is easy to reach
// for. `unusableAnswerThemedAnagrams` is `answer: undefined` and breaks under `typeof answer ===
// 'string'`; `blankAnswerThemedAnagrams` is `answer: ''`, which IS a string and sails through that
// check -- it only breaks under a non-blank test like `answerOf`'s `answer.trim() !== ''`. An
// earlier version of this comment said two against the named clause, which was one too many.
//
// ASKED AS "does this row have letters to draw", which is one question rather than two. The null
// clause, the object clause and the string clause all live in `arrangementsOf` now, so there is no
// second place that can learn a different answer about the same entry -- and a row this refuses is
// exactly a row whose letters could not be read.
const isEntry = (entry: unknown): entry is AnagramEntry => arrangementsOf(entry).length > 0

// The win, and it is the COMPLETE news: it replaces the fourth row's own sentence rather than
// following it, because `SPATULA is right — 0 to go.` becomes false the instant this is true. It
// does not restate the four answers, which are standing in the four boxes the player is looking at.
const SOLVED = 'Solved. You got all four.'

// What a shuffle says, and it is said because a press that changes only the letters on the plate
// changes NOTHING a screen reader is watching: the runs are inside role="img" elements whose names
// are re-computed silently, so without this sentence the control is a button that does nothing at
// all for the one reader who cannot check the plate.
//
// IT NAMES THE ROW, because a press moves exactly one. The board-wide `Letters shuffled.` this
// replaced was true of a control that stepped every row in play at once; a per-row press that said
// it would claim three rows moved that did not. The ordinal is 1-based and matches the button's own
// name and the box's `Answer N of 4`, so the three things a reader hears about one row agree.
const shuffledRow = (index: number): string => `Row ${index + 1} shuffled.`

// Lucide's `shuffle` (Lucide, ISC license), five subpaths stroked with no fill, like every other glyph in this product:
// two crossing lines with an arrowhead on each right-hand end. It replaced a refresh mark -- a ring
// with an arrow turning out of it -- which players read as "refresh" and pressed expecting the
// puzzle to reload. Crossing arrows are the mark every music player uses for "play in another
// order", which is exactly what this press does to a row's letters.
//
// A 0 0 24 24 VIEWBOX DRAWN AT 18px, the size the refresh mark settled on after being rasterized and
// looked at: 2/24 of 18px is 1.5px on screen, the same hairline every other glyph here draws, and at
// 16 the arrowheads close up into blobs.
const SHUFFLE_GLYPH = [
  'M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22',
  'm18 2 4 4-4 4',
  'M2 6h1.9c1.5 0 2.9.9 3.6 2.2',
  'M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8',
  'm18 14 4 4-4 4',
]

// The shuffle button's box: exactly 44 x 44, the smallest target a thumb can be asked to find (WCAG
// 2.5.5). Button's BASE already supplies `min-h-11` and `items-center`; `w-11` fixes the width and
// `justify-center` centers the glyph across it. `size="sm"` is what makes that fit rather than
// overflow: its 12px padding a side plus the 18px glyph is 42px, inside 44, where `md`'s 16 a side
// is 50 and the glyph would spill out of a box narrower than its own content.
const SHUFFLE_BUTTON = 'w-11 shrink-0 justify-center'

// THE STANDING LINE, and it is the one rule of this game nobody can guess on arrival -- the exact
// analog of the tile bench's left-to-right rule and the cipher bench's one-substitution rule. The
// theme heading says what the four rows are about; it does not say that all four answers fit it, and
// that is the fact the puzzle turns on.
//
// It goes in the floor rather than under the sign row because the floor is pinned to the bottom of
// the bench while the board scrolls -- a rule printed at the top of the board is a rule that leaves
// the screen the moment the player starts working. The sign row stays too, but it is one 46px band
// that already holds the tally, and a full sentence there would truncate.
//
// Passed as FloorBar's `resting`, which is a SIBLING of the live region and never a child: a
// role="status" element mounted with text already in it is a region NVDA and JAWS were never
// watching, which would cost this bench every announcement it makes.
const INSTRUCTION = 'The letters in each row spell one word, and all four fit the theme.'

// 128px is sized for "Play again", which is now the ONLY thing this slot ever holds. It used to
// share the position with "Check" and the number was the longer of the two, so that the control's
// edge did not move at the exact instant the player won; Check is gone -- the rows lock themselves
// on the keystroke that makes them right, so there was never anything to press it for -- and what
// the width is for now is simply that the one control on this floor is not a 70px button floating at
// the end of an empty row. THE MEASUREMENT IS IN missingvowels/index.tsx and is not repeated here --
// one number derived in two places disagrees the first time either is re-measured. This is a
// cross-reference, which fails loudly because a reader follows it, rather than a copy, which fails
// silently.
const CONTROL_SLOT = 'min-w-[128px] shrink-0 justify-center'

// Appended to a repeated message so a live region has something to announce. `say` with an
// identical string is an Object.is bail-out: the DOM text never changes, and role="status" is keyed
// to a change rather than to a write. It matters here for exactly one case and that case is real --
// a player who presses the same row's shuffle twice, which says `Row 1 shuffled.` both times and is
// the only sentence on this bench that can follow itself. It used to be a second press of Check, which
// is gone: the rows lock themselves on the keystroke that makes them right, so there was never
// anything to press it for. Written as the escape rather than as
// the character: a literal zero-width space is invisible in source, so an editor, a formatter or a
// careless selection can delete it and leave a constant that is the empty string and a mechanism
// that does nothing. Alternated on the low bit of a counter rather than accumulated, so the mark
// stays one character however long the session runs.
const REPEAT_MARK = '\u200b'

// COPIED FROM missingvowels/index.tsx, NOT IMPORTED. It is module-private there, and exporting it
// so a second board can reach into the first is a coupling that outlasts the five lines it saves.
// Two uses is not a pattern.
//
// A scramble read as one string is gibberish, so the visible run is hidden and the element's NAME
// spells the letters out instead: a blind player gets the same letters a sighted player reads off
// the plate, rather than word-shaped noise.
const spellOut = (displayed: string): string =>
  `The letters are ${displayed
    .split(' ')
    .map((chunk) => chunk.split('').join(' '))
    .join(', then ')}`

// The box's description: the letters, and which of them a rung has already put in place.
//
// THE SECOND SENTENCE IS NOT A REPEAT OF THE ROW ABOVE, and that is why it is here rather than left
// to the per-letter images. A reader who browses the row meets each letter and hears "revealed" on
// the pinned ones; a reader who tabs straight into the box meets only this string, and without the
// clause they would be told the letters and not which of them are true -- which is the entire thing
// the rung bought.
//
// It is silent when nothing is pinned, so an unhinted board's description is byte for byte what it
// always was.
const describeRow = (displayed: string, pinned: ReadonlySet<number>): string => {
  const revealed = [...displayed].filter((_letter, at) => pinned.has(at))
  if (revealed.length === 0) return spellOut(displayed)

  // `is`/`are` rather than a bracketed plural. This string is spoken, and "1 letter(s)" is a
  // sentence no reader should have to parse aloud.
  const verb = revealed.length === 1 ? 'is' : 'are'
  return `${spellOut(displayed)}. ${revealed.join(', ')} ${verb} revealed and in place.`
}

// The sentence a row's name gains once the draft has crossed tiles off, so a reader browsing the
// row is told what a sighted player sees struck through. Empty when nothing is crossed off, so an
// untouched row's name is byte for byte what it always was. `is`/`are` for describeRow's reason.
const usedClause = (displayed: string, used: ReadonlySet<number>): string => {
  const letters = [...displayed].filter((_letter, at) => used.has(at))
  if (letters.length === 0) return ''

  return `. ${letters.join(', ')} ${letters.length === 1 ? 'is' : 'are'} used`
}

// The sign over the working surface. `.lull-signrow` (index.css) is the whole band -- height,
// ground, hairlines and gutter -- because five benches draw the same one, and a band they all share
// is the grammar rather than a string copied five times.
//
// Sticky, for the cipher bench's reason: the bench is the one scroller, and once the breadcrumb and
// title have scrolled away this band pins to its top -- letting it go too would take `2 of 4 right`
// off the screen, the number a player checks most and the only place it is written. The theme opens
// the plate as a heading and scrolls away with it rather than being repeated here; see
// CategoryHeading.
//
// A <div> AND THE FIRST CHILD OF THE BOARD, both by convention rather than taste. The shell lays its
// hint control over this band's right end from outside the board (the band reserves the space through
// `.lull-bench[data-hint-dock]`), and the two only coincide if this is the first thing in the board.
// A flex column with a control laid over it is a block's job, not a paragraph's.
//
// No `ms-auto` on the tally: the band is a flex column, where an auto inline margin would push the
// tally to the right edge -- under the hint control.
const SIGN_ROW = 'lull-signrow sticky top-0'
const TALLY = 'shrink-0'

// The working column: the theme heading over the rows. .lull-board carries no padding of its own --
// `.lull-board` in index.css is two declarations and neither is padding -- so this element supplies
// the page gutter, the same way the sibling bench's inner column does. Forget it and the letters run
// to the screen edge and every width the spec measured is wrong by 32px. Nothing in this suite can
// assert it: a class string read back would prove a string was written rather than that a gutter
// was drawn, and style assertions are banned. It is carried by the device check and by this comment.
//
// A wrapper rather than the list itself, because the heading cannot go inside the <ol>: a list's
// children are its items, and a heading made an item would make the four rows five.
const PLATE =
  'flex flex-1 flex-col gap-[var(--lull-s4)] bg-[var(--lull-plate)] py-[var(--lull-s4)] ' +
  'pr-[var(--lull-gutter-right)] pl-[var(--lull-gutter-left)]'

// The rows' own column, at the plate's own gap.
const ROWS = 'flex flex-col gap-[var(--lull-s4)]'

// The scramble line and the box under it, 4px apart, as one row -- 92px (44 + 4 + 44), because the
// line is held at 44 on every row; see SCRAMBLE_LINE_HELD. They are one object: the thing
// being worked on and the thing you work on it with, which is what lets the browser's own
// reveal-on-focus bring both into view together when the keyboard is up.
const ROW = 'flex flex-col gap-[4px]'

// The scramble and its shuffle button on one line, the letters at the left and the button at the
// right end, where it lines up with the box's right edge below. On a right row the line holds the
// word and its lookup link, the link set against the word (see `me-auto` below) so it reads as being
// about that word. `min-w-0` on the letters (below) is what lets a long run wrap rather than push the
// button off the row.
//
// `flex-wrap` is for the right row, where the word does not break: a settled word too long to share
// one line with the link pushes the link onto a line of its own, at its start. MANDARINS beside the
// link at 320px leaves 24px, so today's longest answer never wraps; the rule is for the next one.
const SCRAMBLE_LINE = 'flex flex-wrap items-center justify-between gap-[var(--lull-s2)]'

// HELD AT 44px ON EVERY ROW, WHATEVER IT IS SHOWING. A right row puts the lookup link where the
// shuffle stood, and that link is 44px tall, so every row has a 44px thing to show at some point in
// its life -- a row whose pack shipped one arrangement included, since it can still go right. A line
// that grew to fit the link would drop every row below by 18px on the keystroke that solved this one
// -- the board jumping under the player at the moment it should sit still. So the height is fixed for
// the life of the board, and the price is ~18px on a one-arrangement row before it is right.
const SCRAMBLE_LINE_HELD = 'min-h-11'

// THE SETTLE: a right row's word fades in over the scramble it replaces, on LookUp's shared SETTLE
// transition (Button's own 380ms and --lull-float). `starting:` is Tailwind's @starting-style, which gives a
// freshly mounted element its first style to transition FROM -- and the word IS a fresh element,
// because the right branch below swaps the scramble's <p> for another one. So there is no timer and
// no keyframes: mounting the word is the trigger.
//
// ONLY ON A ROW THAT WENT RIGHT IN THIS SESSION. @starting-style also applies on a page's first
// render, so a restored solved board would fade all four words in on arrival, announcing a win the
// player made yesterday; `rightAtMount` below is what holds this class off those rows.
// motion-reduce: the word is simply there. jsdom lays nothing out and style assertions are banned,
// so this is carried by the device check and by this comment.
const SETTLE_IN = `${SETTLE} starting:opacity-0`

// Sign cut and tracked, like the sibling bench's phrase, and smaller: nine letters is not a phrase
// and this band has four rows to place rather than one. No pl-[0.32em] correction, because these
// runs are left-aligned rather than centered -- the padding on that bench exists only to re-center
// a run whose trailing letter-space pushed it off center.
const SCRAMBLE =
  'lull-sign min-w-0 text-[clamp(1.25rem,6vw,1.625rem)] leading-[1.2] tracking-[0.28em] break-words text-[var(--lull-ink)]'

// A letter a rung pinned into its true position. WEIGHT AND AN UNDERLINE, never hue alone -- the
// same call the cipher bench makes for its revealed squares, and for the same WCAG 1.4.1 reason: the
// letters around it are already --lull-ink on --lull-plate, and a pinned tile told apart by which of
// two inks it draws is a tile nobody with a color vision deficiency can find.
//
// A RULE UNDER THE LETTER rather than a box around it. These runs are tracked at 0.28em and wrap on
// word boundaries; a border would give each pinned letter its own edge inside a line of loose
// letters and read as a second grid. An underline sits in the space the tracking already leaves and
// says "this one is fixed" without changing the line's rhythm.
//
// None of that is what carries the fact. The tile's accessible NAME says "S, revealed", so a reader
// who sees no rule at all is told plainly; the treatment here is for the player looking at the row.
// jsdom lays nothing out and style assertions are banned in this repo, so this string is carried by
// the device check and by this comment.
const PINNED = 'font-semibold underline decoration-2 underline-offset-4'

// A tile the player's draft has used. A STRIKE AND MUTED INK, and the strike is what carries it:
// muted beside ink is a tone shift a glance can miss, and a line through the letter is one discrete
// sign that reads cold. Muted on plate is a pair contrast.test.ts holds at 4.5:1, so a crossed-off
// letter is still readable -- the player may need to check which E they used.
//
// THE TRACKING MOVES TO A MARGIN on a struck tile. letter-spacing is drawn after each glyph INSIDE
// its box, so the strike would run on into the 0.28em gap and join the next letter like a dash.
// tracking-normal plus a 0.28em end margin lays the tile out exactly where it was and keeps the line
// on the letter.
//
// A pinned tile the draft has used wears both lines. `underline` and `line-through` are both
// `text-decoration-line`, and two Tailwind utilities for one property are resolved by stylesheet
// order rather than by class order, so the pair is stated as one value.
const USED = 'tracking-normal me-[0.28em] text-[var(--lull-muted)] line-through decoration-2'
const PINNED_USED =
  'tracking-normal me-[0.28em] text-[var(--lull-muted)] font-semibold decoration-2 underline-offset-4 ' +
  '[text-decoration-line:underline_line-through]'

const tileClass = (pinned: boolean, used: boolean): string | undefined => {
  if (used) return pinned ? PINNED_USED : USED
  return pinned ? PINNED : undefined
}

// --lull-rule, never --lull-hair: this border is the whole of what tells a player where the box
// they type into begins, and hair is decoration that must never identify a control. `min-w-0
// flex-1` rather than `w-full`, and min-w-0 is the load-bearing half: a flex item's default
// `min-width: auto` refuses to shrink below its own content, so without it a long guess pushes the
// chip off the end of the row instead of scrolling inside the box.
//
// THE TWO SCROLL MARGINS ARE THE MITIGATION NOTHING IN THIS SUITE CAN DEFEND. With the keyboard up
// the bench scrolls, and the browser's own reveal-on-focus aligns the focused box to an edge of the
// scrollport -- but the bench's top and bottom edges are covered by sticky bands, so without these
// the box would land under one of them.
//
// scroll-mt-[102px] is the TOP: the sign row (46px, pinned once the crown has scrolled away) plus
// this row's own scramble line, which has to stay readable above the box because those are the
// letters the player is typing from. The line is held at 44px on every row, 4 more is the gap under
// it, and 8 is air: 46 + 44 + 4 + 8 = 102.
//
// The scroll-mb is the BOTTOM: the floor is a sticky band inside the same scroller, and an unsolved
// board's floor is the ribbon (52px) and the safe strip (--lull-s2 plus the device's bottom inset).
// Solved, the floor adds Play again's row, but a solved board's boxes are readOnly and nothing is
// being typed into them.
//
// jsdom lays nothing out, and reading the class back would prove a string was written rather than
// that a box was revealed, so these numbers are carried by the device check and by this comment.
const BOX =
  'min-h-11 min-w-0 flex-1 scroll-mt-[102px] scroll-mb-[calc(52px+var(--lull-s2)+env(safe-area-inset-bottom))] ' +
  'rounded-[var(--lull-r-md)] border border-[var(--lull-rule)] bg-[var(--lull-raised)] px-[var(--lull-s3)] ' +
  'py-[var(--lull-s2)] text-lg text-[var(--lull-ink)]'

// Ink on plate, a pair contrast.test.ts already holds. The check glyph beside it is aria-hidden
// decoration; the WORD is the carrier, because nothing on this board may be told by a mark alone.
const CHIP = 'flex shrink-0 items-center gap-[4px] text-[12.5px] font-semibold text-[var(--lull-ink)]'

export const ThemedAnagramsBoard = ({
  onProgress,
  onReset,
  onSolved,
  progress,
  puzzle,
}: PuzzleComponentProps<ThemedAnagramsData>): React.ReactNode => {
  const { entries, theme } = puzzle.data
  // Guarded once and read twice, by the heading and by every right row's lookup -- see the heading
  // for why a non-string theme must never reach either.
  const themeText = typeof theme === 'string' ? theme : ''

  // REFUSED WHOLE, never in part -- the refusal `decode` makes one file over and the one
  // gofigure/board.ts states in the same words: a half-drawn board is "a state with no test and no
  // way back out", and here it is worse than that, because a puzzle showing two of four rows looks
  // like one the player can finish while it is one they cannot.
  //
  // `entries` IS THE LAST UNGUARDED DEREFERENCE ON THIS BOARD. isValidPuzzle leaves `data` opaque, so
  // the wire can deliver a string, a null member, or nothing at all where the type promises four
  // entries -- and every one of those is a throw during render rather than a blank row.
  //
  // EXACTLY FOUR, and the length clause is the half that matters most. Every consumer below assumes
  // four: the tally's `of 4` is a literal, `decode` returns a four-tuple whatever the pack says, and
  // `solved` compares a count against `rows.length`.
  //
  // THREE VALID ENTRIES WAS THE WORST SHAPE THIS BOARD COULD BE HANDED, and it passed
  // every-is-an-entry cleanly. Fill all three and the tally reads `3 of 4 right` while the floor
  // announces `Solved. You got all four.` and offers `Play again` -- and because the player
  // TRANSITIONS into solved in-session, the mount-seeded ref does not swallow it, so `onSolved`
  // fires and the shell writes the win to `lull:meta`, where solved ids are never pruned. A false
  // win, kept forever, on a puzzle nobody finished. Pressing the Play again it offers then wipes the
  // rungs the player really did spend. The rowless guard stopped at length 0 and this is strictly
  // worse than what it stopped.
  //
  // FIVE GOES THE SAME WAY, and refusing is better than either alternative I weighed. A fifth row
  // left readOnly, or handed a controlled '', still draws a board that looks playable and cannot be
  // won -- `solved` would need five rights and the drafts only carry four. That is the state this
  // file already refuses to draw two paragraphs up. `decode` refuses a string that is not exactly
  // four parts, for this reason; this is the same rule on the other side of the same board.
  const rows: AnagramEntry[] = Array.isArray(entries) && entries.length === 4 && entries.every(isEntry) ? entries : []

  // Restored once, at mount. The shell keys this component on the puzzle id, so a different puzzle
  // is a different component rather than a prop change. `decode` refuses a malformed string whole,
  // so this is four drafts or four empties and never a half-restored board.
  const [guesses, setGuesses] = useState<Guesses>(() => decode(progress).guesses)

  // The arrangements each row can be drawn in, in wire order. Derived rather than stored, because
  // it is a read of the pack and the pack does not change under this component.
  const arrangements: string[][] = rows.map(arrangementsOf)

  // WHICH ARRANGEMENT EACH ROW IS SHOWING, which is a view of the pack and never a fact about the
  // puzzle. All at 0 on arrival, because `scrambles[0]` is the board as it first appears; a press
  // steps each row one along its own list and wraps.
  //
  // AN INDEX RATHER THAN THE STRING, and the difference is worth stating: an index cannot hold
  // letters the pack never shipped. The first version of this control permuted the run itself with
  // Fisher-Yates, which put an arrangement on screen that had passed none of lull-api's gates --
  // neither the difficulty dial nor the charged-string check, which is run over every member of the
  // composed list precisely because this button reaches all of them.
  //
  // DELIBERATELY NOT PERSISTED, and that is the design rather than a corner cut. Progress is the
  // player's WORK -- what they typed -- and which arrangement they pressed their way to is not work.
  // Storing it would put a display position in a key `decode` would then have to parse, and the
  // grammar there is four drafts and nothing else. So a walk away and back redraws `scrambles[0]`,
  // the board as the pack presents it.
  const [cursors, setCursors] = useState<number[]>(() => rows.map(() => 0))

  // The letters a row is showing. The cursor is only ever written modulo its own row's length, so
  // this is always in range and needs no fallback.
  const runOf = (index: number): string => arrangements[index][cursors[index]]

  // WHAT THE LADDER HAS PINNED, READ OFF THE LIVE `progress` PROP ON EVERY RENDER -- never off the
  // mount-time state above, and that is the whole of why a bought rung appears at once.
  //
  // The shell writes a purchase into this board's own progress string and then re-renders it with a
  // new `progress`. The four drafts were read in a lazy initializer at mount and have not moved, so
  // a board that took its pins from state would sell a rung, charge for it, and show nothing until
  // the player reloaded the page. Re-reading here is two `lastIndexOf` calls and a split of at most
  // a dozen characters, against a remount that would throw away everything typed but unsaved and
  // reset all four rows to `scrambles[0]`.
  //
  // THE BOARD READS THIS AND NEVER WRITES IT. `encode` still writes the four drafts and nothing
  // else, and PuzzleFrame re-attaches the tail through the adapter's `merge` -- so the board cannot
  // clobber a rung on its next keystroke, which is the failure the one-writer rule exists to make
  // unrepresentable. It knows nothing about hints beyond this list: no ladder, no count, no
  // sentence, no control.
  const spent = decodeHints(progress).hints

  // WHETHER THIS ROW CAN BE PINNED AT ALL, asked once so the two functions below cannot disagree.
  //
  // `answer` IS CHECKED HERE BECAUSE `isEntry` DELIBERATELY DOES NOT -- see its comment: a row with
  // an unusable answer still has to RENDER, or the guards that stop a blank answer winning the game
  // would have nothing left to be tested against. `pinnedDisplay` spreads the answer and returns a
  // run of the ANSWER'S length, so an absent one throws during render and a blank one would replace
  // the row's letters with nothing at all.
  //
  // THE LENGTH COMPARISON IS THE SECOND HALF and it is not belt and braces. lull-api proves every
  // scramble is a permutation of its answer at construction, but `data` is opaque JSON off the
  // network, so a pack CAN arrive with the two out of step -- and pinning would then quietly redraw
  // the row at the answer's length, adding or dropping tiles the player was counting.
  const canPin = (index: number): boolean => {
    const { answer } = rows[index]
    return typeof answer === 'string' && answer.length === runOf(index).length && answer.length > 0
  }

  // Which positions of a row's answer the ladder has handed over.
  const pinnedIn = (index: number): ReadonlySet<number> =>
    canPin(index) ? pinnedIndices(spent, index, rows[index].answer.length) : new Set<number>()

  // THE RUN AS IT IS DRAWN: revealed letters standing in their true positions, the rest filling the
  // gaps in the current scramble's own order, skipping one occurrence per pinned letter -- and never
  // spelling the answer while there is still something to work out. See `drawnRun`, which owns both
  // halves.
  //
  // TWO ALTERNATIVES WERE REJECTED AND ARE RECORDED HERE so the call site does not relitigate them,
  // with the reasons from `drawnRun`'s own doc comment. RE-SHUFFLING THE UNPINNED REMAINDER churns
  // letters the player is actively reading, so the board would change more than the hint justifies --
  // a rung that bought one fact must not move the other six tiles, which is also why the anti-spell
  // repair is ONE swap rather than a redraw. CHOOSING A PRE-GATED SCRAMBLE THAT ALREADY HAS THE
  // LETTER IN PLACE cannot work at all: lull-api's severity dial MINIMIZES positional agreement --
  // `maxSharedPositions` is `floor(length / 3)` -- so usually no member of `scrambles` has the
  // revealed letter where the answer wants it, and a row would silently fail to pin with nothing to
  // say why.
  //
  // A row with nothing pinned takes the same path rather than a branch around it: with an empty
  // pinned set the pool is the scramble in its own order and every position takes the next letter,
  // so `drawnRun` is the identity there and one code path is one thing to reason about.
  const displayOf = (index: number): string =>
    canPin(index) ? drawnRun(rows[index].answer, runOf(index), pinnedIn(index)) : runOf(index)

  // WHICH ROWS THE LADDER HAS ALREADY DECIDED, and therefore which boxes the board fills in itself.
  //
  // A row whose unpinned positions can hold only one word is a row with nothing left to work out --
  // one gap with one letter for it, or two positions and a single doubled letter to fill them. Making
  // the player type out a word the plate is already showing them is busywork, and on the doubled case
  // it is worse than that: `drawnRun` cannot rearrange those tiles to avoid spelling the answer, so
  // the board would be printing the word and still asking for it.
  //
  // ASKED THROUGH `isGivenAway` RATHER THAN OFF `pinnedIn` ABOVE, and the difference is load-bearing.
  // `canPin` -- which `pinnedIn` goes through -- also refuses a row whose scramble and answer are
  // different lengths, which is a DRAWING concern: `drawnRun` returns a run of the answer's length, so
  // a mismatched pack would silently add or drop tiles. The ADAPTER has no scramble and cannot ask
  // that question, so a board that folded it in here would disagree with the adapter about which rows
  // are settled on exactly those packs -- and `change` below rebuilds all four drafts from this list,
  // so a disagreement is a keystroke in one row quietly clearing an answer in another.
  //
  // Mapped over `rows` rather than over `guesses`, so a pack this board refused leaves an empty list
  // and every index below reads `undefined`, which is falsy -- rather than reaching into `rows[index]`
  // on a board that has no rows.
  const givenAwayRows: boolean[] = rows.map((entry, index) => isGivenAway(entry.answer, spent, index))

  // THE FOUR DRAFTS AS THE BOARD SHOWS THEM: what the player typed, with a settled row standing in its
  // own answer. Everything downstream reads this and not `guesses` -- the boxes, the chips, the tally,
  // the win and every write back out -- so there is one value that says what is on screen.
  //
  // DERIVED, EXACTLY AS `rights` AND `solved` ARE. `guesses` stays the player's own typing, and this is
  // the overlay, which is the same split the cipher bench draws between its `mapping` and its `board`.
  // Storing the answer into `guesses` instead would make Play again's job two things rather than one:
  // the ladder is dropped by `onReset` and the row un-settles itself, with nothing to unwind here.
  const shown: Guesses = guesses.map((guess, index) => (givenAwayRows[index] ? rows[index].answer : guess)) as Guesses

  // The tiles a row's draft has crossed off -- see `usedTiles`. Read off `shown`, so it follows the
  // box the player is looking at. A right row draws the word instead of tiles and never asks.
  const usedIn = (index: number): ReadonlySet<number> => usedTiles(displayOf(index), shown[index], pinnedIn(index))

  // A TRANSIENT, so it is empty at mount, which is what keeps the region unoccupied on a first
  // render: NVDA and JAWS announce changes inside a region they are ALREADY watching. Anything this
  // board wants to say at rest goes through FloorBar's `resting` instead, which is a sibling of the
  // region and never inside it.
  const [message, setMessage] = useState({ nonce: 0, text: '' })

  // Every write to the ribbon goes through here, so no caller has to remember that saying the same
  // thing twice is a different job from saying it once. The counter is what the DOM sees change.
  const say = (text: string): void => setMessage((previous) => ({ nonce: previous.nonce + 1, text }))

  // WHERE FOCUS GOES WHEN `Play again` REMOVES ITSELF. The press comes from the control, so the
  // control is the focused element at the moment it stops being rendered, and focus falls to <body>
  // -- from which the next Tab restarts at the top of the page. There used to be nothing to do here:
  // `Check` stood at the same position under the same element type, so React kept the node and focus
  // simply stayed on it. Check is gone, so the board has to say where the caret lands, and the first
  // box is the answer a player who just asked to start over is walking to anyway.
  //
  // The FIRST box only. A ref per row would be four refs to serve one press, and there is no second
  // place on this bench that moves focus.
  const firstBox = useRef<HTMLInputElement>(null)

  // ONE useId FOR THE WHOLE BOARD, composed with the row index. React guarantees uniqueness per
  // component instance, so four rows cannot collide and neither can two boards -- which is the case
  // CLAUDE.md names as the day duplicate ids become real. puzzle.id would also work today and does
  // not survive that day. Both of these are IDREF targets: boxId is pointed at by the row's label's
  // htmlFor, lettersId by the box's aria-describedby, and the suite resolves both ends of both.
  const uid = useId()
  const boxId = (index: number): string => `${uid}-box-${index}`
  const lettersId = (index: number): string => `${uid}-letters-${index}`

  // DERIVED, NEVER LATCHED, and locking is a consequence of the derivation rather than a second
  // stored fact that could disagree with it. A restored board recomputes all four locks from the
  // guesses alone, which is why progress stores guesses and nothing else.
  //
  // Locking on a correct prefix cannot misfire: the scramble and the answer are the same multiset
  // and the same length, proved at construction, so no longer string over those letters is ever a
  // legal answer -- a player who typed SPATULA and meant to keep going had already typed it.
  // `rows` IS AT MOST FOUR AND `current` IS EXACTLY FOUR, so this index is always in range. It used
  // to carry a `?? ''` against a five-entry pack, whose fifth row read `current[4]` as undefined and
  // threw inside normalizeAnswer during render -- but `rows` now refuses any length but four, so
  // there is no fifth row to index and the fallback became unreachable. It is gone rather than kept
  // as belt-and-braces, because an unreachable guard with eleven lines arguing for it reads to the
  // next person as a live hazard, and the coverage report called it out as the only uncovered branch
  // in the file.
  const rightIn = (current: Guesses): boolean[] => rows.map((entry, index) => isRight(current[index], entry.answer))

  // Asked of `shown` rather than of `guesses`, so a row the ladder settled is right for the same
  // reason a typed one is: its box holds the answer. Nothing here decides that a word is correct on
  // its own -- `isRight` still adjudicates, against the pack's own answer -- and a settled row simply
  // arrives at the comparison with the answer already in it.
  const rights = rightIn(shown)
  const right = rights.filter(Boolean).length
  // `rows.length > 0 &&` IS THE WHOLE GUARD, and it landed one commit early because that is the
  // commit that made it destructive. `right === rows.length` alone is `0 === 0` on a pack this board
  // could not draw -- and `isValidPuzzle` leaves `data` opaque, so the wire can deliver one. That
  // used to be a wrong sentence: the floor stood `Solved. You got all four.` over a board with no
  // rows. Once the control became a ternary it turned into a `Play again` button, and one press
  // raises `onReset`, which the shell answers by writing `''` over the whole record -- taking the
  // rungs a player actually spent, on a board that never had a box to type in. THE STORE MOVED AND
  // THE HAZARD DID NOT: it used to be the shell's `removeHints` deleting `lull:hints:<puzzleId>`,
  // and it is now the ladder co-located in this board's own progress string. The shape that loses
  // something is still the same one, because `isEntry` here and `entriesOf` in ./hints.ts read
  // different fields -- four intact `answer`s beside malformed `scrambles` empty `rows` while the
  // adapter still builds a ladder, so there is a purchase with no board under it.
  //
  // NOT what the plan says it prevents. Its text has a rowless board firing `onSolved` and the shell
  // recording a false win, and that is already impossible: the mount-seeded `reported` ref never
  // sees a transition, so `onSolved` is not called. Measured, not assumed.
  const solved = rows.length > 0 && right === rows.length

  // Reported from an effect guarded by a ref seeded at MOUNT, rather than from an inline call
  // inside `change`. Everything on this board is derived: `solved` is a value with no single event
  // that produces it, and Play again can un-solve it, so the report belongs where the value is read
  // and not at whichever handler happened to change a guess. Seeding with the mount-time value is
  // what makes "not at mount for a restored solved board" structural instead of argued -- the shell
  // marked that puzzle solved when the player actually won it.
  const reported = useRef(solved)
  useEffect(() => {
    if (solved && !reported.current) onSolved()
    reported.current = solved
  }, [onSolved, solved])

  // WHICH ROWS WERE RIGHT WHEN THE BOARD ARRIVED, so only a row the player made right here settles
  // with a fade -- see SETTLE_IN. Seeded at mount for the same reason `reported` is, and it only ever
  // forgets: a row that stops being right (Play again is the one way) drops its flag, so winning it
  // again later in the same session fades in like any other in-session win. A reveal remounts the
  // board and so re-seeds this ref, which means a row the reveal just made right appears without the
  // fade. That is accepted.
  const rightAtMount = useRef(rights)
  useEffect(() => {
    rightAtMount.current = rightAtMount.current.map((was, index) => was && rights[index])
  })

  // WHAT A PURCHASE DID TO THE BOARD, so the one state change on this bench that used to happen in
  // silence stops doing so.
  //
  // `change` says `SPATULA is right — 2 to go.` and it is the only thing that does -- but a rung that
  // settles a row never reaches it: the press is in the SHELL's hint bar, the adapter writes the
  // string, and this board learns about it as a changed `progress` prop. The row went right with the
  // chip appearing and the tally moving and not a word said, which is exactly the lost work every
  // sentence on this bench exists to prevent, and it is worse for a reader who has neither.
  //
  // FIRED ON THE RUNG COUNT AND NOTHING ELSE, and the ref is seeded with the MOUNT-TIME count so a
  // returning player is not told about a purchase they made yesterday.
  //
  // THE LAST RUNG NAMES THE ROW. `open` appends exactly one rung per press and a rung is aimed at one
  // entry, so at most one row can be settled by a purchase and there is no list to compose. Reading
  // the entry off the rung is also what keeps this from re-announcing a row an EARLIER rung settled.
  //
  // The solve REPLACES the row's own sentence rather than following it, exactly as it does on the
  // winning keystroke: `LADLE is right — 0 to go.` is not what a player who has just finished wants
  // to be told.
  const announcedRungs = useRef(spent.length)
  useEffect(() => {
    const bought = spent.length > announcedRungs.current
    announcedRungs.current = spent.length
    if (!bought) return

    if (solved) {
      say(SOLVED)
      return
    }
    const aimed = spent[spent.length - 1]?.entryIndex
    if (aimed === undefined || givenAwayRows[aimed] !== true) return

    say(`${rows[aimed].answer} is right — ${rows.length - right} to go.`)
  }, [spent.length])

  // The cast is the tuple coming back from map, which types as string[] because map cannot know the
  // length it was handed. Nothing else changes shape here: one row's draft is replaced and the
  // other three are the same strings.
  //
  // It calls onProgress and says at most one sentence, and it NEVER calls onReset. Writing '' when
  // the last box is emptied is not a signal that the player started over -- charging them their
  // spent rungs for a backspace is the trap CLAUDE.md documents, and `onReset` has exactly one
  // caller, which is `playAgain` below and is reached only by a press.
  //
  // THAT DISTINCTION IS NOW LOAD-BEARING RATHER THAN TIDY. The shell drops the ladder on `onReset`
  // and nowhere else, so the signal this handler withholds is the only thing standing between a
  // backspace and a lost purchase. Adding an `onReset()` here would empty the hint bar every time a
  // player cleared their last draft.
  const change = (index: number, next: string): void => {
    // BUILT FROM `shown`, NEVER FROM `guesses`. A row the ladder settled holds its answer on screen
    // and in the store, and rebuilding the four drafts from the player's own typing would write an
    // empty string over it on the next keystroke in any other row -- an answer they paid a rung for,
    // gone, on a press that had nothing to do with that row.
    const updated = shown.map((guess, at) => (at === index ? next : guess)) as Guesses

    setGuesses(updated)
    onProgress(encode(updated))

    // At most one row can change per event, because one box receives the keystroke, so at most one
    // sentence is produced and there is nothing to announce over. A locked row is readOnly and
    // fires no change, so reaching this line means the row was not right a moment ago.
    const after = rightIn(updated)
    if (after[index]) {
      const remaining = after.length - after.filter(Boolean).length
      // Digits rather than words, matching every other tally in the product, and an em dash rather
      // than a full stop so the sentence reads as one report rather than two.
      say(remaining === 0 ? SOLVED : `${rows[index].answer} is right — ${remaining} to go.`)
    }
  }

  // The ribbon's string, carrying the repeat mark on every other message. Empty stays exactly empty
  // -- FloorBar renders nothing at all for '', which is what keeps the live region unoccupied at
  // mount, and a mark in there would make it non-empty and cost the first announcement.
  const announced = message.text === '' ? '' : `${message.text}${REPEAT_MARK.repeat(message.nonce % 2)}`

  // THERE IS NO VERDICT CONTROL ON THIS BENCH, and its absence is the design rather than an
  // omission. A `Check` button stood here and adjudicated NOTHING -- the rows already lock
  // themselves on the keystroke that makes them right, and `change` says the sentence -- so every
  // press it could receive was a press on a board that had already answered. What it added was a
  // second thing to do: a player who had typed a right answer, watched the chip appear and the tally
  // move, was still shown a button asking to be pressed, and pressing it said `Not yet.` about the
  // OTHER rows. The two sentences it owned are gone with it (`Type an answer first.` and `Not yet.
  // Each answer uses every letter in its row, once each.`). The rule the second of them pointed at
  // is the standing INSTRUCTION in the floor -- the letters in each row spell one word -- which is
  // on screen the whole time rather than only after a press, and the first was only ever true of a
  // player who had pressed a button without typing.

  // The whole reset as far as the BOARD is concerned, because everything on it is derived: `rights`,
  // `right` and `solved` all come out of `guesses`, so four empty strings drop the four chips, put
  // the tally back to `0 of 4 right` and unlock every box with nothing to tear down. The four boxes
  // are readOnly while their rows are right, so this cannot be routed through `change`: a locked row
  // fires no change event, and a reset that waited for one would empty nothing.
  //
  // THE THIRD LINE IS NOT TIDINESS. FloorBar draws `resting` only while `message === ''`
  // (floor-bar/index.tsx:141), so a press that leaves `Solved. You got all four.` standing in the
  // transient puts the player on an empty board that is still being told it is solved, and the line
  // that says what the game is never comes back. THE NONCE IS CARRIED RATHER THAN RESET because it
  // is a counter with no reason to rewind, and for no stronger reason than that: the parity is not
  // load-bearing across this press. Clearing the text on the same line is what makes the next
  // message differ from '' whatever the parity was, so resetting it to 0 and incrementing it both
  // leave every test in this file green -- measured, after an earlier version of this comment
  // claimed a reset would make two identical messages silent again. It would not.
  //
  // The last line is the half the board cannot do itself, and it is the WHOLE of how the ladder gets
  // thrown away. The rungs live in the progress string above, and the '' on the line before this one
  // does not clear them: the adapter's `merge` re-attaches the stored tail to every board write,
  // including this one, because it has to. What the shell does with this signal is write '' over the
  // whole record -- see `onReset` in puzzle-frame -- and `removeHints` beside it is a no-op on a key
  // nothing wrote. The signal also does the half a deletion never covers: it tells the MOUNTED hint
  // bar to shut its sheet and stop announcing yesterday's rungs.
  //
  // It still names an EVENT and lets the shell decide what it means. Naming the key, the route or
  // the component that answers for it would be the board reaching past the one thing it may say --
  // which is exactly why this line survives a change that moved the storage out from under it.
  //
  // IT CANNOT BE FOLDED INTO THE EMPTY PROGRESS STRING ABOVE, and that is now a correctness claim
  // rather than a preference. `encode` writes '' whenever every box is empty, which is also what a
  // player who backspaces their last draft produces -- so an adapter that read '' as "start over"
  // would charge them their spent rungs for a keystroke, which is the trap CLAUDE.md documents. It
  // used to be accepted here rather than solved, on the argument that keeping the ladder beside four
  // empty boxes would lie to `wasSolvedBefore` and the shelf. It would not: those flags mean "this
  // player has started this puzzle", and a player who has spent two hints on it has started it. This
  // line is what tells the two empties apart, and it is the reason the trap is closed.
  //
  // Optional-called: `onReset` is optional on the props, and a board that assumed the shell always
  // supplies it would crash on exactly the press this exists for.
  const playAgain = (): void => {
    const cleared: Guesses = ['', '', '', '']

    setGuesses(cleared)
    onProgress(encode(cleared))
    setMessage((previous) => ({ nonce: previous.nonce, text: '' }))
    // Before the re-render rather than after, and it works because the node is the same one either
    // way: the box is on screen now (readOnly, which is focusable) and is still on screen after,
    // editable. Optional-called for the same reason `onReset` is -- a board whose rows were refused
    // has no box to focus, and this press is reachable on one.
    firstBox.current?.focus()
    onReset?.()
  }

  // The only press on this bench that touches neither the drafts nor storage.
  //
  // ONE ROW, ONE STEP ALONG THE PACK'S OWN LIST, wrapping to the start after the last -- never an
  // arrangement of this app's invention. ONE ROW because the player is stuck on one word: a single
  // board-wide control used to step every row in play at once, which churned the three rows they
  // were reading in order to move the one they were not. Each row wraps on ITS OWN length, because
  // the length varies per entry: a board holding four and one is normal.
  //
  // IT NEVER CALLS onProgress, and that is the whole of "the new order is not saved". There is
  // nothing to write: the drafts are untouched, so the string the shell already holds is still
  // exactly right, and a call here would hand it an identical value and mark the puzzle started on a
  // board nobody has typed in.
  //
  // NO `rights` GUARD HERE, because a row that is already right has no button to press -- see
  // `canReshuffleRow`. The old board-wide press had to skip won rows itself; a per-row press is only
  // ever drawn on a row it may move, so the gate lives in one place rather than two that could
  // disagree.
  //
  // A PINNED LETTER STAYS PUT ACROSS A SHUFFLE, and this function needs no line for it. The cursor
  // moves, `displayOf` recomputes from the new scramble, and `pinnedDisplay` puts the revealed
  // letters back at their true indices while the remainder fills the gaps in the new arrangement's
  // order. So the press cycles exactly what the player has left to work out and leaves what they
  // bought alone -- which is the property that would have been lost had the pinning been folded into
  // `cursors` instead of computed at draw time.
  const reshuffle = (index: number): void => {
    setCursors((current) =>
      current.map((cursor, at) => (at === index ? (cursor + 1) % arrangements[index].length : cursor)),
    )
    say(shuffledRow(index))
  }

  // WHETHER THIS ROW HAS ANYWHERE TO GO, which is the whole of when its button is drawn. The
  // contract is explicit that a reshuffle hides itself at length 1 -- there is nothing to cycle to,
  // and a button that visibly does nothing reads as a bug in the app.
  //
  // AND ONLY WHILE THE ROW IS IN PLAY. The player finished a right row, its box is readOnly and the
  // chip beside it says so; moving the plate under a won row churns the one part of the board they
  // are done with, and for a moment it reads as though the row came undone. A solved board is four
  // right rows, so it draws no shuffle at all without `!solved` being written out beside this.
  const canReshuffleRow = (index: number): boolean => !rights[index] && arrangements[index].length > 1

  // Handed to FloorBar SEPARATELY from `announced`, and that separation is the whole reason the prop
  // exists: the resting line is rendered as a sibling of the live region, so a restored solved board
  // shows its own sentence without a word of it entering a region nobody was watching at mount. It
  // is displaced by any message, because FloorBar draws it only while `message === ''`.
  const resting = solved ? SOLVED : INSTRUCTION

  return (
    // EXACTLY TWO SIBLINGS IN A FRAGMENT -- .lull-board and .lull-instrument -- because the frame
    // wraps them in its `.lull-play` column, where the board grows and the instrument sticks to the
    // bottom of the bench. Nothing here learns which band it landed in.
    <>
      {/* A named landmark, and the name is the TYPE, because a reader moving by landmark is
          choosing a band and not reading content. The theme is the heading inside it.

          overflow-x-clip, NEVER overflow-x-hidden. Both clip a run that would drag the bench
          sideways, but `hidden` forces overflow-y to compute to `auto`, which makes the board a
          scroll container of its own -- and a sticky sign row inside a box that never scrolls never
          sticks. `clip` makes no scroll container, so the sign row resolves against the bench. */}
      <section aria-label="Themed Anagrams" className="lull-board flex flex-col overflow-x-clip">
        {/* The tally alone, centered on the band's one line. The theme is the heading on the plate
            below. */}
        <div className={SIGN_ROW}>
          {/* Outside every live region, deliberately: it is the silent visual twin of the sentence
              the ribbon just said, so a session's worth of counting announces nothing. No special
              case at 4 of 4 -- a tally that turns into a sentence at the end is a second string to
              test, and the ribbon already says the win. */}
          <span className={TALLY}>{`${right} of 4 right`}</span>
        </div>

        <div className={PLATE}>
          {/* `data` is JSON off the network that isValidPuzzle deliberately leaves opaque, so `theme`
              can be an object -- and an object rendered as a React child throws `Objects are not
              valid as a React child` DURING RENDER. ErrorBoundary catches it, which is worse than it
              sounds: one malformed field in one puzzle replaces the whole app with "Lull got stuck".
              `themeText` is the whole guard, and '' draws no heading rather than a broken one -- or
              an empty <h2>, a heading with no name. The tally is still true, and the four rows are
              still playable. */}
          {themeText !== '' && <CategoryHeading>{themeText}</CategoryHeading>}

          {/* An <ol> so a reader is told there are four of these and which one they are in. No decimal
              markers: the box's own accessible name carries the ordinal, and two numbering systems on
              one line is what hint-bar's LIST comment warns about.

              role="list" is stated rather than left implicit, and it is not redundant in the browser
              this app has to work in: a list styled with `list-style: none` loses its list semantics in
              Safari with VoiceOver, which is exactly the styling a marker-less list gets. jsdom keeps
              the role either way, so the assertion below cannot tell you this -- the reason is here. */}
          <ol className={ROWS} role="list">
            {/* The entry goes unread here because the letters come from `runOf(index)`, which resolves
                the row's cursor against its own list of arrangements. Still mapped over `rows` rather
                than over `arrangements`: `rows` is the guarded four-tuple, and a board that took its
                row count from anywhere else would draw whatever length that thing happened to hold. */}
            {rows.map((_entry, index) => (
              // Keyed by index because the array is a fixed four-tuple in wire order that this board
              // never sorts, filters or reorders -- the one case where an index key is stable.
              <li className={ROW} key={index}>
                {/* ONE role="img" PER LETTER **ONLY WHERE A RUNG HAS PINNED SOMETHING**, and one image
                    over the whole run everywhere else -- on a row that is not yet right. A right row
                    draws no image at all; see its branch below. A scramble is word-shaped noise with a second
                    encoding to translate -- that is why the letters are images at all, here and not on
                    the cryptic bench one file over, whose clue is a grammatical sentence with a surface
                    reading that is the whole joke.

                    The SPLIT is what the pinning bought. A pinned tile is a fact about ONE letter, and
                    the children of a role="img" are not exposed at all, so a single image could only
                    say it in prose -- which leaves "which letter is true" resolvable only by counting
                    along a sentence. Split, each letter names itself, a pinned one names itself as
                    revealed, the row reads "S revealed, O, W, H" letter by letter, and
                    `getByRole('img', { name: 'S, revealed' })` is an assertion about the accessibility
                    tree rather than about a class.

                    IT IS A COST WHERE THERE IS NOTHING TO PIN, which is why it is a branch rather than
                    the shape of every row. Splitting unconditionally put up to NINE image nodes per row
                    -- thirty-six on an untouched board -- where the reader used to meet four, one per
                    row, each spelling its letters in a breath. That is a browse order nine times longer
                    on the state a player is in before they have bought anything, to carry a distinction
                    that does not exist there. So a row with an empty pinned set keeps exactly the
                    markup it had before the ladder existed, and the box's own `aria-describedby` below
                    carries the letters either way.

                    Keyed by position because these are letters at fixed indices of a run this board
                    never sorts or filters -- the same case the row keys above are. */}
                <div className={`${SCRAMBLE_LINE} ${SCRAMBLE_LINE_HELD}`}>
                  {/* A RIGHT ROW IS THE WORD, and this branch is asked FIRST, before the pinned one: a
                      row the ladder filled is right too (`rights` reads `shown`), its answer is in the
                      box, and there is nothing left on the plate to be noise. Plain text, so a reader
                      browsing the row hears the word rather than "The letters are...", and lowercase in
                      the DOM with capitals drawn by CSS, so it is read as a word and not spelled out as
                      an acronym. The link's name is built from the same lowercase string.

                      The link stands where the shuffle stood -- a right row never draws the shuffle --
                      so tab order on a right row is this link, then the row's box. The wrapper is
                      layout only: `me-auto` takes the line's free space AFTER the link, so it sits
                      against the word rather than at the right end, and starts any line it wraps to. */}
                  {rights[index] ? (
                    <>
                      <p
                        className={
                          rightAtMount.current[index] ? `${SCRAMBLE} uppercase` : `${SCRAMBLE} uppercase ${SETTLE_IN}`
                        }
                      >
                        {rows[index].answer.toLowerCase()}
                      </p>
                      <span className="me-auto flex shrink-0">
                        <LookUp answer={rows[index].answer.toLowerCase()} context={themeText} />
                      </span>
                    </>
                  ) : pinnedIn(index).size === 0 ? (
                    // The crossed-off tiles are drawn inside the hidden run, so they cost the
                    // accessibility tree nothing; the name says the same thing in a sentence.
                    <p
                      aria-label={`${spellOut(displayOf(index))}${usedClause(displayOf(index), usedIn(index))}`}
                      className={SCRAMBLE}
                      role="img"
                    >
                      <span aria-hidden="true">
                        {[...displayOf(index)].map((letter, at) =>
                          usedIn(index).has(at) ? (
                            <span className={USED} key={at}>
                              {letter}
                            </span>
                          ) : (
                            letter
                          ),
                        )}
                      </span>
                    </p>
                  ) : (
                    <p className={SCRAMBLE}>
                      {[...displayOf(index)].map((letter, at) => (
                        <span
                          aria-label={`${letter}${pinnedIn(index).has(at) ? ', revealed' : ''}${usedIn(index).has(at) ? ', used' : ''}`}
                          className={tileClass(pinnedIn(index).has(at), usedIn(index).has(at))}
                          key={at}
                          role="img"
                        >
                          {letter}
                        </span>
                      ))}
                    </p>
                  )}
                  {/* THE SHUFFLE, one per row, at the right end of the letters it moves. It used to be
                      one button in the floor that stepped every row in play; on the row it sits beside
                      the scramble it rearranges, says which row by its name, and costs the floor no
                      control row while the board is unsolved.

                      DRAWN ONLY WHERE THERE IS SOMEWHERE TO GO -- see `canReshuffleRow`. A right row
                      and a row whose pack shipped one arrangement both answer no, and the second is the
                      shape the deployed API still answers with for some entries.

                      AN ICON WITH A NAME, never a bare glyph. WCAG 2.5.3 wants the name to be the words
                      a speaking player would use, and `Shuffle row 2` is what they would say; the path
                      is aria-hidden decoration, exactly like the Right chip's tick. It stays icon-only
                      because this press changes how the letters are ARRANGED and nothing else -- a
                      worded button on every row would make a view control look like the way you answer.

                      variant="quiet" BECAUSE IT SITS ON THE PLATE, not on the floor. quiet draws in
                      --lull-muted, which contrast.test.ts holds at 4.5:1 on the plate (6.525:1 light,
                      6.385:1 dark) -- the floor is where quiet is unreadable, and the old floor button
                      was `default` for exactly that reason. No border, so four rows do not grow four
                      boxed controls that read as a second column of answer fields.

                      Tab order per row is this button, then the row's box: the scramble is not
                      focusable, and DOM order is the order a player meets them.

                      keepsFocusOnPress: the player presses this while typing, and a press that
                      collapsed the software keyboard would take the rows they are reading with it. */}
                  {canReshuffleRow(index) && (
                    <Button
                      aria-label={`Shuffle row ${index + 1}`}
                      className={SHUFFLE_BUTTON}
                      keepsFocusOnPress
                      onClick={() => reshuffle(index)}
                      size="sm"
                      variant="quiet"
                    >
                      <svg
                        aria-hidden="true"
                        className="shrink-0"
                        fill="none"
                        height="18"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                        width="18"
                      >
                        {SHUFFLE_GLYPH.map((d) => (
                          <path d={d} key={d} />
                        ))}
                      </svg>
                    </Button>
                  )}
                </div>
                <div className="flex items-center gap-[var(--lull-s3)]">
                  {/* The label is a SIBLING, never a wrapper: sr-only hides its subtree, so a wrapping
                      label would take the box with it. htmlFor is the whole of the association. */}
                  <label className="sr-only" htmlFor={boxId(index)}>{`Answer ${index + 1} of 4`}</label>
                  {/* THE DESCRIPTION HAS TO BE TEXT, IN ITS OWN ELEMENT. Pointing aria-describedby at
                      the role="img" paragraph above -- whose aria-label already holds this exact
                      string -- computes to "" under this repo's dom-accessibility-api: a description is
                      resolved from the target's text CONTENT, and the visible run in that paragraph is
                      aria-hidden. The id would still resolve and every role query would still pass. The
                      same sentence appears twice, in two elements, because naming and describing are
                      separate computations with separate rules and one element cannot serve both.

                      AND IT IS aria-hidden, which is not the contradiction it looks like. A description
                      target is traversed by the accessible-description computation whether or not it is
                      hidden -- verified against this repo's dom-accessibility-api, which returns the
                      sentence either way. What aria-hidden removes is the SECOND reading: sr-only text
                      is still in the browse order, so without it a reader moving down the board hears
                      this sentence from the role="img" paragraph, again from this span, and a third time
                      when the box takes focus. Twelve utterances of four sentences. Hidden, the span
                      does the one job it exists for and nothing else. */}
                  <span aria-hidden="true" className="sr-only" id={lettersId(index)}>
                    {describeRow(displayOf(index), pinnedIn(index))}
                  </span>
                  <input
                    aria-describedby={lettersId(index)}
                    // Answers are conventionally written in caps and normalizeAnswer folds case anyway,
                    // so forced capitals on iOS only makes editing a mid-word typo worse. The rest is
                    // the credential-shape opt-out: four adjacent text inputs at the bottom of a
                    // viewport is the strongest form of that shape in the product, and these are the
                    // attributes 1Password, LastPass and Chrome's own heuristics honor.
                    autoCapitalize="none"
                    autoComplete="off"
                    autoCorrect="off"
                    className={BOX}
                    data-1p-ignore
                    data-form-type="other"
                    data-lpignore="true"
                    // NO enterKeyHint AND NO onKeyDown, and the two came out together because they
                    // were one thing. The hint named the OS keyboard's action key "Go" and the handler
                    // made that key run Check; with Check gone there is nothing for the key to run, and
                    // a key labeled "Go" that goes nowhere is worse than the plain Return the browser
                    // gives an input that is in no form. There is nothing for it to do: the row locks
                    // itself on the keystroke that makes it right, so submitting is not a step in this
                    // game.
                    id={boxId(index)}
                    // The cap decode already enforces, said at the writer as well: a paste longer than
                    // this would otherwise be stored and then refused on the next load, and the
                    // player's four drafts would come back empty with nothing to explain it.
                    maxLength={MAX_GUESS}
                    // NO `name`. A named input is half of what a form autofill heuristic looks for, and
                    // nothing here submits anything.
                    onChange={(event) => change(index, event.target.value)}
                    // readOnly, NOT disabled. A solved row takes no more keystrokes, but a disabled
                    // input is dropped from the tab order and skipped by a screen reader's forms mode,
                    // so the word the player just won with would become unreachable and unreadable.
                    readOnly={rights[index]}
                    // On the first row and undefined on the other three, never a ref that every row
                    // writes: React calls a cleanup with null for each row on every render, so a
                    // shared ref would end up holding whichever row rendered last. See `firstBox`.
                    ref={index === 0 ? firstBox : undefined}
                    spellCheck={false}
                    type="text"
                    // `shown`, so a row the ladder settled draws the answer it was handed. `guesses`
                    // is the player's own typing and does not carry it -- see `shown` above.
                    value={shown[index]}
                  />
                  {rights[index] && (
                    <p className={CHIP}>
                      <span aria-hidden="true">✓</span>
                      {/* The word in its own element, so it can be found and asserted on its own rather
                          than through the glyph beside it. The glyph is decoration; this is the fact. */}
                      <span>Right</span>
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* The band class rides a wrapper rather than FloorBar itself because FloorBar takes no
          className -- children, message, resting and variant are the whole of its props, and this
          component may not edit it.

          `compact`, because this bench's instrument is at most one row under the ribbon, and while
          the board is unsolved it is the ribbon alone: the only live region on this bench, and the
          standing line resting in it. */}
      <div className="lull-instrument">
        <FloorBar message={announced} resting={resting} variant="compact">
          {/* THE CONTROL ROW EXISTS ONLY ONCE THE BOARD IS SOLVED, and it holds `Play again`. The
              shuffle that used to stand here moved onto the rows, one per row, so an unsolved board
              has no floor control at all -- and a row of padding around nothing would be 56px taken
              from the rows on a bench that has the OS keyboard up. The whole row is conditional,
              not just the button, for exactly that reason.

              The gutters are the band's, matching the rows above, so the control's right edge lines
              up with the boxes' right edge. `justify-end` because the row is packed to that edge:
              the boxes this control is about are on the board, which is the whole trade this bench
              makes.

              variant="default", never floorPrimary. The accent is a scarce mark -- the spine pip,
              the selected cipher square, one primary action -- and a win that has already been
              announced, chipped four times and tallied does not need its follow-up shouted.

              NOTHING STANDS HERE BEFORE THE WIN, so nothing here can be holding focus when it
              arrives. It used to be the second arm of a ternary whose first arm was `Check`, and
              that shape was doing real work: React kept the node and focus stayed on the control
              the player had just pressed. The focused element at the moment of an in-session win is
              one of the four BOXES, which are not conditional and are not moved -- and when the
              last row goes right its shuffle button gives way to the lookup link, but
              `SCRAMBLE_LINE_HELD` keeps the line its height, so the box under it does not move
              either.

              Play again takes no keepsFocusOnPress. The composer contract exists to hold a software
              keyboard open over a field being typed in; a solved board's four boxes are readOnly
              and there is nothing left to type. */}
          {solved && (
            <div className="flex shrink-0 items-center justify-end gap-[var(--lull-s3)] pt-[var(--lull-s3)] pr-[var(--lull-gutter-right)] pl-[var(--lull-gutter-left)]">
              <Button className={CONTROL_SLOT} onClick={playAgain}>
                Play again
              </Button>
            </div>
          )}
        </FloorBar>
      </div>
    </>
  )
}
