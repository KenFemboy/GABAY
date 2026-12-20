import { Link, useNavigate } from 'react-router-dom'

import { addAssignment, createLearner } from '../../api/learnersApi'
import Card from '../../shared/components/Card'
import PageHeader from '../../shared/components/PageHeader'
import useT from '../../shared/i18n/useT'
import LearnerForm from './LearnerForm'

export default function NewLearnerPage() {
  const { t } = useT()
  const navigate = useNavigate()

  const create = async (payload, teachers) => {
    const { data: learner } = await createLearner(payload)
    // The learner is saved from here on: a teacher who can't be added is a warning on their page, not a failed save.
    const results = await Promise.allSettled(teachers.map((teacher) => addAssignment(learner.id, { user_id: teacher.id })))
    const failed = teachers.filter((_, i) => results[i].status === 'rejected').map((teacher) => teacher.name)
    navigate(`/learners/${learner.id}`, {
      state: {
        message: t('learnerForm.saved', { name: learner.full_name }),
        warning: failed.length > 0 ? t('learnerForm.teachersFailed', { names: failed.join(', ') }) : null,
      },
    })
  }

  return (
    <div className="space-y-6">
      <Link className="inline-flex min-h-11 items-center text-sm font-medium text-primary hover:underline" to="/learners">← All learners</Link>
      <PageHeader subtitle={t('learnerForm.intro')} title={t('learners.new')} />
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <Card className="min-w-0 flex-1">
          <LearnerForm onCancel={() => navigate('/learners')} onSubmit={create} />
        </Card>
        <aside className="space-y-3 rounded-card border border-line bg-primary-wash p-5 text-sm text-body2 lg:w-72 lg:shrink-0">
          <h2 className="text-lg font-semibold text-ink">{t('learnerForm.after.title')}</h2>
          <p>{t('learnerForm.after.report')}</p>
          <p>{t('learnerForm.after.teachers')}</p>
          <p className="text-muted">{t('learnerForm.after.never')}</p>
        </aside>
      </div>
    </div>
  )
}
