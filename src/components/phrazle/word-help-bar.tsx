import React from 'react'

import type { WordHelp } from './word-help'

// WHAT THE RIBBON'S BAND HOLDS WHILE THERE IS HELP TO OFFER: one button, or the words it opened.
//
// NO aria-expanded AND NO aria-controls, on purpose. The strip REPLACES the button rather than opening
// beside it, so there is never a moment when a button on screen has something expanded. And this
// board's `sheetIsOpen` finds the hint sheet by taking the first element in the document that carries
// both attributes; a second one on this bench is one reordering away from being mistaken for it.

// The hint pill's shape, on the floor: a 44px target that is not drawn around a 32px face that is.
// `lull-hint-target` turns the target's own outline off and the pill draws the ring instead.
const TARGET = 'lull-hint-target group flex h-11 cursor-pointer items-center'
const PILL =
  'flex h-8 items-center justify-center rounded-[var(--lull-pill)] border border-[var(--lull-rule)] ' +
  'bg-[var(--lull-raised)] px-[var(--lull-s3)] text-[13.5px] font-semibold text-[var(--lull-ink)] ' +
  'shadow-[inset_0_1px_1px_rgba(255,255,255,0.55)] dark:shadow-[inset_0_1px_1px_rgba(255,255,255,0.09)] ' +
  'transition-transform duration-[380ms] ease-[cubic-bezier(0.22,0.68,0.12,1)] group-active:scale-[0.98] ' +
  'group-focus-visible:outline-2 group-focus-visible:outline-offset-[3px] group-focus-visible:outline-[var(--lull-floor-accent)]'

// `lull-words` and `lull-words-close` are index.css's: the scroller, its mouse-only scrollbar, and the
// two inset focus rings, none of which a utility can win against the unlayered global ring.
const WORD =
  'flex min-h-11 shrink-0 cursor-pointer items-center rounded-[var(--lull-r-md)] border border-[var(--lull-floor-rule)] ' +
  'bg-[var(--lull-floor)] px-[14px] text-[14.5px] font-semibold text-[var(--lull-floor-ink)] ' +
  'active:bg-[var(--lull-floor-ink)] active:text-[var(--lull-floor)]'
// A CELL OF ITS OWN, ruled off like a key. Without the line it read as one more word sliding past.
const CLOSE =
  'lull-words-close shrink-0 cursor-pointer border-l border-[var(--lull-floor-rule)] px-[14px] text-[13.5px] ' +
  'font-semibold text-[var(--lull-floor-accent)] active:bg-[var(--lull-floor-ink)] active:text-[var(--lull-floor)]'

// A browser leaves a focused word where it is when any part of it shows, so a keyboard player could
// stand on a word that Close half covers. KEYBOARD FOCUS ONLY: a press focuses too, and a strip that
// moved between the press and the release would lose the click.
const showWhole = ({ target }: React.FocusEvent<HTMLDivElement>): void => {
  if (target.matches(':focus-visible')) target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

export interface WordHelpBarProps {
  help: WordHelp
  isOpen: boolean
  onChoose: (word: string) => void
  onClose: () => void
  onOpen: () => void
  prefix: string
  ref: React.Ref<HTMLDivElement>
}

export const WordHelpBar = ({
  help,
  isOpen,
  onChoose,
  onClose,
  onOpen,
  prefix,
  ref,
}: WordHelpBarProps): React.ReactNode => {
  if (help.kind === 'give') {
    return (
      <div className="flex h-full items-center justify-center" ref={ref}>
        <button className={TARGET} key="give" onClick={() => onChoose(help.word)} type="button">
          <span className={PILL}>Give me a word</span>
        </button>
      </div>
    )
  }

  if (!isOpen) {
    const count = help.words.length === 1 ? '1 word' : `${help.words.length} words`

    return (
      <div className="flex h-full items-center justify-center" ref={ref}>
        <button
          aria-label={`Show ${count} starting with ${prefix}`}
          className={TARGET}
          key="list"
          onClick={onOpen}
          type="button"
        >
          <span className={PILL}>{count}</span>
        </button>
      </div>
    )
  }

  return (
    <div
      aria-label={`Words starting with ${prefix}`}
      className="flex h-full border-b border-[var(--lull-floor-rule)]"
      ref={ref}
      role="group"
    >
      <div className="lull-words" onFocus={showWhole}>
        {/* Keyed by the word, so a word that survives the next letter keeps its element and its focus. */}
        {help.words.map((word) => (
          <button className={WORD} key={word} onClick={() => onChoose(word)} type="button">
            {word}
          </button>
        ))}
      </div>
      <button aria-label="Close words" className={CLOSE} onClick={onClose} type="button">
        Close
      </button>
    </div>
  )
}
