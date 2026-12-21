import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { createUser, listUsers, setOneTimePassword, updateUser } from '../../api/usersApi'
import { ALL_ROLES, ROLE_LABELS } from '../../auth/roles'
import useAuth from '../../auth/useAuth'
import Alert from '../../shared/components/Alert'
import StatusPill from '../../shared/components/StatusPill'
import useConfirm from '../../shared/hooks/useConfirm'
import useMediaQuery from '../../shared/hooks/useMediaQuery'
import { cardClass, inputClass, primaryButtonClass, secondaryButtonClass } from '../../shared/forms/styles'
import useT from '../../shared/i18n/useT'
import { getErrorMessage } from '../../shared/utils/apiError'
import { accountState, lastSignIn } from './lastSignIn'
import OneTimePassword from './OneTimePassword'
import UserForm from './UserForm'

const STATES = ['active', 'waiting', 'inactive']
const PILL = { active: 'done', waiting: 'check', inactive: 'not_started' }
/** One school's staff fits in one request (the server allows at most 200). */
const LIMIT = 200

/** The server knows active and inactive; "waiting" is an active account nobody has signed in to. */
const toParams = ({ search, role, status }) => ({
  ...(search && { search }),
  ...(role && { role }),
  ...(status && { status: status === 'waiting' ? 'active' : status }),
  limit: LIMIT,
})

export default function UsersPage() {
  const { t, lang } = useT()
  const locale = lang === 'fil' ? 'fil-PH' : 'en-PH'
  const { user: currentUser } = useAuth()
  const [searchParams] = useSearchParams()
  const [filters, setFilters] = useState(() => ({
    search: searchParams.get('search') ?? '',
    role: ALL_ROLES.includes(searchParams.get('role')) ? searchParams.get('role') : '',
    status: STATES.includes(searchParams.get('status')) ? searchParams.get('status') : '',
  }))
  const [items, setItems] = useState([])
  const [loadState, setLoadState] = useState({ loading: true, error: null })
  const [editing, setEditing] = useState(null) // null | 'new' | user object
  const [message, setMessage] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [oneTime, setOneTime] = useState(null) // { name, password }: shown once
  const [confirm, confirmDialog] = useConfirm()
  const openedBy = useRef(null)
  const panelOpen = editing !== null || oneTime !== null
  // On small screens, and beside the open panel, everything about a person goes under their name.
  const roomy = useMediaQuery('(min-width: 1024px)') && !panelOpen

  useEffect(() => {
    let active = true
    const timer = setTimeout(() => {
      listUsers(toParams(filters))
        .then(({ data }) => {
          if (!active) return
          setItems(filters.status ? data.items.filter((u) => accountState(u) === filters.status) : data.items)
          setLoadState({ loading: false, error: null })
        })
        .catch((err) => {
          if (active) setLoadState({ loading: false, error: getErrorMessage(err) })
        })
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [filters, reloadKey])

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])
  const setFilter = (field) => (e) => setFilters((f) => ({ ...f, [field]: e.target.value }))

  const open = (what, e) => {
    openedBy.current = e.currentTarget
    setMessage(null)
    setOneTime(null)
    setEditing(what)
  }
  const close = () => {
    setEditing(null)
    openedBy.current?.focus()
  }

  const handleCreate = async (payload) => {
    const { data: created } = await createUser(payload)
    reload()
    if (created.one_time_password) {
      setEditing(null)
      setOneTime({ name: created.name, password: created.one_time_password })
      return
    }
    close()
    setMessage(t('users.created', { name: created.name }))
  }

  const handleNewPassword = async () => {
    const person = editing
    const ok = await confirm({
      title: t('users.oneTime.confirmTitle', { name: person.name }),
      message: t('users.oneTime.confirm'),
      confirmLabel: t('users.oneTime.make'),
    })
    if (!ok) return
    try {
      const { data } = await setOneTimePassword(person.id)
      setEditing(null)
      setOneTime({ name: data.user.name, password: data.one_time_password })
      reload()
    } catch (err) {
      setMessage(null)
      setLoadState((s) => ({ ...s, error: getErrorMessage(err) }))
    }
  }

  const doneWithPassword = () => {
    setMessage(t('users.oneTime.given', { name: oneTime.name }))
    setOneTime(null)
    openedBy.current?.focus()
  }

  const handleUpdate = async (payload) => {
    const { data: updated } = await updateUser(editing.id, payload)
    close()
    setMessage(t('users.saved', { name: updated.name }))
    reload()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-ink">{t('nav.users')}</h1>
          <p className="mt-1 text-muted">{t('users.intro')}</p>
        </div>
        <button className={editing === null ? primaryButtonClass : secondaryButtonClass} onClick={(e) => open('new', e)} type="button">{t('users.add')}</button>
      </div>

      <div aria-live="polite">{message && <Alert tone="success">{message}</Alert>}</div>

      {confirmDialog}
      <div className={`grid items-start gap-6 ${panelOpen ? 'lg:grid-cols-[minmax(0,1fr)_22rem]' : ''}`}>
        {oneTime && <OneTimePassword name={oneTime.name} onDone={doneWithPassword} password={oneTime.password} />}
        {editing !== null && (
          <UserPanel key={editing === 'new' ? 'new' : editing.id} title={editing === 'new' ? t('users.new') : t('users.edit', { name: editing.name })}>
            <UserForm
              isSelf={editing !== 'new' && editing.id === currentUser.id}
              onCancel={close}
              onNewPassword={handleNewPassword}
              onSubmit={editing === 'new' ? handleCreate : handleUpdate}
              user={editing === 'new' ? undefined : editing}
            />
          </UserPanel>
        )}

        <section aria-label={t('nav.users')} className={`${cardClass} min-w-0 lg:order-1`}>
          <div className="flex flex-wrap gap-3 border-b border-line p-4">
            <input aria-label={t('users.search')} className={`${inputClass} min-w-0 flex-[2_1_14rem]`} onChange={setFilter('search')} placeholder={t('users.searchHint')} type="search" value={filters.search} />
            <select aria-label={t('users.role')} className={`${inputClass} w-auto! flex-[1_1_10rem]`} onChange={setFilter('role')} value={filters.role}>
              <option value="">{t('users.anyRole')}</option>
              {ALL_ROLES.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
            </select>
            <select aria-label={t('users.status')} className={`${inputClass} w-auto! flex-[1_1_10rem]`} onChange={setFilter('status')} value={filters.status}>
              <option value="">{t('users.anyStatus')}</option>
              {STATES.map((s) => <option key={s} value={s}>{t(s === 'waiting' ? 'users.waitingOption' : `users.status.${s}`)}</option>)}
            </select>
          </div>

          {loadState.error && <div className="p-4"><Alert>{loadState.error}</Alert></div>}

          <div className="relative overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-sm text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium" scope="col">{t('users.name')}</th>
                  {roomy && ['role', 'status', 'lastSignIn'].map((k) => <th className="px-4 py-3 font-medium" key={k} scope="col">{t(`users.${k}`)}</th>)}
                  <th className="px-4 py-3" scope="col"><span className="sr-only">{t('users.actions')}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-soft border-t border-line-soft">
                {items.length === 0 && !loadState.error && (
                  <tr><td className="px-4 py-6 text-center text-muted" colSpan={roomy ? 5 : 2}>{t(loadState.loading ? 'users.loading' : 'users.none')}</td></tr>
                )}
                {items.map((u) => {
                  const state = accountState(u)
                  const when = lastSignIn(u.last_login_at, t, locale)
                  const pill = <StatusPill label={t(`users.status.${state}`)} variant={PILL[state]} />
                  const role = ROLE_LABELS[u.role] ?? u.role
                  return (
                    <tr className={editing?.id === u.id ? 'bg-primary-wash' : ''} key={u.id}>
                      <td className="px-4 py-3">
                        <span className="block font-medium text-ink">
                          {u.name}{u.id === currentUser.id && <span className="ml-2 text-sm font-normal text-muted">{t('users.you')}</span>}
                        </span>
                        <span className="block text-sm text-muted wrap-anywhere">{u.email}</span>
                        {u.must_change_password && u.status === 'active' && <span className="block text-sm text-amber-text">{t('users.oneTime.pending')}</span>}
                        {!roomy && (
                          <>
                            <span className="block text-sm text-body2">{role}</span>
                            <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">{pill} {t('users.lastSignInShort', { when })}</span>
                          </>
                        )}
                      </td>
                      {roomy && (
                        <>
                          <td className="px-4 py-3 text-body2">{role}</td>
                          <td className="px-4 py-3">{pill}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-body2" title={u.last_login_at ? new Date(u.last_login_at).toLocaleString(locale) : undefined}>{when}</td>
                        </>
                      )}
                      <td className="px-4 py-3 text-right">
                        <button aria-label={t('users.edit', { name: u.name })} className={`${secondaryButtonClass} px-3! text-sm`} onClick={(e) => open(u, e)} type="button">{t('users.editButton')}</button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p aria-live="polite" className="border-t border-line px-4 py-3 text-sm text-muted">{t('users.count', { count: items.length })}</p>
        </section>
      </div>
    </div>
  )
}

/** Beside the list on wide screens, above it on small ones. Focus moves here when it opens. */
function UserPanel({ title, children }) {
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [])
  return (
    <section aria-labelledby="user-panel-title" className={`${cardClass} p-5 lg:order-2`}>
      <h2 className="mb-4 text-lg font-semibold text-ink focus:outline-none" id="user-panel-title" ref={heading} tabIndex={-1}>{title}</h2>
      {children}
    </section>
  )
}
