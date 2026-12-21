import { Search } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { listLearners } from '../../api/learnersApi'
import Avatar from '../../shared/components/Avatar'
import { inputClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import { GRADE_LABELS, STATUS_LABELS } from './constants'

const MIN_LETTERS = 2
const LIMIT = 6
const NO_RESULT = { term: null, items: [], total: 0, error: null }
const NOT_TEXT = ['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range']

/** true when a key press belongs to the field the user is in. */
function isTyping(el) {
  if (!el?.tagName) return false
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true
  return el.tagName === 'INPUT' && !NOT_TEXT.includes(el.type)
}

const shortcutText = () => (/mac|iphone|ipad/i.test(navigator.platform) ? '⌘K' : 'Ctrl K')

/**
 * "Search a learner by name or code" in the page header. Ctrl+K / ⌘K moves the cursor here.
 * Elsewhere (a picker) pass `onPick` to get the chosen learner instead of opening their page,
 * and `shortcut={false}` so only the header answers Ctrl+K.
 */
export default function LearnerSearch({ className = '', onPick, label, shortcut = true }) {
  const { t } = useT()
  const navigate = useNavigate()
  const id = useId()
  const inputRef = useRef(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [result, setResult] = useState(NO_RESULT)

  const term = query.trim()
  const asking = open && term.length >= MIN_LETTERS
  // Results of an earlier search are never shown under newer words.
  const ready = result.term === term
  const items = asking && ready ? result.items : []

  useEffect(() => {
    if (!shortcut) return undefined
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== 'k') return
      if (isTyping(e.target) || document.querySelector('[aria-modal="true"]')) return
      inputRef.current?.focus()
      if (document.activeElement !== inputRef.current) return // hidden on phones: leave the key to the browser
      e.preventDefault()
      inputRef.current.select()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [shortcut])

  useEffect(() => {
    if (term.length < MIN_LETTERS) return undefined
    let current = true
    const show = (next) => {
      if (!current) return
      setResult({ ...NO_RESULT, term, ...next })
      setActive(0)
    }
    const timer = setTimeout(() => {
      listLearners({ search: term, limit: LIMIT })
        .then(({ data }) => show({ items: data.items, total: data.total }))
        .catch((err) => show({ error: getErrorMessage(err) }))
    }, 250)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [term])

  const close = () => setOpen(false)
  const optionId = (i) => `${id}-option-${i}`

  const go = (learner) => {
    close()
    setQuery('')
    inputRef.current?.blur()
    if (onPick) onPick(learner)
    else navigate(`/learners/${learner.id}`)
  }

  const move = (to) => {
    setActive(to)
    document.getElementById(optionId(to))?.scrollIntoView?.({ block: 'nearest' })
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      // Nothing to close or clear: leave Esc to a dialog around the search.
      if (!asking && !query) return
      e.preventDefault()
      e.stopPropagation()
      if (asking) close()
      else setQuery('')
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (items[active]) go(items[active])
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!asking) setOpen(true)
      else if (items.length) move((active + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length)
    }
  }

  let message = null
  if (asking) {
    if (!ready) message = t('search.searching')
    else if (result.error) message = result.error
    else if (items.length === 0) message = t('search.none', { term })
  }

  return (
    <div className={`relative w-full max-w-[520px] ${className}`}>
      <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-muted" />
      <input
        aria-activedescendant={items.length ? optionId(active) : undefined}
        aria-autocomplete="list"
        aria-controls={items.length ? `${id}-list` : undefined}
        aria-expanded={items.length > 0}
        aria-keyshortcuts={shortcut ? 'Control+K Meta+K' : undefined}
        aria-label={label ?? t('search.label')}
        autoComplete="off"
        className={`${inputClass} mt-0! pl-11! ${shortcut ? 'pr-18!' : ''}`}
        onBlur={close}
        onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={t('search.label')}
        ref={inputRef}
        role="combobox"
        type="text"
        value={query}
      />
      {shortcut && (
        <kbd aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-line bg-surface px-1.5 py-0.5 font-sans text-xs text-muted">
          {shortcutText()}
        </kbd>
      )}
      <p className="sr-only" role="status">{message ?? (items.length ? t('search.found', { count: result.total }) : '')}</p>

      {asking && (
        <div className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-[70vh] overflow-y-auto rounded-card border border-line bg-surface p-1.5 shadow-lg">
          {message && <p aria-hidden="true" className={`px-3 py-2.5 text-sm ${result.error && ready ? 'text-danger-text' : 'text-muted'}`}>{message}</p>}
          {items.length > 0 && (
            <ul aria-label={t('search.results')} id={`${id}-list`} role="listbox">
              {items.map((learner, i) => (
                <li
                  aria-selected={i === active}
                  className={`flex min-h-13 cursor-pointer items-center gap-3 rounded-control px-2.5 py-1.5 ${i === active ? 'bg-primary-tint' : ''}`}
                  id={optionId(i)}
                  key={learner.id}
                  onClick={() => go(learner)}
                  onMouseDown={(e) => e.preventDefault()} // keep the cursor in the search box
                  onMouseMove={() => setActive(i)}
                  role="option"
                >
                  <Avatar name={learner.full_name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{learner.full_name}</span>
                    <span className="block truncate text-sm text-muted">
                      {[GRADE_LABELS[learner.grade_level] ?? learner.grade_level, learner.section, t('learners.code', { code: learner.learner_code }),
                        learner.status !== 'active' && STATUS_LABELS[learner.status]].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {i === active && <span aria-hidden="true" className="text-sm text-primary-dark">↵</span>}
                </li>
              ))}
            </ul>
          )}
          {items.length > 0 && result.total > items.length && (
            <p className="px-3 py-2 text-sm text-muted">{t('search.more', { count: result.total - items.length })}</p>
          )}
        </div>
      )}
    </div>
  )
}
