import { render, screen } from '@testing-library/react'
import React from 'react'

import { CategoryHeading } from './index'

describe('CategoryHeading', () => {
  it('names the board with the category as a heading, in the case the pack shipped', () => {
    render(<CategoryHeading>Name of a film</CategoryHeading>)

    expect(screen.getByRole('heading', { level: 2, name: 'Name of a film' })).toBeInTheDocument()
  })
})
