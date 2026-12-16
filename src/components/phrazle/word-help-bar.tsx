import React, { useEffect, useRef } from 'react'

import type { WordHelp } from './word-help'

// WHAT THE RIBBON'S BAND HOLDS WHILE THERE IS HELP TO OFFER: the words that fit, there as soon as few
// enough are left, the way a phone's keyboard suggests them. While too many are left, one button that
// gives a word. Nothing here opens or closes, so no control needs aria-expanded.

// The hint pill's shape, on the floor: a 44px target that is not drawn around a 32px face that is.
// `lull-hint-target` turns the target's own outline off and the pill draws the ring instead.
const TARGET = 'lull-hint-target group flex h-11 cursor-pointer items-center'
const PILL =
  'flex h-8 items-center justify-center rounded-[var(--lull-pill)] border border-[var(--lull-rule)] ' +
  'bg-[var(--lull-raised)] px-[var(--lull-s3)] text-[13.5px] font-semibold text-[var(--lull-ink)] ' +
  'shadow-[inset_0_1px_1px_rgba(255,255,255,0.55)] dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.09)] ' +
  'transition-transform duration-[380ms] ease-[cubic-bezier(0.22,0.68,0.12,1)] group-active:scale-[0.98] ' +
  'group-focus-visible:outline-2 group-focus-visible:outline-offset-[3px] group-focus-visible:outline-[var(--lull-floor-accent)]'

// `lull-words` is index.css's: the scroller, its mouse-only scrollbar, and the inset focus ring, which
// a utility cannot win against the unlayered global ring.
const WORD =
  'flex min-h-11 shrink-0 cursor-pointer items-center rounded-[var(--lull-r-md)] border border-[var(--lull-floor-rule)] ' +
  'bg-[var(--lull-floor)] px-[14px] text-[14.5px] font-semibold text-[var(--lull-floor-ink)] ' +
  'active:bg-[var(--lull-floor-ink)] active:text-[var(--lull-floor)]'

// A browser leaves a focused word where it is when any part of it shows, so a keyboard player could
// stand on a word the edge of the screen cuts in half. KEYBOARD FOCUS ONLY: a press focuses too, and a strip that
// moved between the press and the release would lose the click.
const showWhole = ({ target }: React.FocusEvent<HTMLDivElement>): void => {
  if (target.matches(':focus-visible')) target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

interface WordStripProps {
  onChoose: (word: string) => void
  prefix: string
  ref: React.Ref<HTMLDivElement>
  words: readonly string[]
}

const WordStrip = ({ onChoose, prefix, ref, words }: WordStripProps): React.ReactNode => {
  const scrollerRef = useRef<HTMLDivElement>(null)

  // Each letter is a new list, read from its start. The scroller outlives the letter, so without this a
  // player who had swiped along the last list would meet the middle of the next one. A focused word
  // stays where it is.
  useEffect(() => {
    const scroller = scrollerRef.current
    if (scroller !== null && !scroller.contains(document.activeElement)) scroller.scrollLeft = 0
  }, [prefix])

  return (
    <div
      aria-label={`Words starting with ${prefix}`}
      className="flex h-full border-b border-[var(--lull-floor-rule)]"
      ref={ref}
      role="group"
    >
      <div className="lull-words" onFocus={showWhole} ref={scrollerRef}>
        {/* Keyed by the word, so a word that survives the next letter keeps its element and its focus. */}
        {words.map((word) => (
          <button className={WORD} key={word} onClick={() => onChoose(word)} type="button">
            {word}
          </button>
        ))}
      </div>
    </div>
  )
}

export interface WordHelpBarProps {
  help: WordHelp
  onChoose: (word: string) => void
  prefix: string
  ref: React.Ref<HTMLDivElement>
}

export const WordHelpBar = ({ help, onChoose, prefix, ref }: WordHelpBarProps): React.ReactNode =>
  help.kind === 'list' ? (
    <WordStrip onChoose={onChoose} prefix={prefix} ref={ref} words={help.words} />
  ) : (
    <div className="flex h-full items-center justify-center" ref={ref}>
      <button className={TARGET} onClick={() => onChoose(help.word)} type="button">
        <span className={PILL}>Give me a word</span>
      </button>
    </div>
  )
