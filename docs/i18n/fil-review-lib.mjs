// Shared by export-fil-review.mjs and merge-fil-review.mjs. Plain Node, no dependencies.
// Each entry of en.js and fil.js sits on one line:  'key': 'text', // TODO review

export const COLUMNS = ['key', 'English', 'Filipino now', 'Screen', 'New Filipino']

const SCREENS = {
  addReport: 'Add a report',
  api: 'Server status (sidebar)',
  audit: 'Audit log',
  autosave: 'Saving by itself',
  common: 'Everywhere (buttons)',
  confirm: 'Questions before an action',
  eval: 'Evaluation',
  focus: 'Full-screen pages',
  goals: 'Goal bank',
  header: 'Menu',
  health: 'System health',
  help: 'Help panel',
  home: 'Home',
  iep: 'IEP',
  lang: 'Language switch',
  learner: 'Learner page',
  learnerForm: 'Add or edit a learner',
  learners: 'Learner list',
  login: 'Sign-in page',
  match: 'Goal suggestions',
  nav: 'Menu',
  noAccess: 'No access message',
  notify: 'Notifications (bell)',
  pages: 'Report pages (upload)',
  password: 'Change password',
  progress: 'Progress',
  quicklog: 'Log the week',
  reports: 'Reports',
  review: 'Checking report findings',
  roll: 'Start the new school year',
  search: 'Learner search',
  session: 'Session ending',
  settings: 'Settings',
  shell: 'Page frame',
  signOut: 'Sign out',
  status: 'Status words',
  sy: 'School year',
  tab: 'Learner page tabs',
  term: 'Words used in GABAY',
  tracker: 'Learner steps',
  users: 'Users (Administrator)',
}

/** Where a string shows, in words a translator can find on screen. */
export const screenOf = (key) => SCREENS[key.split('.')[0]] ?? key.split('.')[0]

const KEY = /^\s*'([^']+)':\s/
const TODO = /\/\/ TODO (review|translate)\s*$/

/** key -> { index, todo } for each entry line of en.js or fil.js. */
export function entryLines(text) {
  const found = new Map()
  text.split(/\r?\n/).forEach((line, index) => {
    const m = KEY.exec(line)
    if (m) found.set(m[1], { index, todo: TODO.test(line) })
  })
  return found
}

/** A single-quoted JavaScript string. */
export const jsString = (value) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, '\\n')}'`

/** The {placeholders} of a string, sorted, so "{count} of {total}" and "{total}: {count}" agree. */
export const placeholders = (text) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(' ')

/**
 * Rows of a CSV as objects keyed by the header in lower case, plus `line` (where the row starts).
 * Reads what Excel, Google Sheets and LibreOffice save: a UTF-8 BOM, quoted cells with line breaks,
 * and ";" between cells where the computer's region uses a decimal comma.
 */
export function parseCsv(text) {
  const body = text.replace(/^\uFEFF/, '')
  const header = body.slice(0, body.search(/\r?\n|$/))
  const sep = header.includes(';') && !header.includes(',') ? ';' : ','
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  let line = 1
  let start = 1
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i]
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') { cell += '"'; i += 1 } else if (c === '"') quoted = false
      else { if (c === '\n') line += 1; cell += c }
    } else if (c === '"') quoted = true
    else if (c === sep) { row.push(cell); cell = '' } else if (c === '\r' || c === '\n') {
      if (c === '\r' && body[i + 1] === '\n') i += 1
      row.push(cell)
      rows.push({ cells: row, line: start })
      row = []
      cell = ''
      line += 1
      start = line
    } else cell += c
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push({ cells: row, line: start }) }
  const filled = rows.filter((r) => r.cells.some((v) => v.trim() !== ''))
  if (filled.length === 0) return []
  const names = filled[0].cells.map((h) => h.trim().toLowerCase())
  return filled.slice(1).map((r) => ({ ...Object.fromEntries(names.map((h, i) => [h, r.cells[i] ?? ''])), line: r.line }))
}

const csvCell = (value) => (/[",;\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)

/** A CSV that Excel opens with the accents intact (UTF-8 with a BOM, CRLF line ends). */
export const toCsv = (rows) => `\uFEFF${rows.map((r) => r.map((v) => csvCell(String(v ?? ''))).join(',')).join('\r\n')}\r\n`

/** The review rows: every key still marked TODO in fil.js, or missing there, in en.js order. */
export function reviewRows(en, fil, filText) {
  const lines = entryLines(filText)
  return Object.keys(en)
    .filter((key) => !lines.has(key) || lines.get(key).todo)
    .map((key) => [key, en[key], fil[key] ?? '', screenOf(key), ''])
}

/**
 * Writes the filled "New Filipino" cells into fil.js's text, without the TODO mark.
 * Returns { text, done, problems, warnings }; a problem row is left out, a warning row is merged.
 */
export function mergeRows(filText, en, rows) {
  const eol = filText.includes('\r\n') ? '\r\n' : '\n'
  const lines = filText.split(/\r?\n/)
  const found = entryLines(filText)
  const done = []
  const problems = []
  const warnings = []
  for (const row of rows) {
    const value = (row['new filipino'] ?? '').trim()
    if (!value) continue
    const key = (row.key ?? '').trim()
    if (!(key in en)) {
      problems.push({ line: row.line, key, message: 'GABAY has no string with this key.' })
      continue
    }
    if (placeholders(value) !== placeholders(en[key])) {
      problems.push({ line: row.line, key, message: `Keep the words in braces exactly as they are: ${placeholders(en[key]) || '(this string has none)'}` })
      continue
    }
    if (row.english !== undefined && row.english.trim() !== en[key].trim()) {
      warnings.push({ line: row.line, key, message: `The English text is now "${en[key]}". Check that the translation still fits.` })
    }
    const entry = `  '${key}': ${jsString(value)},`
    if (found.has(key)) lines[found.get(key).index] = entry
    else lines.splice(lines.lastIndexOf('}'), 0, entry) // a key fil.js didn't have yet
    done.push(key)
  }
  return { text: lines.join(eol), done, problems, warnings }
}
