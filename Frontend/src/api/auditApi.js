import client from './client'

/** params: { from?, to?, actor?, category?, action?, learner_id?, entity_type?, entity_id?, q?, offset?, limit? } */
export const listAudit = (params) => client.get('/audit', { params })
export const getAuditOptions = () => client.get('/audit/options')
/** Same filters as listAudit; returns a Blob (the export itself is audit-logged). */
export const exportAuditCsv = (params) => client.get('/audit/export.csv', { params, responseType: 'blob' })
/** History of one record, for anyone who can see it. */
export const getRecordHistory = (entityType, entityId, params) =>
  client.get('/audit/history', { params: { entity_type: entityType, entity_id: entityId, ...params } })
