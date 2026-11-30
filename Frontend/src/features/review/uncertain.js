/**
 * Which findings need a person's eye (Stage 16, guide §7.2). Only these get the "!" highlight:
 *  - lowPage: the page it came from was hard to read (failed, or low reading confidence);
 *  - both:    the same sentence was found as a strength AND as a need.
 */
const norm = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export function hardPages(pages = [], threshold = 70) {
  return new Set(
    pages
      .filter((p) => p.status === 'failed' || (p.source === 'ocr' && (p.confidence == null || p.confidence < threshold)))
      .map((p) => p.page_number),
  )
}

export function uncertainReasons(findings = [], pages = [], threshold = 70) {
  const hard = hardPages(pages, threshold)
  const strengths = new Set(findings.filter((f) => f.category === 'strength').map((f) => norm(f.text)))
  const needs = new Set(findings.filter((f) => f.category === 'need').map((f) => norm(f.text)))
  const reasons = {}
  for (const f of findings) {
    const r = []
    if (f.source_page != null && hard.has(f.source_page)) r.push('lowPage')
    const key = norm(f.text)
    if ((f.category === 'strength' || f.category === 'need') && strengths.has(key) && needs.has(key)) r.push('both')
    if (r.length) reasons[f.id] = r
  }
  return reasons
}
