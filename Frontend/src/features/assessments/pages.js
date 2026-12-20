import { uploadDocument, uploadPages } from '../../api/assessmentApi'
import { ACCEPTED_EXTENSIONS, MAX_UPLOAD_MB } from './constants'

/** The pages of one report: one PDF, or 1-30 photos that the backend joins. Page = { id, file, url }. */
export const MAX_PAGES = 30

const extension = (file) => (file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '')
const isPdf = (file) => extension(file) === 'pdf'

let nextId = 0
const toPage = (file) => {
  nextId += 1
  return { id: `page-${nextId}`, file, url: isPdf(file) ? null : URL.createObjectURL(file) }
}
export const releasePage = (page) => { if (page.url) URL.revokeObjectURL(page.url) }

/** { pages, error: { key, vars } | null }. Mirrors the backend checks; files that can't be used are left out. */
export function addFiles(pages, files) {
  let error = null
  const usable = [...files].filter((file) => {
    if (!ACCEPTED_EXTENSIONS.includes(extension(file))) error = { key: 'pages.error.type', vars: { name: file.name } }
    else if (file.size === 0) error = { key: 'pages.error.empty', vars: { name: file.name } }
    else if (file.size > MAX_UPLOAD_MB * 1024 * 1024) error = { key: 'pages.error.size', vars: { name: file.name, max: MAX_UPLOAD_MB } }
    else return true
    return false
  })
  if (usable.length === 0) return { pages, error }
  const total = pages.length + usable.length
  if (total > 1 && [...pages.map((p) => p.file), ...usable].some(isPdf)) return { pages, error: { key: 'pages.error.pdfAlone' } }
  if (total > MAX_PAGES) return { pages, error: { key: 'pages.error.tooMany', vars: { max: MAX_PAGES } } }
  return { pages: [...pages, ...usable.map(toPage)], error }
}

export function movePage(pages, from, to) {
  if (to < 0 || to >= pages.length || from === to) return pages
  const next = [...pages]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/** All pages go in one request, in order: how much of page `index` has been sent, 0-100. */
export function pageProgress(pages, index, percent) {
  const sizes = pages.map((p) => p.file.size)
  const sent = (percent / 100) * sizes.reduce((a, b) => a + b, 0)
  const before = sizes.slice(0, index).reduce((a, b) => a + b, 0)
  return Math.round(Math.min(1, Math.max(0, (sent - before) / sizes[index])) * 100)
}

export function sendPages(assessmentId, pages, onProgress) {
  const files = pages.map((p) => p.file)
  return files.length === 1 ? uploadDocument(assessmentId, files[0], onProgress) : uploadPages(assessmentId, files, onProgress)
}
