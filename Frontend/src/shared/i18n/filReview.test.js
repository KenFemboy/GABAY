import { describe, expect, it } from 'vitest'

import { COLUMNS, entryLines, mergeRows, parseCsv, reviewRows, toCsv } from '../../../../docs/i18n/fil-review-lib.mjs'
import en from './en'
import enSource from './en.js?raw'
import fil from './fil'
import filSource from './fil.js?raw'

/** Runs a fil.js text and returns its strings, so a test sees what the website would load. */
const load = (text) => new Function(`${text.replace(/export default fil\s*$/, '')}\nreturn fil`)()

const FIL = [
  'const fil = {',
  "  'a.save': 'Save', // TODO review",
  "  'a.count.one': '1 goal', // TODO translate",
  "  'a.count.other': '{count} goals', // TODO review",
  "  'a.done': 'Tapos na',",
  '}',
  '',
  'export default fil',
].join('\r\n')
const EN = { 'a.save': 'Save', 'a.count.one': '1 goal', 'a.count.other': '{count} goals', 'a.done': 'Done', 'a.new': 'New' }

describe('Filipino review files', () => {
  it('finds every string of the real en.js and fil.js on its own line', () => {
    const enLines = entryLines(enSource)
    const filLines = entryLines(filSource)
    expect(enLines.size).toBe(Object.keys(en).length)
    expect(filLines.size).toBe(Object.keys(fil).length)
    const rows = reviewRows(en, fil, filSource)
    expect(rows.length).toBe(Object.keys(en).filter((key) => !filLines.has(key) || filLines.get(key).todo).length)
    expect(rows.find(([key]) => key === 'nav.home')).toEqual(['nav.home', 'Home', fil['nav.home'], 'Menu', ''])
  })

  it('lists the strings still marked TODO, and the ones fil.js lacks', () => {
    expect(reviewRows(EN, load(FIL), FIL).map(([key]) => key)).toEqual(['a.save', 'a.count.one', 'a.count.other', 'a.new'])
  })

  it('reads back what it writes, also from a spreadsheet that uses semicolons', () => {
    const rows = [COLUMNS, ['k.1', 'Say "hi", then go', '', 'Home', 'Line one\nline two'], ['k.2', 'Choose; then save', '', 'Home', '']]
    const parsed = parseCsv(toCsv(rows))
    expect(parsed).toEqual([
      { key: 'k.1', english: 'Say "hi", then go', 'filipino now': '', screen: 'Home', 'new filipino': 'Line one\nline two', line: 2 },
      { key: 'k.2', english: 'Choose; then save', 'filipino now': '', screen: 'Home', 'new filipino': '', line: 4 },
    ])
    expect(parseCsv('\uFEFFkey;English;New Filipino\r\na.save;Save;I-save\r\n')).toEqual([{ key: 'a.save', english: 'Save', 'new filipino': 'I-save', line: 2 }])
  })

  it('merges filled rows, drops their TODO mark, and leaves out rows that would break a screen', () => {
    const rows = [
      { key: 'a.save', english: 'Save', 'new filipino': ' I-save ', line: 2 },
      { key: 'a.count.other', english: '{count} goals', 'new filipino': '{count} na layunin', line: 3 },
      { key: 'a.count.one', english: '1 goal', 'new filipino': '', line: 4 }, // not done yet
      { key: 'a.done', english: 'Finished', 'new filipino': "Tapos na 'to", line: 5 }, // English changed since the export
      { key: 'a.new', english: 'New', 'new filipino': 'Bago', line: 6 }, // missing from fil.js
      { key: 'a.gone', english: 'Old', 'new filipino': 'Luma', line: 7 },
    ]
    const broken = { key: 'a.count.other', english: '{count} goals', 'new filipino': 'mga layunin', line: 8 }
    const { text, done, problems, warnings } = mergeRows(FIL, EN, [...rows, broken])
    expect(done).toEqual(['a.save', 'a.count.other', 'a.done', 'a.new'])
    expect(problems.map((p) => [p.line, p.key])).toEqual([[7, 'a.gone'], [8, 'a.count.other']])
    expect(problems[1].message).toContain('{count}')
    expect(warnings.map((w) => w.key)).toEqual(['a.done'])
    expect(text).toContain("  'a.save': 'I-save',\r\n")
    expect(text).toContain("  'a.count.one': '1 goal', // TODO translate\r\n")
    expect(load(text)).toEqual({ 'a.save': 'I-save', 'a.count.one': '1 goal', 'a.count.other': '{count} na layunin', 'a.done': "Tapos na 'to", 'a.new': 'Bago' })
  })
})
