// Writes the filled "New Filipino" cells of fil-review.csv into Frontend/src/shared/i18n/fil.js
// and removes their TODO mark. Empty cells are skipped, so a review can be done in parts.
// Usage, from the repository folder:
//   node docs/i18n/merge-fil-review.mjs [filled.csv] --dry-run   (only says what it would do)
//   node docs/i18n/merge-fil-review.mjs [filled.csv]
// Exit code 1 when rows were left out (they are listed), 2 when nothing could be written.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { mergeRows, parseCsv } from './fil-review-lib.mjs'

const enUrl = new URL('../../Frontend/src/shared/i18n/en.js', import.meta.url)
const filUrl = new URL('../../Frontend/src/shared/i18n/fil.js', import.meta.url)
const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const csvPath = args.find((a) => !a.startsWith('--')) ?? fileURLToPath(new URL('./fil-review.csv', import.meta.url))

const csv = readFileSync(csvPath, 'utf8')
if (csv.includes('\uFFFD')) {
  console.error('The file is not saved as UTF-8, so letters like ñ are lost. Save it as "CSV UTF-8" and run this again.')
  process.exit(2)
}
const { default: en } = await import(enUrl)
const before = readFileSync(filUrl, 'utf8')
const { text, done, problems, warnings } = mergeRows(before, en, parseCsv(csv))

for (const p of problems) console.log(`Row ${p.line} (${p.key}): left out. ${p.message}`)
for (const w of warnings) console.log(`Row ${w.line} (${w.key}): merged, but check it. ${w.message}`)

if (dryRun) {
  console.log(`Dry run: ${done.length} translations would be written, ${problems.length} rows left out. fil.js is unchanged.`)
} else if (done.length > 0) {
  writeFileSync(filUrl, text)
  try {
    await import(`${filUrl.href}?check=${Date.now()}`) // the new fil.js must still load
  } catch (err) {
    writeFileSync(filUrl, before)
    console.error(`fil.js would not load after the merge (${err.message}). Nothing was changed.`)
    process.exit(2)
  }
  console.log(`${done.length} translations written to fil.js, ${problems.length} rows left out.`)
} else {
  console.log('No filled "New Filipino" cells were found. fil.js is unchanged.')
}
process.exitCode = problems.length > 0 ? 1 : 0
