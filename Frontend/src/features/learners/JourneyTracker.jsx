import { useEffect, useState } from 'react'

import { getJourney } from '../../api/homeApi'
import StepTracker from '../../shared/components/StepTracker'

/** Report -> Findings -> Goals -> IEP -> Tracking for one learner. Reloads when reloadKey changes. */
export default function JourneyTracker({ learnerId, reloadKey }) {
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
  return <StepTracker current={journey.current} linkFor={linkFor} steps={journey.steps} />
}
