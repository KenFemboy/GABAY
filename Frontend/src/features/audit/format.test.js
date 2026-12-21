import { describe, expect, it } from 'vitest'

import { translate } from '../../shared/i18n/translate'
import { changesOf, describeDetails, groupByDay, recordLink, sentenceParts, unusualIds } from './format'

const t = (key, vars) => translate('en', key, vars)
const say = (row, accounts) => sentenceParts({ actor_user_id: 2, actor_name: 'Maria Reyes', details: {}, ...row }, t, accounts).map((p) => p.text).join('')

describe('describeDetails', () => {
  it('formats transitions, lists, booleans and numbers, and never shows a match score', () => {
    const lines = describeDetails({
      status: { from: 'draft', to: 'finalized' },
      fields: ['first_name', 'section'],
      cleared: false,
      score: 0.81234,
      min_score: 0.3,
      threshold: 0.6,
      evidence_count: 7,
      empty: [],
    })
    expect(lines).toEqual([
      { key: 'status', label: 'status', value: 'draft → finalized' },
      { key: 'fields', label: 'fields', value: 'first name, section' },
      { key: 'cleared', label: 'cleared', value: 'no' },
      { key: 'evidence_count', label: 'evidence count', value: '7' },
      { key: 'empty', label: 'empty', value: 'none' },
    ])
  })

  it('handles missing details', () => {
    expect(describeDetails(null)).toEqual([])
  })
})

describe('sentenceParts', () => {
  it('says who did what to whom, with the names marked', () => {
    const row = { action: 'iep.finalize', learner_name: 'Liza Torres' }
    expect(say(row)).toBe('Maria Reyes finalized the IEP of Liza Torres')
    expect(sentenceParts({ ...row, actor_name: 'Maria Reyes' }, t).filter((p) => p.strong).map((p) => p.text)).toEqual(['Maria Reyes', 'Liza Torres'])
  })

  it('names the account, the email or a stand-in when a name is missing', () => {
    expect(say({ action: 'user.update', entity_id: 7 }, new Map([[7, 'Ana Santos']]))).toBe('Maria Reyes changed the account of Ana Santos')
    expect(say({ action: 'user.update', entity_id: 8 })).toBe('Maria Reyes changed the account of a staff member')
    expect(say({ action: 'auth.login_failed', actor_name: 'anonymous', details: { email: 'x@example.test' } })).toBe('Failed sign-in for x@example.test')
    expect(say({ action: 'learner.view' })).toBe('Maria Reyes opened the profile of a learner')
    // The Administrator gets ids, not names.
    expect(say({ action: 'learner.view', learner_id: 142 })).toBe('Maria Reyes opened the profile of a learner (ID 142)')
  })

  it('says when GABAY did something by itself, and when a learner graduated', () => {
    expect(say({ action: 'extraction.run', learner_name: 'Liza Torres', details: { automatic: true } })).toBe('GABAY looked for findings in a report for Liza Torres')
    expect(say({ action: 'learner.rollover', learner_name: 'Liza Torres', details: { status: { from: 'active', to: 'graduated' } } })).toBe('Maria Reyes marked Liza Torres as graduated')
  })

  it('falls back to the stored summary for an action it has no words for', () => {
    expect(say({ action: 'future.thing', summary: 'Did something new' })).toBe('Maria Reyes: Did something new')
  })
})

describe('changesOf', () => {
  it('gives before and after only when the log stored both', () => {
    expect(changesOf({ action: 'user.update', details: { fields: ['role'], role: { from: 'teacher', to: 'school_head' } } }, t))
      .toEqual([{ key: 'role', before: 'Role: Teacher', after: 'Role: School Head / SNED Focal' }])
    expect(changesOf({ action: 'assessment.status', details: { status: { from: 'needs_review', to: 'finalized' } } }, t))
      .toEqual([{ key: 'status', before: 'Status: Needs review', after: 'Status: Finalized' }])
    expect(changesOf({ action: 'school_year.rollover', details: { from: '2025-2026', to: '2026-2027', moved: 4 } }, t))
      .toEqual([{ key: 'school_year', before: 'School year: 2025-2026', after: 'School year: 2026-2027' }])
    expect(changesOf({ action: 'iep.update', details: { fields: ['start_date'] } }, t)).toEqual([])
  })
})

describe('unusualIds', () => {
  const failed = (id, minute, email = 'a@example.test') => ({
    id, action: 'auth.login_failed', details: { email }, occurred_at: new Date(Date.UTC(2026, 10, 20, 3, minute)).toISOString(),
  })

  it('marks 5 failed sign-ins on one account within 15 minutes, and lock-outs', () => {
    expect([...unusualIds([0, 3, 6, 9, 15].map((m, i) => failed(i, m)))].sort()).toEqual([0, 1, 2, 3, 4])
    expect(unusualIds([0, 3, 6, 9, 16].map((m, i) => failed(i, m))).size).toBe(0)
    expect(unusualIds([0, 1, 2, 3, 4].map((m, i) => failed(i, m, `${i}@example.test`))).size).toBe(0)
    expect([...unusualIds([{ id: 9, action: 'auth.login_throttled', details: {} }])]).toEqual([9])
  })
})

describe('groupByDay', () => {
  it('heads each day in words, newest first', () => {
    const now = new Date(2027, 0, 12, 10)
    const at = (...args) => new Date(...args).toISOString()
    const groups = groupByDay([
      { id: 1, occurred_at: at(2027, 0, 12, 9) }, { id: 2, occurred_at: at(2027, 0, 12, 8) },
      { id: 3, occurred_at: at(2027, 0, 11, 8) }, { id: 4, occurred_at: at(2027, 0, 8, 8) }, { id: 5, occurred_at: at(2026, 11, 31, 8) },
    ], t, 'en-US', now)
    expect(groups.map((g) => g.heading)).toEqual([
      'Today · Tuesday, January 12', 'Yesterday · Monday, January 11', 'Friday, January 8', 'Thursday, December 31, 2026'])
    expect(groups[0].items.map((r) => r.id)).toEqual([1, 2])
  })
})

describe('recordLink', () => {
  it('leaves out pages the role cannot open', () => {
    expect(recordLink({ entity_type: 'learner', entity_id: 5 }, 'system_admin')).toBeNull()
    expect(recordLink({ entity_type: 'user', entity_id: 1 }, 'system_admin')).toBe('/admin/users')
    expect(recordLink({ entity_type: 'learner', entity_id: 5 }, 'sned_coordinator')).toBe('/learners/5')
    expect(recordLink({ entity_type: 'user', entity_id: 1 }, 'sned_coordinator')).toBeNull()
    expect(recordLink({ entity_type: 'school_year', entity_id: 1 }, 'sned_coordinator')).toBe('/admin/school-year')
  })

  it('links each record type to its page', () => {
    expect(recordLink({ entity_type: 'learner', entity_id: 5 })).toBe('/learners/5')
    expect(recordLink({ entity_type: 'iep', entity_id: 9, learner_id: 5 })).toBe('/learners/5/ieps/9')
    expect(recordLink({ entity_type: 'evaluation', entity_id: 3, learner_id: 5 })).toBe('/learners/5/evaluations/3')
    expect(recordLink({ entity_type: 'assessment', entity_id: 2, learner_id: 5 })).toBe('/learners/5/assessments/2/check')
    expect(recordLink({ entity_type: 'progress_record', entity_id: 1, learner_id: 5 })).toBe('/learners/5')
    expect(recordLink({ entity_type: 'iep', entity_id: 9, learner_id: null })).toBeNull()
    expect(recordLink({ entity_type: 'user', entity_id: 1 })).toBe('/admin/users')
  })
})
