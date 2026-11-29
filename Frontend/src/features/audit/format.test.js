import { describe, expect, it } from 'vitest'

import { describeDetails, recordLink } from './format'

describe('describeDetails', () => {
  it('formats transitions, lists, booleans and numbers', () => {
    const lines = describeDetails({
      status: { from: 'draft', to: 'finalized' },
      fields: ['first_name', 'section'],
      cleared: false,
      score: 0.81234,
      evidence_count: 7,
      empty: [],
    })
    expect(lines).toEqual([
      { key: 'status', label: 'status', value: 'draft → finalized' },
      { key: 'fields', label: 'fields', value: 'first name, section' },
      { key: 'cleared', label: 'cleared', value: 'no' },
      { key: 'score', label: 'score', value: '0.812' },
      { key: 'evidence_count', label: 'evidence count', value: '7' },
      { key: 'empty', label: 'empty', value: 'none' },
    ])
  })

  it('handles missing details', () => {
    expect(describeDetails(null)).toEqual([])
  })
})

describe('recordLink', () => {
  it('links each record type to its page', () => {
    expect(recordLink({ entity_type: 'learner', entity_id: 5 })).toBe('/learners/5')
    expect(recordLink({ entity_type: 'iep', entity_id: 9, learner_id: 5 })).toBe('/learners/5/ieps/9')
    expect(recordLink({ entity_type: 'evaluation', entity_id: 3, learner_id: 5 })).toBe('/learners/5/evaluations/3')
    expect(recordLink({ entity_type: 'assessment', entity_id: 2, learner_id: 5 })).toBe('/learners/5/assessments/2/review')
    expect(recordLink({ entity_type: 'progress_record', entity_id: 1, learner_id: 5 })).toBe('/learners/5')
    expect(recordLink({ entity_type: 'iep', entity_id: 9, learner_id: null })).toBeNull()
    expect(recordLink({ entity_type: 'user', entity_id: 1 })).toBe('/admin/users')
  })
})
