import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'

const root = resolve(import.meta.dirname, '..')
const port = 3200 + (process.pid % 500)
const base = `http://127.0.0.1:${port}`

const reviewCanvas = await readFile(resolve(root, 'frontend/src/components/ReviewCanvas.vue'), 'utf8')
for (const term of ['原始图像','红外伪彩','细节增强','低照度增强','夜间场景模拟','自定义问题','异常现象与风险原因','建议处置']) {
  if (!reviewCanvas.includes(term)) throw new Error(`review capability missing: ${term}`)
}
if (reviewCanvas.includes('store.selectSystemImage(samples[mode])')) throw new Error('view mode must preserve current material')
const aiCenter = await readFile(resolve(root, 'frontend/src/views/AICenter.vue'), 'utf8')
if (!aiCenter.includes('materialId: material?.id') || !aiCenter.includes('getMaterialBySample')) throw new Error('material context restore missing')
const review = await readFile(resolve(root, 'frontend/src/views/Review.vue'), 'utf8')
if (!review.includes('uploadModality') || !review.includes('getMaterial(materialId)')) throw new Error('upload modality or route restore missing')
const constants = await readFile(resolve(root, 'frontend/src/utils/constants.js'), 'utf8')
if (!constants.includes('DL/T 1482—2023') || !constants.includes('DL/T 2697—2023')) throw new Error('operation/data standards missing')
const authStore = await readFile(resolve(root, 'frontend/src/stores/authStore.js'), 'utf8')
if (!authStore.includes('transmission_csrf_token') || !authStore.includes('getCurrentUser')) throw new Error('frontend auth store missing')

const demoConfig = JSON.parse(await readFile(resolve(root, 'config/demo-accounts.json'), 'utf8'))
const credentials = Object.fromEntries((demoConfig.accounts || []).map((item) => [item.username, demoConfig.commonPassword]))
for (const name of ['teamlead', 'manager', 'aiadmin', 'auditor']) if (!credentials[name]) throw new Error(`missing fixed demo credential: ${name}`)

const api = spawn(process.execPath, ['backend/server.js'], {
  cwd: root,
  stdio: ['ignore','pipe','pipe'],
  env: { ...process.env, PORT: String(port), TRANSMISSION_PLATFORM_EPHEMERAL: '1', CORS_ALLOWED_ORIGINS: 'http://localhost:5173' }
})
let err = ''
api.stderr.on('data', d => { err += String(d) })

const delay = ms => new Promise(r => setTimeout(r, ms))
async function waitHealth(){
  for(let i=0;i<200;i++){
    try { const r=await fetch(`${base}/api/health`); if(r.ok) return r.json() } catch {}
    await delay(120)
  }
  throw new Error(`api start failed: ${err}`)
}
async function raw(path, options = {}) {
  const response = await fetch(`${base}${path}`, options)
  let body = {}
  try { body = await response.json() } catch {}
  return { response, body }
}
async function login(username) {
  const result = await raw('/api/auth/login', {
    method: 'POST', headers: { 'Content-Type':'application/json', Origin:'http://localhost:5173' },
    body: JSON.stringify({ username, password: credentials[username] })
  })
  if (!result.response.ok || !result.body.csrfToken) throw new Error(`login failed: ${username}`)
  return {
    username,
    cookie: String(result.response.headers.get('set-cookie') || '').split(';')[0],
    csrf: result.body.csrfToken,
    user: result.body.user
  }
}
function client(session) {
  return async (path, options = {}) => {
    const method = String(options.method || 'GET').toUpperCase()
    const headers = { Origin:'http://localhost:5173', Cookie:session.cookie, ...(options.headers || {}) }
    if (['POST','PUT','PATCH','DELETE'].includes(method)) headers['X-CSRF-Token'] = session.csrf
    return raw(path, { ...options, method, headers })
  }
}
const post = body => ({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})

try{
  const health=await waitHealth()
  if(health.version!=='4.2.2' || health.system!=='输电巡检智能运营平台') throw new Error('health metadata mismatch')

  const publicAccounts = await raw('/api/auth/demo-accounts')
  if (!publicAccounts.response.ok || publicAccounts.body.commonPassword !== '123456' || publicAccounts.body.accounts?.length !== 5) throw new Error('public demo accounts unavailable')

  const unauth = await raw('/api/materials?limit=2')
  if (unauth.response.status !== 401) throw new Error('unauthenticated API must be rejected')

  const teamlead = await login('teamlead')
  const manager = await login('manager')
  const aiadmin = await login('aiadmin')
  const auditor = await login('auditor')
  if (teamlead.user.roleKey !== 'team_lead' || manager.user.roleKey !== 'operations_manager') throw new Error('role identity mismatch')
  const lead = client(teamlead)
  const mgr = client(manager)
  const ai = client(aiadmin)
  const auditClient = client(auditor)

  const materials=await lead('/api/materials?limit=10')
  if(!materials.response.ok || materials.body.total<137 || materials.body.storageMode!=='sqlite') throw new Error('material workspace unavailable')
  if(!materials.body.materials.some(x=>x.id==='SYS-VISIBLE-001')) throw new Error('standard material missing')
  const systemImage=await fetch(`${base}/system-images/insulator_damage.jpg`)
  if(!systemImage.ok || !String(systemImage.headers.get('content-type')).startsWith('image/')) throw new Error('system image route failed')
  const dataImage=await fetch(`${base}/data/power-inspection-evidence-v2/images/strong_dn_000.jpg`)
  if(!dataImage.ok || !String(dataImage.headers.get('content-type')).startsWith('image/')) throw new Error('data image route failed')

  const inference=await lead('/api/ai/infer',post({materialId:'EVID-strong_dn_000'}))
  if(!inference.response.ok || !inference.body.inference?.input?.sha256 || inference.body.inference?.datasetContext?.materialId!=='EVID-strong_dn_000') throw new Error('material inference failed')
  if(JSON.stringify(inference.body).includes('�')) throw new Error('encoding replacement character found')
  if(inference.body.inference.isProductionModel!==false) throw new Error('unaccepted model status incorrect')

  const evidence=await ai('/api/lifecycle/evidence')
  if(evidence.body.stats?.rawIndependentImages!==97 || evidence.body.stats?.totalBrowsableSamples!==133 || evidence.body.leakage?.status!=='PASS') throw new Error('evidence data mismatch')
  const experiments=await ai('/api/lifecycle/experiments')
  if(!experiments.body.experiments?.some(x=>x.id==='RUN-GRIDVISION-YOLO11N-002')) throw new Error('actual YOLO run missing')
  const models=await ai('/api/lifecycle/models')
  if((models.body.models||[]).length<4) throw new Error('model registry incomplete')
  const leadAiDenied = await lead('/api/lifecycle/models')
  if (leadAiDenied.response.status !== 403) throw new Error('team lead must not access AI model registry')

  const incomplete=await lead('/api/review/decision',post({decision:'CONFIRM_DEFECT',level:'一般',reason:'qa',annotations:[]}))
  if(incomplete.response.status!==400) throw new Error('incomplete annotation must be rejected')
  const highRiskDenied=await lead('/api/review/decision',post({decision:'CONFIRM_DEFECT',level:'严重',reason:'qa',annotations:[{issueType:'绝缘子破损',location:'中部',reason:'破损'}]}))
  if(highRiskDenied.response.status!==403) throw new Error('team lead high-risk review must be blocked')
  const complete=await mgr('/api/review/decision',post({decision:'CONFIRM_DEFECT',level:'严重',reason:'证据复核完成',annotations:[{id:'QA-1',issueType:'自定义问题',issueName:'伞裙边缘异常',location:'绝缘子串中部',reason:'局部轮廓不连续，需要现场核验。',action:'安排现场人工核验'}]}))
  if(!complete.response.ok || complete.body.review?.annotations?.length!==1) throw new Error('manager review failed')

  const gate=await mgr('/api/report/quality-gate',post({fix:true,reason:'补齐报告证据'}))
  if(gate.response.status!==409 || gate.body.report?.gates?.humanReview!==true) throw new Error('report gate preparation failed')
  const publish=await mgr('/api/report/publish',post({reason:'质量门禁通过后签发'}))
  if(!publish.response.ok || publish.body.report?.status!=='PUBLISHED') throw new Error('report publish failed')
  const order=await mgr('/api/workorders',post({taskId:'PI-QA-001',reason:'已确认问题进入处置'}))
  if(!order.response.ok || order.body.order?.status!=='DISPATCHED') throw new Error('workorder dispatch failed')

  for(const id of ['MODEL-GRIDVISION-RISK-1.0.0','MODEL-GRIDVISION-REGION-1.0.0','MODEL-GRIDVISION-YOLO-0.1.0']){
    const acceptance=await ai(`/api/lifecycle/models/${id}/acceptance`,post({}))
    if(acceptance.response.status!==409 || acceptance.body.acceptance?.pass!==false) throw new Error(`acceptance must block ${id}`)
  }

  const auditorCreate = await auditClient('/api/tasks', post({ line:'越权任务', reason:'qa' }))
  if (auditorCreate.response.status !== 403) throw new Error('auditor must be read-only')
  const auditRows = await auditClient('/api/audit')
  if (!auditRows.response.ok || !auditRows.body.audit?.some((row) => row.chainHash && row.previousHash)) throw new Error('tamper-evident audit chain missing')

  const dvc=await ai('/api/lifecycle/export/dvc')
  if(!dvc.response.ok || !dvc.body.dvcYaml || !dvc.body.paramsYaml) throw new Error('DVC export failed')
  console.log(`smoke passed: authenticated RBAC, CSRF, scoped data, inference, review gate, report, workorder, audit chain and model acceptance verified on port ${port}`)
} finally {
  api.kill('SIGTERM')
}
