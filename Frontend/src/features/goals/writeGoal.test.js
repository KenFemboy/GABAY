import { describe, expect, it } from 'vitest'

import { composeGoal, goalPieces, missingParts } from './writeGoal'

const parts = { condition: 'given 10 picture cards', behavior: 'name the object in each card', criterion: '8 of 10 correctly', timeframe: 'in 3 sessions in a row' }

describe('writing a goal in four parts', () => {
  it('joins the parts into one sentence', () => {
    expect(composeGoal(parts)).toBe('Given 10 picture cards, the learner will name the object in each card, 8 of 10 correctly, in 3 sessions in a row.')
  })

  it('tidies spaces and punctuation, and never says "the learner will" twice', () => {
    expect(composeGoal({ condition: ' Given 10 picture  cards, ', behavior: 'The learner will name them.', criterion: 'with 80% accuracy,', timeframe: 'for 2 weeks.' }))
      .toBe('Given 10 picture cards, the learner will name them, with 80% accuracy, for 2 weeks.')
  })

  it('marks what is still missing', () => {
    const open = { ...parts, behavior: 'the learner will ', timeframe: ' ' }
    expect(missingParts(open)).toEqual(['behavior', 'timeframe'])
    expect(goalPieces(open, { behavior: 'what they do', timeframe: 'time frame' }).filter((p) => p.missing).map((p) => p.text)).toEqual(['[what they do]', '[time frame]'])
  })
})
