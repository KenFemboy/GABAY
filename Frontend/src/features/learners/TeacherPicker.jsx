import { X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { listTeachers } from '../../api/usersApi'
import { inputClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'

/** Teachers of a learner that isn't saved yet, as chips. chosen: [{ id, name }]. */
export default function TeacherPicker({ id, chosen, onChange }) {
  const { t } = useT()
  const [teachers, setTeachers] = useState([])
  const [selected, setSelected] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    listTeachers()
      .then(({ data }) => { if (active) setTeachers(data) })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
    return () => { active = false }
  }, [])

  const available = teachers.filter((teacher) => !chosen.some((c) => c.id === teacher.id))
  const add = () => {
    const teacher = available.find((a) => String(a.id) === selected)
    if (teacher) onChange([...chosen, teacher])
    setSelected('')
  }

  return (
    <div className="mt-4">
      <label className="block text-sm font-medium text-body2" htmlFor={id}>{t('learnerForm.teachers')}</label>
      {chosen.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {chosen.map((teacher) => (
            <li className="inline-flex items-center rounded-full bg-primary-tint pl-4 text-sm font-semibold text-primary-dark" key={teacher.id}>
              {teacher.name}
              <button aria-label={t('learnerForm.removeTeacher', { name: teacher.name })} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-primary/10" onClick={() => onChange(chosen.filter((c) => c.id !== teacher.id))} type="button">
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex max-w-md gap-2">
        <select className={`${inputClass} mt-0! min-w-0`} id={id} onChange={(e) => setSelected(e.target.value)} value={selected}>
          <option value="">{t(available.length ? 'learnerForm.chooseTeacher' : 'learnerForm.noMoreTeachers')}</option>
          {available.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.name}</option>)}
        </select>
        <button className={secondaryButtonClass} disabled={!selected} onClick={add} type="button">{t('learnerForm.addTeacher')}</button>
      </div>
      {error && <p className="mt-1 text-sm text-danger-text">{error}</p>}
    </div>
  )
}
