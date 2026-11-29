import { ROLES } from '../../auth/roles'

export const ANALYTICS_ROLES = [ROLES.SNED_COORDINATOR, ROLES.SCHOOL_HEAD, ROLES.TEACHER]

/* Reserved status palette (never series colours); always shown with icon + label. */
export const GOAL_STATUS = {
  below_aim: { label: 'Below aim line', icon: '!', color: '#dc3c3d' },
  no_recent_data: { label: 'No recent data', icon: '⏱', color: '#fbb315' },
  no_data: { label: 'No data yet', icon: '○', color: '#f18a59' },
  no_baseline: { label: 'No numeric baseline', icon: '?', color: '#9c9c9c' },
  not_started: { label: 'Just started', icon: '·', color: '#c2c2c2' },
  on_track: { label: 'On track', icon: '↗', color: '#0aac23' },
  met: { label: 'Target met', icon: '✓', color: '#0aac23' },
}

/* Domain bars group statuses so the same colour never sits next to itself. */
export const STATUS_GROUPS = [
  { key: 'good', label: 'Met or on track', icon: '✓', color: '#0aac23', statuses: ['met', 'on_track'] },
  { key: 'below_aim', label: 'Below aim line', icon: '!', color: '#dc3c3d', statuses: ['below_aim'] },
  { key: 'no_recent_data', label: 'No recent data', icon: '⏱', color: '#fbb315', statuses: ['no_recent_data'] },
  { key: 'no_data', label: 'No data yet', icon: '○', color: '#f18a59', statuses: ['no_data'] },
  { key: 'other', label: 'No baseline / just started', icon: '?', color: '#9c9c9c', statuses: ['no_baseline', 'not_started'] },
]

export const GRADE_LABEL = (g) => (g === 'K' ? 'Kindergarten' : g === 'NG' ? 'Non-graded' : `Grade ${g}`)
