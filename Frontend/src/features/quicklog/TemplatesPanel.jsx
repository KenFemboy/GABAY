import { useEffect, useId, useState } from 'react'

import { deleteTemplate, listTemplates, updateTemplate } from '../../api/templatesApi'
import Alert from '../../shared/components/Alert'
import SidePanel from '../../shared/components/SidePanel'
import { inputClass, primaryButtonClass, quietButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useConfirm from '../../shared/hooks/useConfirm'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'

/** The person's own activity templates: choose one to fill the log, or rename or delete it. */
export default function TemplatesPanel({ onUse, onClose }) {
  const { t } = useT()
  const [confirm, confirmDialog] = useConfirm()
  const [list, setList] = useState(null) // { items, limit }
  const [error, setError] = useState(null)
  const [renaming, setRenaming] = useState(null) // { id, title }
  const [busy, setBusy] = useState(false)
  const renameId = useId()

  useEffect(() => {
    let active = true
    listTemplates()
      .then(({ data }) => { if (active) setList(data) })
      .catch((err) => { if (active) setError(getErrorMessage(err)) })
    return () => { active = false }
  }, [])

  const run = async (fn) => {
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

  const rename = (event) => {
    event.preventDefault()
    const title = renaming.title.trim()
    if (!title) return
    run(async () => {
      const { data } = await updateTemplate(renaming.id, { title })
      setList((l) => ({ ...l, items: l.items.map((x) => (x.id === data.id ? data : x)) }))
      setRenaming(null)
    })
  }

  const remove = async (template) => {
    if (!(await confirm({
      title: t('quicklog.tpl.deleteTitle', { title: template.title }),
      message: t('quicklog.tpl.deleteText'),
      confirmLabel: t('quicklog.tpl.delete'),
      danger: true,
    }))) return
    run(async () => {
      await deleteTemplate(template.id)
      setList((l) => ({ ...l, items: l.items.filter((x) => x.id !== template.id) }))
    })
  }

  return (
    <SidePanel closeLabel={t('common.close')} onClose={onClose} title={t('quicklog.tpl.title')}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{t('quicklog.tpl.intro')}</p>
        {error && <Alert>{error}</Alert>}
        {!list && !error && <p className="text-muted">{t('common.loading')}</p>}
        {list && list.items.length === 0 && <p className="text-body2">{t('quicklog.tpl.none')}</p>}
        {list && list.items.length > 0 && (
          <>
            <ul className="space-y-3">
              {list.items.map((template) => (
                <li className="rounded-card border border-line bg-surface p-3" key={template.id}>
                  {renaming?.id === template.id ? (
                    <form className="space-y-2" onSubmit={rename}>
                      <label className="block text-sm font-medium text-body2" htmlFor={renameId}>{t('quicklog.tpl.newName', { title: template.title })}</label>
                      <input autoFocus className={inputClass} disabled={busy} id={renameId} maxLength={150} onChange={(e) => setRenaming({ ...renaming, title: e.target.value })} value={renaming.title} />
                      <div className="flex flex-wrap gap-2">
                        <button className={primaryButtonClass} disabled={busy || !renaming.title.trim()} type="submit">{t('common.save')}</button>
                        <button className={secondaryButtonClass} onClick={() => setRenaming(null)} type="button">{t('common.cancel')}</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <button className="block min-h-11 w-full rounded-control text-left font-semibold text-primary hover:underline" disabled={busy} onClick={() => onUse(template)} type="button">
                        {template.title}
                      </button>
                      {template.description && <p className="line-clamp-2 text-sm text-body2">{template.description}</p>}
                      <div className="mt-1 flex flex-wrap gap-x-2">
                        <button aria-label={t('quicklog.tpl.renameOf', { title: template.title })} className={quietButtonClass} disabled={busy} onClick={() => setRenaming({ id: template.id, title: template.title })} type="button">{t('quicklog.tpl.rename')}</button>
                        <button aria-label={t('quicklog.tpl.deleteOf', { title: template.title })} className={`${quietButtonClass} text-danger-text!`} disabled={busy} onClick={() => remove(template)} type="button">{t('quicklog.tpl.delete')}</button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted">{t('quicklog.tpl.count', { count: list.items.length, limit: list.limit })}</p>
          </>
        )}
      </div>
      {confirmDialog}
    </SidePanel>
  )
}
