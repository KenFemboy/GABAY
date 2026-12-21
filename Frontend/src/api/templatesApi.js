import client from './client'

/** The signed-in person's own activity templates: { items: [{ id, title, description, skills }], limit }. */
export const listTemplates = () => client.get('/activity-templates')
/** data = { title, description, skills: [{ domain, skill }] } */
export const createTemplate = (data) => client.post('/activity-templates', data)
export const updateTemplate = (id, data) => client.patch(`/activity-templates/${id}`, data)
export const deleteTemplate = (id) => client.delete(`/activity-templates/${id}`)
