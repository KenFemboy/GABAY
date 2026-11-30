import client from './client'

/** { items, current, is_set_up } — readable by every signed-in user. */
export const listSchoolYears = () => client.get('/school-years')
export const createSchoolYear = (data) => client.post('/school-years', data)
export const updateSchoolYear = (id, data) => client.patch(`/school-years/${id}`, data)
export const makeCurrentSchoolYear = (id) => client.post(`/school-years/${id}/make-current`)
/** Rollover into school year `id`: preview, then run (Admin or SNED Coordinator). */
export const previewRollover = (id) => client.get(`/school-years/${id}/rollover`)
export const runRollover = (id, data) => client.post(`/school-years/${id}/rollover`, data)
/** System health checks (Admin). */
export const getSystemHealth = () => client.get('/admin/health')
