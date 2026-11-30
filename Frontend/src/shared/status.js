/**
 * The three statuses users see (Stage 16): Reading… / Needs your check / Done.
 * The backend keeps its detailed values; this is the ONE place that maps them.
 */
export const STATUS_META = {
  reading: { icon: '◔', labelKey: 'status.reading', className: 'bg-status-reading-bg text-status-reading-fg' },
  check: { icon: '!', labelKey: 'status.check', className: 'bg-status-check-bg text-status-check-fg' },
  done: { icon: '✓', labelKey: 'status.done', className: 'bg-status-done-bg text-status-done-fg' },
  not_started: { icon: '○', labelKey: 'status.not_started', className: 'bg-canvas text-muted' },
}

/**
 * processing_status (+ ocr_error) of an assessment -> 'reading' | 'check' | 'done' | 'not_started'.
 * A failed read comes back as 'uploaded' with an error: the person must act, so it is "check".
 */
export function statusFor(processingStatus, ocrError = null) {
  switch (processingStatus) {
    case 'processing':
      return 'reading'
    case 'uploaded':
      return ocrError ? 'check' : 'reading'
    case 'processed':
    case 'needs_review':
      return 'check'
    case 'finalized':
      return 'done'
    default:
      return 'not_started'
  }
}

/** Journey step state -> status chip kind. */
export const STEP_STATUS = { not_started: 'not_started', in_progress: 'reading', needs_check: 'check', done: 'done' }
