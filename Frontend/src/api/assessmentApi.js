import client from './client'

export const listAssessments = (learnerId, params = {}) =>
  client.get('/assessments', { params: { learner_id: learnerId, ...params } })

export const createAssessment = (data) => client.post('/assessments', data)

export const getAssessment = (assessmentId) => client.get(`/assessments/${assessmentId}`)

const uploadOptions = (onProgress) => ({
  // Let the browser set the multipart boundary.
  headers: { 'Content-Type': 'multipart/form-data' },
  onUploadProgress: (event) => {
    if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100))
  },
})

/** Multipart upload; `onProgress` receives 0–100. */
export const uploadDocument = (assessmentId, file, onProgress) => {
  const form = new FormData()
  form.append('file', file)
  return client.post(`/assessments/${assessmentId}/document`, form, uploadOptions(onProgress))
}

/** 1-30 photos in page order; the backend joins them into one PDF. */
export const uploadPages = (assessmentId, files, onProgress) => {
  const form = new FormData()
  files.forEach((file) => form.append('files', file))
  return client.post(`/assessments/${assessmentId}/pages`, form, uploadOptions(onProgress))
}

/** Returns { url, expires_in }: a short-lived signed URL, fetched fresh each time. */
export const getDocumentUrl = (assessmentId, { download = false } = {}) =>
  client.get(`/assessments/${assessmentId}/document`, { params: { download } })

/** Manual status change; allowed targets are in the assessment's `next_statuses`. */
export const updateAssessmentStatus = (assessmentId, status) =>
  client.patch(`/assessments/${assessmentId}/status`, { status })

/** Queue OCR (or reprocess). Returns 202 with the assessment in `processing`. */
export const processAssessment = (assessmentId) => client.post(`/assessments/${assessmentId}/process`)

/** { job, pages, summary } */
export const getOcr = (assessmentId) => client.get(`/assessments/${assessmentId}/ocr`)

/** `reviewedText = null` reverts the page to the raw OCR text. */
export const updateOcrPage = (assessmentId, pageNumber, reviewedText) =>
  client.put(`/assessments/${assessmentId}/ocr/pages/${pageNumber}`, { reviewed_text: reviewedText })

export const deleteDocument = (assessmentId) => client.delete(`/assessments/${assessmentId}/document`)
