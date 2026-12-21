import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { getLearner } from '../../api/learnersApi'
import Alert from '../../shared/components/Alert'
import Card from '../../shared/components/Card'
import PageHeader from '../../shared/components/PageHeader'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import AssessmentForm from './AssessmentForm'

export default function AddReportPage() {
  const { t } = useT()
  const { learnerId } = useParams()
  const navigate = useNavigate()
  const [learner, setLearner] = useState(null)
  const [error, setError] = useState(null)
  const reports = `/learners/${learnerId}?tab=assessments`

  useEffect(() => {
    let active = true
    getLearner(learnerId)
      .then(({ data }) => { if (active) setLearner(data) })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
    return () => { active = false }
  }, [learnerId])

  if (error) return <Alert>{error}</Alert>
  if (!learner) return <p className="text-muted">{t('common.loading')}</p>

  return (
    <div className="space-y-6">
      <Link className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline" to={reports}>← {learner.full_name}</Link>
      <PageHeader subtitle={t('addReport.intro')} title={t('addReport.title', { name: learner.full_name })} />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <Card className="min-w-0 flex-1">
          <AssessmentForm
            learnerId={learner.id}
            onCancel={() => navigate(reports)}
            onSaved={() => navigate(reports, { state: { message: t('reports.reading'), reading: true } })}
          />
        </Card>
        <aside className="rounded-card border border-line bg-primary-wash p-5 text-sm text-body2 lg:w-72 lg:shrink-0">
          <h2 className="text-lg font-semibold text-ink">{t('addReport.next.title')}</h2>
          <ol className="mt-4 space-y-4">
            {['read', 'check', 'goals'].map((step, i) => (
              <li className="flex gap-3" key={step}>
                <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-white">{i + 1}</span>
                <span><strong className="font-semibold text-ink">{t(`addReport.next.${step}`)}</strong> {t(`addReport.next.${step}Help`)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5">{t('addReport.private')}</p>
        </aside>
      </div>
    </div>
  )
}
