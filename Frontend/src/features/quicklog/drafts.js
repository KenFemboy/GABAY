import { draftKeys, removeDraft } from '../../shared/utils/localDraft'

// One draft per teacher and learner, so another account on the same phone never sees it.
const prefix = (userId) => `gabay.quicklog.${userId}.`

export const draftKey = (userId, learnerId) => `${prefix(userId)}${learnerId}`

/** Ids of the learners this user has an unsaved log for, on this device. */
export const waitingDrafts = (userId) => draftKeys(prefix(userId)).map((key) => Number(key.slice(prefix(userId).length)))

/** Removes every unsaved log of this user on this device (sign-out on a shared phone). */
export const deleteDrafts = (userId) => draftKeys(prefix(userId)).forEach(removeDraft)
