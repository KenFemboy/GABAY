import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { getAssessment, getOcr } from '../../api/assessmentApi'
import {
  addFinding,
  approveExtraction,
  copyExtraction,
  deleteFinding,
  getExtraction,
  listExtractions,
  refreshExtraction,
  runExtraction,
  updateFinding,
} from '../../api/extractionApi'
import useAuth from '../../auth/useAuth'
import useConfirm from '../../shared/hooks/useConfirm'
import useT from '../../shared/i18n/useT'
import Alert from '../../shared/components/Alert'
import HistoryPanel from '../../shared/components/HistoryPanel'
import StatusChip from '../../shared/components/StatusChip'
import { primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import { statusFor } from '../../shared/status'
import useToast from '../../shared/toast/useToast'
import { getErrorMessage } from '../../shared/utils/apiError'
import {
  ASSESSMENT_WRITER_ROLES,
  DEFAULT_REVIEW_CONFIDENCE,
  EDITABLE_OCR_STATUSES,
  EXTRACTION_APPROVER_ROLES,
  FINDING_CATEGORIES,
  PROCESSING_POLL_MS,
  TYPE_LABELS,
} from '../assessments/constants'
import DocumentPane from './parts/DocumentPane'
import { AddFinding, FindingCard } from './parts/Findings'
import PageTextEditor from './parts/PageTextEditor'
import { hardPages, uncertainReasons } from './uncertain'

const READ = ['processed', 'needs_review', 'finalized']
const pickVersion = (versions) => versions.find((v) => v.status === 'draft') ?? versions.find((v) => v.status === 'approved') ?? null

/** Step 2 "Check what GABAY found": the report on the left, the findings on the right. */
export default function ReviewScreenPage() {
  const { learnerId, assessmentId } = useParams()
  return <ReviewScreen assessmentId={assessmentId} key={assessmentId} learnerId={learnerId} />
}

function ReviewScreen({ learnerId, assessmentId }) {
  const { user } = useAuth()
  const { t } = useT()
  const toast = useToast()
  const [confirm, confirmDialog] = useConfirm()
  const navigate = useNavigate()
  const canWrite = ASSESSMENT_WRITER_ROLES.includes(user.role)
  const canApprove = EXTRACTION_APPROVER_ROLES.includes(user.role)

  const [load, setLoad] = useState({ loading: true, error: null })
  const [assessment, setAssessment] = useState(null)
  const [ocr, setOcr] = useState(null)
  const [version, setVersion] = useState(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [showText, setShowText] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const fetchAll = useCallback(async () => {
    const [a, o, v] = await Promise.all([getAssessment(assessmentId), getOcr(assessmentId), listExtractions(assessmentId)])
    const picked = pickVersion(v.data.items)
    const full = picked ? (await getExtraction(picked.id)).data : null
    return { assessment: a.data, ocr: o.data, version: full }
  }, [assessmentId])

  const apply = useCallback((data) => {
    setAssessment(data.assessment)
    setOcr(data.ocr)
    setVersion(data.version)
  }, [])

  useEffect(() => {
    let active = true
    fetchAll()
      .then((data) => {
        if (!active) return
        apply(data)
        const hard = [...hardPages(data.ocr.pages, data.ocr.summary.review_confidence)]
        if (hard.length) setPageNumber(Math.min(...hard))
        setLoad({ loading: false, error: null })
      })
      .catch((err) => { if (active) setLoad({ loading: false, error: getErrorMessage(err) }) })
    return () => { active = false }
  }, [fetchAll, apply])

  // While GABAY is still reading (or finding the findings), check again every few seconds.
  const waiting = assessment && (assessment.processing_status === 'processing' || (READ.includes(assessment.processing_status) && !version))
  useEffect(() => {
    if (!waiting) return undefined
    const timer = setInterval(() => { fetchAll().then(apply).catch(() => {}) }, PROCESSING_POLL_MS)
    return () => clearInterval(timer)
  }, [waiting, fetchAll, apply])

  const threshold = ocr?.summary.review_confidence ?? DEFAULT_REVIEW_CONFIDENCE
  const reasons = useMemo(() => uncertainReasons(version?.findings ?? [], ocr?.pages ?? [], threshold), [version, ocr, threshold])
  const hard = useMemo(() => hardPages(ocr?.pages ?? [], threshold), [ocr, threshold])

  if (load.loading) return <p className="text-muted">{t('common.loading')}</p>
  if (load.error) return <Alert>{load.error}</Alert>

  const editable = Boolean(version && version.status === 'draft' && canWrite)
  const textEditable = canWrite && EDITABLE_OCR_STATUSES.includes(assessment.processing_status)
  const toCheck = Object.keys(reasons).length
  const page = ocr.pages.find((p) => p.page_number === pageNumber)

  const act = async (fn) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  const reloadVersion = async (id = version.id) => setVersion((await getExtraction(id)).data)

  const handleSave = async (findingId, form) => {
    await updateFinding(version.id, findingId, form)
    await reloadVersion()
  }
  const handleAdd = async (finding) => {
    await addFinding(version.id, finding)
    await reloadVersion()
  }
  const handleDelete = (finding) => act(async () => {
    const versionId = version.id
    await deleteFinding(versionId, finding.id)
    await reloadVersion()
    toast.show({
      message: t('review.removed'),
      actionLabel: t('common.undo'),
      onAction: async () => {
        await addFinding(versionId, { category: finding.category, domain: finding.domain, text: finding.text })
        await reloadVersion(versionId)
      },
    })
  })
  const handleFind = () => act(async () => setVersion((await runExtraction(assessmentId)).data))
  const handleRefresh = async () => {
    if (!(await confirm({ title: t('review.refreshTitle'), message: t('review.refreshConfirm'), confirmLabel: t('review.refreshOk') }))) return
    act(async () => setVersion((await refreshExtraction(version.id)).data))
  }
  const handleChangeApproved = () => act(async () => setVersion((await copyExtraction(version.id)).data))
  const handleApprove = async () => {
    if (!(await confirm({ title: t('review.approveTitle'), message: t('review.approveConfirm'), confirmLabel: t('review.approveOk') }))) return
    act(async () => {
      await approveExtraction(version.id)
      navigate(`/learners/${learnerId}/goals`, { state: { message: t('review.approved') } })
    })
  }
  const onTextSaved = (data) => {
    setOcr((prev) => ({ ...prev, pages: prev.pages.map((p) => (p.page_number === data.page_number ? data : p)) }))
    // The findings may now be out of date ("Update the findings" banner).
    if (version) reloadVersion().catch(() => {})
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link className="text-sm text-primary hover:underline" to={`/learners/${learnerId}?tab=assessments`}>← {t('review.back')}</Link>
          <h1 className="mt-1 text-2xl font-semibold text-ink">{t('review.title')}</h1>
          <p className="text-sm text-muted">
            {TYPE_LABELS[assessment.assessment_type] ?? assessment.assessment_type} · {new Date(`${assessment.assessment_date}T00:00:00`).toLocaleDateString()} · {assessment.assessor}
          </p>
        </div>
        <StatusChip status={statusFor(assessment.processing_status, assessment.ocr_error)} />
      </header>

      {error && <Alert>{error}</Alert>}
      {assessment.processing_status === 'processing' && <Alert tone="info">{t('reports.reading')}</Alert>}
      {assessment.ocr_error && assessment.processing_status === 'uploaded' && <Alert>{t('status.failedHelp')}</Alert>}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Left: the report itself */}
        <section aria-label={t('review.report')} className="space-y-3">
          {ocr.pages.length > 0 && (
            <nav aria-label={t('review.pages')} className="flex flex-wrap items-center gap-1">
              {ocr.pages.map((p) => (
                <button
                  aria-current={p.page_number === pageNumber ? 'page' : undefined}
                  aria-label={t(hard.has(p.page_number) ? 'review.pageHard' : 'review.pageN', { page: p.page_number })}
                  className={`min-h-11 min-w-11 rounded-lg border px-2 text-sm font-medium ${p.page_number === pageNumber ? 'border-primary ring-2 ring-primary' : 'border-line-strong'} ${hard.has(p.page_number) ? 'bg-amber-tint text-amber-text' : 'bg-surface text-ink'}`}
                  key={p.page_number}
                  onClick={() => setPageNumber(p.page_number)}
                  type="button"
                >
                  {p.page_number}{hard.has(p.page_number) ? ' !' : ''}
                </button>
              ))}
            </nav>
          )}
          {assessment.document && <DocumentPane assessmentId={assessmentId} document={assessment.document} pageNumber={pageNumber} />}
          {page && (
            <div className="rounded-lg border border-line bg-surface p-3">
              {hard.has(page.page_number) && <p className="mb-2 text-sm text-amber-text">! {t('review.hardPageHelp')}</p>}
              <button aria-expanded={showText || hard.has(page.page_number)} className="text-sm font-medium text-primary hover:underline"
                onClick={() => setShowText((v) => !v)} type="button">
                {t('review.fixText')}
              </button>
              {(showText || hard.has(page.page_number)) && (
                <div className="mt-2">
                  <PageTextEditor assessmentId={assessmentId} editable={textEditable} key={page.page_number} onSaved={onTextSaved} page={page} />
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: what GABAY found */}
        <section aria-labelledby="found-title" className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-ink" id="found-title">{t('review.found')}</h2>
            {version && toCheck > 0 && <span className="font-medium text-amber-text">! {t('review.toCheck', { count: toCheck })}</span>}
          </div>

          {!version && READ.includes(assessment.processing_status) && (
            <div className="space-y-3 rounded-lg bg-ground p-4">
              <p className="text-muted">{t('review.finding')}</p>
              {canWrite && <button className={secondaryButtonClass} disabled={busy} onClick={handleFind} type="button">{t('review.findNow')}</button>}
            </div>
          )}

          {version?.is_stale && (
            <Alert tone="info">
              {t('review.stale')}{' '}
              {editable && <button className="font-semibold underline" disabled={busy} onClick={handleRefresh} type="button">{t('review.refresh')}</button>}
            </Alert>
          )}
          {version?.status === 'approved' && <Alert tone="success">{t('review.alreadyApproved')}</Alert>}

          {version && FINDING_CATEGORIES.map((cat) => {
            const items = version.findings.filter((f) => f.category === cat.value)
            if (!items.length && !editable) return null
            return (
              <section aria-labelledby={`h-${cat.value}`} className="space-y-2" key={cat.value}>
                <h3 className="font-semibold text-ink" id={`h-${cat.value}`}>{cat.label} <span className="font-normal text-muted">({items.length})</span></h3>
                <ul className="space-y-2">
                  {items.map((f) => (
                    <FindingCard editable={editable} finding={f} key={`${f.id}-${f.text}`} onDelete={handleDelete}
                      onSave={handleSave} onShowPage={setPageNumber} reasons={reasons[f.id]} />
                  ))}
                </ul>
                {editable && <AddFinding category={cat.value} onAdd={handleAdd} />}
              </section>
            )
          })}

          {version && (
            <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-line bg-ground py-3">
              {editable && canApprove && (
                <button className={primaryButtonClass} disabled={busy || version.is_stale || version.findings.length === 0} onClick={handleApprove} type="button">
                  {t('review.approve')}
                </button>
              )}
              {version.status === 'draft' && !canApprove && <p className="text-sm text-muted">{t('review.needsCoordinator')}</p>}
              {version.status === 'approved' && canWrite && (
                <button className={secondaryButtonClass} disabled={busy} onClick={handleChangeApproved} type="button">{t('review.changeApproved')}</button>
              )}
              {version.status === 'approved' && (
                <Link className={primaryButtonClass} to={`/learners/${learnerId}/goals`}>{t('review.nextGoals')}</Link>
              )}
            </div>
          )}
        </section>
      </div>

      <HistoryPanel entityId={assessmentId} entityType="assessment" title={t('review.history')} />
      {confirmDialog}
    </div>
  )
}
