// Writes docs/i18n/fil-review.csv: every Filipino string still waiting for a translator
// (marked TODO in fil.js, or missing there). Run it again before each review round.
// Usage, from the repository folder:  node docs/i18n/export-fil-review.mjs [output.csv]
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { COLUMNS, reviewRows, toCsv } from './fil-review-lib.mjs'

const enUrl = new URL('../../Frontend/src/shared/i18n/en.js', import.meta.url)
const filUrl = new URL('../../Frontend/src/shared/i18n/fil.js', import.meta.url)
const out = process.argv[2] ?? fileURLToPath(new URL('./fil-review.csv', import.meta.url))

const { default: en } = await import(enUrl)
const { default: fil } = await import(filUrl)
const rows = reviewRows(en, fil, readFileSync(filUrl, 'utf8'))
writeFileSync(out, toCsv([COLUMNS, ...rows]))
console.log(`${rows.length} strings to review written to ${out}`)
