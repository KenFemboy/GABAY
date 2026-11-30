import { describe, expect, it } from 'vitest'

import { hardPages, uncertainReasons } from './uncertain'

const pages = [
  { page_number: 1, status: 'ok', source: 'text_layer', confidence: null },
  { page_number: 2, status: 'ok', source: 'ocr', confidence: 55 },
  { page_number: 3, status: 'failed', source: 'ocr', confidence: null },
  { page_number: 4, status: 'ok', source: 'ocr', confidence: 96 },
]

describe('uncertain findings', () => {
  it('marks pages that were hard to read', () => {
    expect([...hardPages(pages, 70)].sort()).toEqual([2, 3])
  })

  it('flags findings from hard pages and sentences that are both a strength and a need', () => {
    const findings = [
      { id: 1, category: 'strength', text: 'Reads CVC words with support.', source_page: 1 },
      { id: 2, category: 'need', text: 'Reads CVC words with support', source_page: 1 },
      { id: 3, category: 'need', text: 'Holds a pencil with a fist grip.', source_page: 2 },
      { id: 4, category: 'recommendation', text: 'Daily phonics practice.', source_page: 4 },
      { id: 5, category: 'need', text: 'Added by hand', source_page: null },
    ]
    expect(uncertainReasons(findings, pages, 70)).toEqual({ 1: ['both'], 2: ['both'], 3: ['lowPage'] })
  })
})
