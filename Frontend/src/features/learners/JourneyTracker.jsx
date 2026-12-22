import { useEffect, useState } from 'react'

import { getJourney } from '../../api/homeApi'
import StepTracker from '../../shared/components/StepTracker'
import useT from '../../shared/i18n/useT'
import { LEARNER_TABS_ID } from './constants'

/** Brings the learner's tabs into view: they sit below the tracker, often below the fold. */
function showTabs() {
  const tabs = document.getElementById(LEARNER_TABS_ID)
  if (!tabs) return
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  tabs.scrollIntoView?.({ behavior: still ? 'auto' : 'smooth', block: 'start' })
  tabs.focus({ preventScroll: true })
}

/** Report -> Findings -> Goals -> IEP -> Tracking for one learner. Reloads when reloadKey changes. */
export default function JourneyTracker({ learnerId, reloadKey }) {
  const { t } = useT()
  const [journey, setJourney] = useState(null)

  useEffect(() => {
    let active = true
    getJourney(learnerId)
      .then(({ data }) => { if (active) setJourney(data) })
      .catch(() => { if (active) setJourney(null) }) // the tracker is a guide; the page still works without it
    return () => { active = false }
  }, [learnerId, reloadKey])

  if (!journey) return null
  const base = `/learners/${learnerId}`
  const linkFor = (key) => ({
    report: `${base}?tab=assessments`,
    findings: `${base}?tab=assessments`,
    goals: `${base}/goals`,
    iep: `${base}?tab=iep`,
    tracking: `${base}?tab=progress`,
  })[key]
  // Only the signed-in user's own next step gets a button (the server decides by role).
  const next = journey.next_action
  const action = next ? { to: next.to, label: t(`learners.next.${next.key}`) } : null
  // A tab of this page: switch to it, then show it (the address alone may not change anything visible).
  const onFollow = (to) => {
    if (to.startsWith(`${base}?tab=`)) window.requestAnimationFrame(showTabs)
  }
  return <StepTracker action={action} current={journey.current} linkFor={linkFor} onFollow={onFollow} steps={journey.steps} />
}
