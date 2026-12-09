import React from 'react'

// The heading that opens a board: the category in full, in the sign cut, in ink. It used to live in
// the sign row as small muted capitals, and that cost it twice -- at 320px the row leaves the text
// 160px beside the hint control's reserve, so a long category ended in an ellipsis, and a short one
// ("QUOTE") read as chrome and was skipped. On the board it wraps to as many lines as it needs and
// scrolls away with the board.
//
// IT SCROLLS AWAY AND NOTHING REPLACES IT. The band once repeated the category, truncated, once this
// heading slid under it. It was dropped because the band is not always there to repeat it: below
// 490px of viewport height the sign row is static and scrolls away too (index.css), so the copy
// switched on in a band that was itself leaving the screen. And where it worked, text appearing in
// the band partway through a scroll was a jump the player had not asked for. Most boards fit a
// phone, so the heading is rarely out of sight anyway.
//
// An <h2>, and that is a choice rather than an accident. The board sits under the page's <h1>, and
// the category is the one line that says what this phrase IS, so a screen reader moving by heading
// lands on it. Missing Vowels drew it as an <h2> already; the other three now match it.
//
// 16px, which is a LABEL above the puzzle and not a second title: 21px sat a pixel under the crown's
// 22px puzzle name in the same cut and read as one, and on Missing Vowels it competed with the phrase
// itself. Ink rather than muted, because a muted label is what players skipped in the band. Sentence
// case as the pack ships it: no `uppercase`, no tracking. `text-balance` keeps a two-line category
// from leaving one word stranded on the second line. `break-words` is for a single word longer than
// the column, which would otherwise drag the board sideways into its own clip.
const HEADING = 'lull-sign text-[16px] leading-[1.2] text-balance break-words text-[var(--lull-ink)]'

export interface CategoryHeadingProps {
  children: string
  className?: string
}

export const CategoryHeading = ({ children, className }: CategoryHeadingProps): React.ReactNode => (
  <h2 className={className === undefined ? HEADING : `${HEADING} ${className}`}>{children}</h2>
)
