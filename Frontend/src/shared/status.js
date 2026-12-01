import { Check, CircleDashed, CircleX, Loader, Sparkles, TrendingDown, TriangleAlert } from 'lucide-react'

/**
 * The statuses users see (Stage 16/17). The backend keeps its detailed values; this is the ONE
 * place that maps them. Users never see technical words (OCR, embedding, score, vector).
 *   reading = info, check = amber, done = primary, behind/failed = danger,
 *   strong = primary, possible = info (goal matches).
 * `icon` is a text glyph (for compact spots), `Icon` the lucide icon used by StatusPill.
 */
export const STATUS_META = {
  reading: { icon: '◔', Icon: Loader, labelKey: 'status.reading', className: 'bg-info-tint text-info' },
  check: { icon: '!', Icon: TriangleAlert, labelKey: 'status.check', className: 'bg-amber-tint text-amber-text' },
  done: { icon: '✓', Icon: Check, labelKey: 'status.done', className: 'bg-primary-tint text-primary-dark' },
  failed: { icon: '✕', Icon: CircleX, labelKey: 'status.failed', className: 'bg-danger-tint text-danger-text' },
  behind: { icon: '▼', Icon: TrendingDown, labelKey: 'status.behind', className: 'bg-danger-tint text-danger-text' },
  strong: { icon: '★', Icon: Sparkles, labelKey: 'match.strong', className: 'bg-primary-tint text-primary-dark' },
  possible: { icon: '?', Icon: CircleDashed, labelKey: 'match.possible', className: 'bg-info-tint text-info' },
  not_started: { icon: '○', Icon: CircleDashed, labelKey: 'status.not_started', className: 'bg-line-soft text-muted' },
}

/**
 * processing_status (+ ocr_error) of an assessment -> reading | check | done | failed | not_started.
 *   uploaded / processing -> "Reading…"; processed / needs_review -> "Needs your check";
 *   finalized -> "Done"; a read that failed (uploaded + an error) -> "Couldn't read this file".
 */
export function statusFor(processingStatus, ocrError = null) {
  switch (processingStatus) {
    case 'processing':
      return 'reading'
    case 'uploaded':
      return ocrError ? 'failed' : 'reading'
    case 'failed':
      return 'failed'
    case 'processed':
    case 'needs_review':
      return 'check'
    case 'finalized':
      return 'done'
    default:
      return 'not_started'
  }
}

/** Journey step state -> status kind. */
export const STEP_STATUS = { not_started: 'not_started', in_progress: 'reading', needs_check: 'check', done: 'done' }
