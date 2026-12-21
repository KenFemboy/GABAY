import client from './client'

/** School-wide settings: { goal_review_second_person }. Everyone may read; only the Administrator changes them. */
export const getAppSettings = () => client.get('/settings')
export const updateAppSettings = (changes) => client.patch('/settings', changes)
