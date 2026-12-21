import client from './client'

/** The bell (missing features, phase 4): newest first, with the unread count. */
export const getNotifications = (params = {}) => client.get('/notifications', { params })
/** `{ ids: [...] }` or `{ all: true }`; answers `{ unread }`. */
export const markNotificationsRead = (body) => client.post('/notifications/read', body)
