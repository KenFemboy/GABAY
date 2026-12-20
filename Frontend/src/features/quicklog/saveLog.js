import { addLink, confirmLink, createEntry, getEntry, listEntries, updateEntry } from '../../api/ilawApi'
import { createProgress, listProgress } from '../../api/progressApi'

const same = (a, b) => (a ?? '').replace(/\s+/g, ' ').trim().toLowerCase() === (b ?? '').replace(/\s+/g, ' ').trim().toLowerCase()

/** The activity an earlier try may have saved before the connection dropped. */
async function findAttempt(learnerId, attempt) {
  const { data } = await listEntries(learnerId, { from: attempt.activity_date, to: attempt.activity_date, limit: 50 })
  return data.items.find((e) => same(e.title, attempt.title) && same(e.description, attempt.description)) ?? null
}

/**
 * Save one weekly log: ONE activity, a confirmed link to every ticked goal and one progress
 * record per goal. These are separate requests, so a lost connection can stop it halfway.
 * `saving` ({ entryId, attempt, done }) says how far an earlier try got and `onStep` reports each
 * step; kept in the draft, "Try again" continues there and never saves anything twice.
 *
 * entry: fields of POST /ilaw. goals: [{ id, measured }] (measured = value fields of POST /progress).
 * A rejected goal throws the API error with `goalId` set.
 */
export default async function saveLog(learnerId, { entry, note, goals }, saving, onStep) {
  let saved = null
  let resumed = false

  if (saving.entryId) saved = await getEntry(saving.entryId).then((r) => r.data, (err) => {
    if (err?.response?.status === 404) return null // deleted meanwhile: log it again
    throw err
  })
  else if (saving.attempt) saved = await findAttempt(learnerId, saving.attempt)

  if (saved) {
    resumed = true
    if (Object.entries(entry).some(([key, value]) => (saved[key] ?? null) !== (value ?? null))) {
      saved = (await updateEntry(saved.id, entry)).data
    }
  } else {
    onStep({ entryId: null, attempt: entry, done: [] })
    try {
      saved = (await createEntry(learnerId, entry)).data
    } catch (err) {
      if (err?.response) onStep({ entryId: null, attempt: null, done: [] }) // refused, so surely not saved
      throw err
    }
  }

  // The server knows which goals an earlier try already recorded.
  let done = []
  if (resumed) {
    const { data } = await listProgress(learnerId, { from: entry.activity_date, to: entry.activity_date })
    done = data.items.filter((r) => r.ilaw_entry_id === saved.id && r.iep_goal_id).map((r) => r.iep_goal_id)
  }
  onStep({ entryId: saved.id, attempt: null, done })

  for (const goal of goals) {
    try {
      const link = saved.alignments.find((a) => a.iep_goal_id === goal.id)
      if (!link) await addLink(saved.id, goal.id)
      else if (link.status !== 'confirmed') await confirmLink(link.id)
      if (!done.includes(goal.id)) {
        await createProgress(learnerId, {
          evidence_type: 'probe', iep_goal_id: goal.id, ilaw_entry_id: saved.id,
          recorded_on: entry.activity_date, note: note || null, ...goal.measured,
        })
        done = [...done, goal.id]
        onStep({ entryId: saved.id, attempt: null, done })
      }
    } catch (err) {
      err.goalId = goal.id
      throw err
    }
  }
}
