const API_BASE = String(import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

async function request(path, options = {}) {
  const method = String(options.method || 'GET').toUpperCase()
  const headers = { ...(options.headers || {}) }
  if (options.body !== undefined && !headers['Content-Type']) headers['Content-Type'] = 'application/json'
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && path !== '/api/auth/login') {
    const csrfToken = window.sessionStorage.getItem('transmission_csrf_token') || ''
    if (csrfToken) headers['X-CSRF-Token'] = csrfToken
  }
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    method,
    headers
  })
  const payload = await response.json().catch(() => ({ ok: false, error: 'invalid_json_response' }))
  if (!response.ok || payload.ok === false) {
    const error = new Error(payload.message || payload.error || `HTTP ${response.status}`)
    error.status = response.status
    error.payload = payload
    if (response.status === 401 && path !== '/api/auth/login') window.dispatchEvent(new window.CustomEvent('transmission-auth-expired'))
    throw error
  }
  return payload
}

export const apiBase = API_BASE
export const getDemoAccounts = () => request('/api/auth/demo-accounts')
export const login = (body) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(body) })
export const getCurrentUser = () => request('/api/auth/me')
export const logout = () => request('/api/auth/logout', { method: 'POST', body: JSON.stringify({}) })
export const changePassword = (body) => request('/api/auth/change-password', { method: 'POST', body: JSON.stringify(body) })
export const getHealth = () => request('/api/health')
export const getEvaluation = () => request('/api/evaluation')
export const getModelCard = () => request('/api/ai/model-card')
export const getReasoningState = () => request('/api/ai/reasoning')
export const runImageInference = (body) => request('/api/ai/infer', { method: 'POST', body: JSON.stringify(body) })
export const submitReviewDecision = (body) => request('/api/review/decision', { method: 'POST', body: JSON.stringify(body) })

export const getLifecycleOverview = () => request('/api/lifecycle/overview')
export const getDataCatalog = () => request('/api/lifecycle/data-catalog')
export const getDatasetSamples = () => request('/api/lifecycle/dataset-samples')
export const getPublicEvaluation = () => request('/api/lifecycle/public-evaluation')
export const getEvidenceDataset = () => request('/api/lifecycle/evidence')
export const getDatasetVersions = () => request('/api/lifecycle/datasets')
export const createDatasetVersion = (body) => request('/api/lifecycle/datasets', { method: 'POST', body: JSON.stringify(body) })
export const getAnnotationJobs = () => request('/api/lifecycle/annotations')
export const createAnnotationJob = (body) => request('/api/lifecycle/annotations', { method: 'POST', body: JSON.stringify(body) })
export const advanceAnnotationJob = (id, body = {}) => request(`/api/lifecycle/annotations/${encodeURIComponent(id)}/advance`, { method: 'POST', body: JSON.stringify(body) })
export const getTrainingJobs = () => request('/api/lifecycle/training')
export const createTrainingJob = (body) => request('/api/lifecycle/training', { method: 'POST', body: JSON.stringify(body) })
export const trainingJobAction = (id, body) => request(`/api/lifecycle/training/${encodeURIComponent(id)}/action`, { method: 'POST', body: JSON.stringify(body) })
export const getExperiments = () => request('/api/lifecycle/experiments')
export const getBadCases = () => request('/api/lifecycle/bad-cases')
export const reflowBadCase = (id, body = {}) => request(`/api/lifecycle/bad-cases/${encodeURIComponent(id)}/reflow`, { method: 'POST', body: JSON.stringify(body) })
export const getModelRegistry = () => request('/api/lifecycle/models')
export const runModelAcceptance = (id) => request(`/api/lifecycle/models/${encodeURIComponent(id)}/acceptance`, { method: 'POST', body: JSON.stringify({}) })
export const promoteModel = (id, body) => request(`/api/lifecycle/models/${encodeURIComponent(id)}/promote`, { method: 'POST', body: JSON.stringify(body) })
export const getIntegrations = () => request('/api/lifecycle/integrations')
export const testIntegration = (id) => request(`/api/lifecycle/integrations/${encodeURIComponent(id)}/test`, { method: 'POST', body: JSON.stringify({}) })
export const exportFiftyOneManifest = () => request('/api/lifecycle/export/fiftyone')
export const exportDvcManifest = () => request('/api/lifecycle/export/dvc')

export const getMaterials = (params = {}) => {
  const query = new window.URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value))
  })
  return request(`/api/materials${query.toString() ? `?${query}` : ''}`)
}
export const getMaterial = (id) => request(`/api/materials/${encodeURIComponent(id)}`)
export const getMaterialBySample = (sampleId) => request(`/api/materials/by-sample/${encodeURIComponent(sampleId)}`)
export const importMaterial = (body) => request('/api/materials/import', { method: 'POST', body: JSON.stringify(body) })
export const resetMaterialLibrary = (body = {}) => request('/api/materials/reset-workspace', { method: 'POST', body: JSON.stringify(body) })
export const resolveAssetUrl = (value) => {
  const raw = String(value || '')
  if (!raw) return ''
  if (/^(data:|blob:|https?:\/\/)/i.test(raw)) return raw
  return `${API_BASE}${raw.startsWith('/') ? raw : `/${raw}`}`
}
