import { ArrowDown, ArrowUp, Camera, FileText, FolderOpen, GripVertical, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { ACCEPT_ATTRIBUTE, formatFileSize, MAX_UPLOAD_MB } from './constants'
import { addFiles, movePage, pageProgress, releasePage } from './pages'

const iconButton = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-line-strong bg-surface text-ink hover:bg-ground disabled:opacity-40'

/** Choose, photograph, drop and order the pages of a report. progress: null, or 0-100 while uploading. */
export default function PagesField({ pages, onChange, error, onError, progress = null }) {
  const { t } = useT()
  const filesRef = useRef(null)
  const cameraRef = useRef(null)
  const pagesRef = useRef(pages)
  const [dropping, setDropping] = useState(false)
  const [dragged, setDragged] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const uploading = progress !== null

  useEffect(() => { pagesRef.current = pages }, [pages])
  useEffect(() => () => pagesRef.current.forEach(releasePage), []) // free the picture previews when leaving

  const add = (files) => {
    const result = addFiles(pages, files)
    onError(result.error ? t(result.error.key, result.error.vars) : null)
    onChange(result.pages)
  }
  const choose = (event) => {
    add(event.target.files)
    event.target.value = '' // the same photo can be chosen again after removing it
  }
  const remove = (page) => {
    releasePage(page)
    onError(null)
    onChange(pages.filter((p) => p.id !== page.id))
  }
  const move = (from, to, button) => {
    onChange(movePage(pages, from, to))
    setAnnouncement(t('pages.moved', { from: from + 1, to: to + 1 }))
    // Keep the keyboard on the page that moved; at the first or last place the other button takes over.
    const id = pages[from].id
    requestAnimationFrame(() => {
      const same = document.getElementById(`${id}-${button}`)
      const target = same?.disabled ? document.getElementById(`${id}-${button === 'up' ? 'down' : 'up'}`) : same
      target?.focus()
    })
  }
  const hasFiles = (event) => event.dataTransfer.types.includes('Files')

  return (
    <div>
      <div
        className={`flex flex-wrap items-center gap-3 rounded-card border-2 border-dashed p-4 sm:p-6 ${dropping ? 'border-primary bg-primary-tint' : 'border-line-strong bg-primary-wash'}`}
        onDragLeave={() => setDropping(false)}
        onDragOver={(e) => { if (hasFiles(e) && !uploading) { e.preventDefault(); setDropping(true) } }}
        onDrop={(e) => { setDropping(false); if (hasFiles(e)) { e.preventDefault(); if (!uploading) add(e.dataTransfer.files) } }}
      >
        <Upload aria-hidden="true" className="hidden h-7 w-7 shrink-0 text-primary sm:block" />
        <div className="min-w-0 flex-1 basis-56">
          <p className="hidden font-semibold text-ink sm:block">{t('pages.drop')}</p>
          <p className="text-sm text-muted">{t('pages.hint', { max: MAX_UPLOAD_MB })}</p>
        </div>
        <button className={`${secondaryButtonClass} flex-1 whitespace-nowrap sm:flex-none`} disabled={uploading} onClick={() => filesRef.current.click()} type="button">
          <FolderOpen aria-hidden="true" className="h-5 w-5" /> {t('pages.choose')}
        </button>
        <button className={`${secondaryButtonClass} flex-1 whitespace-nowrap sm:flex-none`} disabled={uploading} onClick={() => cameraRef.current.click()} type="button">
          <Camera aria-hidden="true" className="h-5 w-5" /> {t('pages.camera')}
        </button>
        <input accept={ACCEPT_ATTRIBUTE} className="hidden" data-testid="pages-files" multiple onChange={choose} ref={filesRef} type="file" />
        <input accept="image/*" capture="environment" className="hidden" data-testid="pages-camera" multiple onChange={choose} ref={cameraRef} type="file" />
      </div>

      {error && <p className="mt-2 text-sm text-danger-text" role="alert">{error}</p>}

      {pages.length > 0 && (
        <ol className="mt-3 space-y-2">
          {pages.map((page, i) => {
            const number = i + 1
            const sent = uploading ? pageProgress(pages, i, progress) : null
            return (
              <li
                className={`flex flex-wrap items-center gap-3 rounded-control border bg-surface p-2.5 ${dragged === i ? 'border-primary opacity-60' : 'border-line'}`}
                draggable={!uploading && pages.length > 1}
                key={page.id}
                onDragEnd={() => setDragged(null)}
                onDragOver={(e) => { if (dragged !== null) e.preventDefault() }}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDragged(i) }}
                onDrop={(e) => {
                  if (dragged === null) return
                  e.preventDefault()
                  onChange(movePage(pages, dragged, i))
                  setDragged(null)
                }}
              >
                {pages.length > 1 && <GripVertical aria-hidden="true" className="hidden h-5 w-5 shrink-0 cursor-grab text-muted sm:block" />}
                {page.url
                  ? <img alt="" className="h-12 w-9 shrink-0 rounded border border-line object-cover" draggable={false} src={page.url} />
                  : <FileText aria-hidden="true" className="h-9 w-9 shrink-0 text-muted" />}
                <div className="min-w-0 flex-1 basis-32">
                  <p className="text-sm font-semibold text-ink">{page.url ? t('pages.page', { number }) : t('pages.pdf')}</p>
                  <p className="truncate text-sm text-muted">{page.file.name} · {formatFileSize(page.file.size)}</p>
                  {sent !== null && (
                    <div aria-label={t('pages.progress', { number })} aria-valuemax={100} aria-valuemin={0} aria-valuenow={sent} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar">
                      <div className="h-full bg-primary" style={{ width: `${sent}%` }} />
                    </div>
                  )}
                </div>
                {sent !== null ? (
                  <span className={`text-sm font-semibold ${sent === 100 ? 'text-primary' : 'text-info'}`}>{sent === 100 ? t('pages.sent') : `${sent}%`}</span>
                ) : (
                  <div className="ml-auto flex gap-2">
                    {pages.length > 1 && (
                      <>
                        <button aria-label={t('pages.up', { number })} className={iconButton} disabled={i === 0} id={`${page.id}-up`} onClick={() => move(i, i - 1, 'up')} type="button"><ArrowUp aria-hidden="true" className="h-5 w-5" /></button>
                        <button aria-label={t('pages.down', { number })} className={iconButton} disabled={i === pages.length - 1} id={`${page.id}-down`} onClick={() => move(i, i + 1, 'down')} type="button"><ArrowDown aria-hidden="true" className="h-5 w-5" /></button>
                      </>
                    )}
                    <button aria-label={t('pages.remove', { number })} className={`${secondaryButtonClass} px-3! text-sm`} onClick={() => remove(page)} type="button">{t('common.remove')}</button>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {pages.length > 1 && !uploading && <p className="mt-2 text-sm text-muted">{t('pages.order')}</p>}
      <p aria-live="polite" className={progress === 100 ? 'mt-2 text-sm text-muted' : 'sr-only'}>{progress === 100 ? t('pages.saving') : announcement}</p>
    </div>
  )
}
