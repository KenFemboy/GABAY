import StatusChip from '../../shared/components/StatusChip'
import { statusFor } from '../../shared/status'

/** Reading… / Needs your check / Done (Stage 16). A failed read shows as "Needs your check". */
export default function AssessmentStatusBadge({ status, ocrError = null }) {
  return <StatusChip status={statusFor(status, ocrError)} />
}
