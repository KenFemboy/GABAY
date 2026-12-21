import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { deleteDocument, getDocumentUrl, listAssessments, processAssessment } from '../../api/assessmentApi'
import useAuth from '../../auth/useAuth'
import useConfirm from '../../shared/hooks/useConfirm'
import useT from '../../shared/i18n/useT'
import Alert from '../../shared/components/Alert'
import { primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import { getErrorMessage } from '../../shared/utils/apiError'
import AssessmentStatusBadge from './AssessmentStatusBadge'
import {
  DOCUMENT_DELETER_ROLES,
  DOCUMENT_LOCKED_STATUSES,
  formatFileSize,
  PROCESSING_POLL_MS,
  REPORT_UPLOADER_ROLES,
  REVIEWABLE_STATUSES,
  STATUS_MANAGER_ROLES,
  TYPE_LABELS,
} from './constants'
import DocumentPreview from './DocumentPreview'
import DocumentUpload from './DocumentUpload'
import StatusControl from './StatusControl'

const formatDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString()

function AssessmentDetails({ assessment, canWrite, canDelete, canManageStatus, onChanged }) {
  const { t } = useT()
  const [confirm, confirmDialog] = useConfirm()
  const [previewing, setPreviewing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const doc = assessment.document

  const handleDownload = async () => {
    setError(null)
    try {
      const { data } = await getDocumentUrl(assessment.id, { download: true })
      window.location.assign(data.url)
    } catch (err) {
      setError(getErrorMessage(err))
    }
  }

  // Reading starts by itself after upload (Stage 16). This is only "try again" after a failure,
  // or "read again" (replaces the text and any corrections).
  const handleProcess = async () => {
    const reprocess = assessment.processing_status !== 'uploaded'
    if (reprocess && !(await confirm({ title: t('confirm.reread.title'), message: t('confirm.reread.body'), confirmLabel: t('confirm.reread.ok') }))) return
    setBusy(true)
    setError(null)
    try {
      const { data } = await processAssessment(assessment.id)
      onChanged(data, t('reports.reading'))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleRemove = async () => {
    if (!(await confirm({ title: t('confirm.removeDoc.title', { name: doc.original_filename }), message: t('confirm.removeDoc.body'), confirmLabel: t('common.remove'), danger: true }))) return
    setBusy(true)
    setError(null)
    try {
      const { data } = await deleteDocument(assessment.id)
      onChanged(data, 'Document removed.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4 bg-ground px-4 py-4">
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-xs text-muted">Created by</dt><dd>{assessment.created_by_name}</dd></div>
        <div><dt className="text-xs text-muted">Created</dt><dd>{new Date(assessment.created_at).toLocaleString()}</dd></div>
        <div className="sm:col-span-3"><dt className="text-xs text-muted">Notes</dt><dd className="whitespace-pre-wrap">{assessment.notes || '—'}</dd></div>
      </dl>
      {error && <Alert>{error}</Alert>}
      {assessment.ocr_error && assessment.processing_status === 'uploaded' && (
        <Alert>{t('status.failedHelp')}</Alert>
      )}
      {assessment.processing_status === 'processing' && (
        <Alert tone="info">{t('reports.reading')}</Alert>
      )}
      {doc ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white p-3">
          <div className="text-sm">
            <div className="font-medium text-ink">{doc.original_filename}</div>
            <div className="text-xs text-muted">
              {formatFileSize(doc.file_size)} · uploaded by {doc.uploaded_by_name} on {new Date(doc.uploaded_at).toLocaleString()}
            </div>
          </div>
          <div className="flex gap-2">
            <button className={`${secondaryButtonClass} px-3 py-1 text-sm`} onClick={() => setPreviewing(true)} type="button">Preview</button>
            <button className={`${secondaryButtonClass} px-3 py-1 text-sm`} onClick={handleDownload} type="button">Download</button>
            {canDelete && !DOCUMENT_LOCKED_STATUSES.includes(assessment.processing_status) && (
              <button className="px-3 py-1 text-sm font-medium text-danger-text hover:underline disabled:opacity-60" disabled={busy} onClick={handleRemove} type="button">
                Remove
              </button>
            )}
          </div>
        </div>
      ) : canWrite ? (
        <DocumentUpload assessmentId={assessment.id} onUploaded={(data) => onChanged(data, t('reports.reading'))} />
      ) : (
        <p className="text-sm text-muted">No document uploaded yet.</p>
      )}
      {doc && (canWrite || REVIEWABLE_STATUSES.includes(assessment.processing_status)) && (
        <div className="flex flex-wrap gap-2">
          {REVIEWABLE_STATUSES.includes(assessment.processing_status) && (
            <Link
              className={`${primaryButtonClass} px-3 py-1 text-sm`}
              to={`/learners/${assessment.learner_id}/assessments/${assessment.id}/check`}
            >
              {t('reports.checkFindings')}
              {assessment.approved_findings_count > 0 && (
                <span className="ml-2 rounded-full bg-white/20 px-2 text-xs">{assessment.approved_findings_count} ✓</span>
              )}
            </Link>
          )}
          {canWrite && assessment.processing_status === 'uploaded' && assessment.ocr_error && (
            <button className={`${primaryButtonClass} px-3 py-1 text-sm`} disabled={busy} onClick={handleProcess} type="button">
              {t('reports.tryAgain')}
            </button>
          )}
          {canWrite && ['processed', 'needs_review'].includes(assessment.processing_status) && (
            <button className={`${secondaryButtonClass} px-3 py-1 text-sm`} disabled={busy} onClick={handleProcess} type="button">
              {t('reports.readAgain')}
            </button>
          )}
        </div>
      )}
      {canManageStatus && <StatusControl assessment={assessment} onChanged={onChanged} />}
      {previewing && doc && (
        <DocumentPreview assessmentId={assessment.id} document={doc} onClose={() => setPreviewing(false)} />
      )}
      {confirmDialog}
    </div>
  )
}

/**
 * `reading`: a report was just saved (Add a report). If GABAY read it before this list loaded,
 * the list still says it is ready, and onChanged refreshes the step tracker.
 */
export default function AssessmentsTab({ learner, onChanged, reading = false }) {
  const { user } = useAuth()
  const { t } = useT()
  const canWrite = REPORT_UPLOADER_ROLES.includes(user.role)
  const canDelete = DOCUMENT_DELETER_ROLES.includes(user.role)
  const canManageStatus = STATUS_MANAGER_ROLES.includes(user.role)

  const [data, setData] = useState({ items: [], total: 0 })
  const [loadState, setLoadState] = useState({ loading: true, error: null })
  const [expandedId, setExpandedId] = useState(null)
  const [message, setMessage] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const waitingForReading = useRef(reading)

  useEffect(() => {
    let active = true
    listAssessments(learner.id)
      .then(({ data: result }) => {
        if (!active) return
        setData(result)
        setLoadState({ loading: false, error: null })
        if (waitingForReading.current) {
          waitingForReading.current = false
          // Still processing: the polling below says when it is done.
          if (!result.items.some((a) => a.processing_status === 'processing')) {
            setMessage(t('reports.ready'))
            onChanged?.()
          }
        }
      })
      .catch((err) => { if (active) setLoadState({ loading: false, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [learner.id, reloadKey, onChanged, t])

  // While any document is being processed, poll until the worker finishes it.
  const anyProcessing = data.items.some((a) => a.processing_status === 'processing')
  useEffect(() => {
    if (!anyProcessing) return undefined
    const timer = setInterval(() => {
      listAssessments(learner.id)
        .then(({ data: result }) => {
          setData(result)
          if (!result.items.some((a) => a.processing_status === 'processing')) {
            setMessage(t('reports.ready'))
            onChanged?.()
          }
        })
        .catch(() => {}) // keep polling quietly; the next tick may succeed
    }, PROCESSING_POLL_MS)
    return () => clearInterval(timer)
  }, [anyProcessing, learner.id, onChanged, t])

  const refresh = (text) => {
    setMessage(text)
    setReloadKey((k) => k + 1)
    onChanged?.()
  }

  return (
    <div className="space-y-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Informal assessments from the section adviser and formal psychologist reports.</p>
        {canWrite && <Link className={primaryButtonClass} to={`/learners/${learner.id}/reports/new`}>{t('reports.add')}</Link>}
      </div>

      {message && <Alert tone="success">{message}</Alert>}

      {loadState.error && <Alert>{loadState.error}</Alert>}

      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-ground text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Assessor</th>
              <th className="px-4 py-3 font-medium">Document</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {loadState.loading && (
              <tr><td className="px-4 py-6 text-center text-muted" colSpan={5}>Loading assessments…</td></tr>
            )}
            {!loadState.loading && !loadState.error && data.items.length === 0 && (
              <tr><td className="px-4 py-6 text-center text-muted" colSpan={5}>No assessments for this learner yet.</td></tr>
            )}
            {data.items.map((a) => {
              const expanded = expandedId === a.id
              return [
                <tr
                  aria-expanded={expanded}
                  className="cursor-pointer hover:bg-ground"
                  key={a.id}
                  onClick={() => setExpandedId(expanded ? null : a.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') setExpandedId(expanded ? null : a.id) }}
                  tabIndex={0}
                >
                  <td className="px-4 py-3">{formatDate(a.assessment_date)}</td>
                  <td className="px-4 py-3">{TYPE_LABELS[a.assessment_type] ?? a.assessment_type}</td>
                  <td className="px-4 py-3">{a.assessor}</td>
                  <td className="px-4 py-3 text-muted">{a.document ? a.document.original_filename : <span className="text-muted">None</span>}</td>
                  <td className="px-4 py-3"><AssessmentStatusBadge ocrError={a.ocr_error} status={a.processing_status} /></td>
                </tr>,
                expanded && (
                  <tr key={`${a.id}-details`}>
                    <td className="p-0" colSpan={5}>
                      <AssessmentDetails assessment={a} canDelete={canDelete} canManageStatus={canManageStatus} canWrite={canWrite} onChanged={(_, text) => refresh(text)} />
                    </td>
                  </tr>
                ),
              ]
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
