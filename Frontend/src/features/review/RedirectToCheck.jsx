import { Navigate, useParams } from 'react-router-dom'

/** Old links (/review, /analysis) now open the one review screen. */
export default function RedirectToCheck() {
  const { learnerId, assessmentId } = useParams()
  return <Navigate replace to={`/learners/${learnerId}/assessments/${assessmentId}/check`} />
}
