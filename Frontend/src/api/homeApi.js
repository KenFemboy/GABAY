import client from './client'

/** Role-specific to-do cards (Stage 16). */
export const getHome = () => client.get('/home')
/** The learner's 5-step journey: Report -> Findings -> Goals -> IEP -> Tracking. */
export const getJourney = (learnerId) => client.get(`/learners/${learnerId}/journey`)
