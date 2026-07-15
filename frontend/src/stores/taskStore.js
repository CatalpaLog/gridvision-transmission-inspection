import { defineStore } from 'pinia'
import {
  aiThresholdPolicies,
  assetLedger,
  dataSecurityRules,
  defectLevelMatrix,
  defectStandardBasis,
  droneFleet,
  fusionRules,
  materialSeed,
  modelModalities,
  noFlyZones,
  responsibilityBoundaries,
  routeInspectionModes,
  routeWaypointsSeed,
  sampleGovernanceRules,
  scenarioApps,
  weatherPreset,
  workflowSeed
} from '../utils/constants.js'
import { fileType, nextTowerNumber, nowText } from '../utils/format.js'
import { getEvaluation, getHealth, getPublicEvaluation, importMaterial, runImageInference, submitReviewDecision as submitReviewDecisionApi } from '../services/api.js'

const clone = (value) => JSON.parse(JSON.stringify(value))
const defaultReviewBox = { id: 'BOX-PENDING-001', x: 45.3, y: 46.7, w: 4.7, h: 6.8, label: '待推理区域', source: '待推理', confidence: null, humanIssueType: '', customIssueType: '', issueLocation: '', issueReason: '', recommendedAction: '', annotationComplete: false }
const defaultRuleRisk = { score: 72, level: '高', reasons: ['资产服役15年', '同部位历史缺陷6次', '雷暴区与施工交叉区'] }
const createInferenceSession = () => ({
  image: { name: 'insulator_damage.jpg', url: '/system-images/insulator_damage.jpg', sampleKey: 'insulator_damage.jpg', datasetSampleId: '', materialId: 'SYS-VISIBLE-001', modality: '可见光', source: '标准素材｜已入库' },
  status: 'idle',
  error: '',
  modelOutput: null,
  ruleRisk: clone(defaultRuleRisk),
  lastRunAt: ''
})
const normalizeReviewBoxes = (task = {}) => {
  const fromList = task.reviewBoxes || task.business?.review?.reviewBoxes
  const fromSingle = task.reviewBox || task.business?.review?.reviewBox || defaultReviewBox
  const list = Array.isArray(fromList) && fromList.length ? fromList : [fromSingle]
  return clone(list.map((box, index) => ({
    ...defaultReviewBox,
    ...box,
    id: box.id || `BOX-${index + 1}`,
    label: box.label || (box.source === 'AI识别' ? 'AI框定 绝缘子破损' : '人工框定 绝缘子破损'),
    source: box.source || (index === 0 ? 'AI识别' : '人工框定'),
    confidence: box.confidence === null || box.confidence === undefined ? null : Number(box.confidence),
    humanIssueType: box.humanIssueType || '',
    customIssueType: box.customIssueType || '',
    issueLocation: box.issueLocation || '',
    issueReason: box.issueReason || '',
    recommendedAction: box.recommendedAction || '',
    annotationComplete: Boolean(box.annotationComplete || (box.humanIssueType && box.issueLocation && box.issueReason)),
    createdAt: box.createdAt || nowText()
  })))
}
const relinkWaypoints = (points = []) => {
  const normalized = points.map((point, index) => ({ ...point, sequence: index + 1 }))
  const total = normalized.length
  return normalized.map((point, index) => ({
    ...point,
    prevWaypointId: total > 1 ? normalized[(index - 1 + total) % total]?.id || '' : '',
    nextWaypointId: total > 1 ? normalized[(index + 1) % total]?.id || '' : '',
    linkStatus: total > 2 ? '已接入闭环连续航线' : index === 0 ? '起点已连线' : '与上一航点已连线'
  }))
}
const moveWaypointBeforeTarget = (points = [], fromId, toId) => {
  if (!fromId || !toId || fromId === toId) return relinkWaypoints(points)
  const cloned = clone(points)
  const fromIndex = cloned.findIndex((point) => point.id === fromId)
  if (fromIndex < 0) return relinkWaypoints(cloned)
  const [moving] = cloned.splice(fromIndex, 1)
  const targetIndex = cloned.findIndex((point) => point.id === toId)
  if (targetIndex < 0) {
    cloned.splice(fromIndex, 0, moving)
    return relinkWaypoints(cloned)
  }
  cloned.splice(targetIndex, 0, moving)
  return relinkWaypoints(cloned)
}
const segmentDistance = (point, start, end) => {
  const vx = end.x - start.x
  const vy = end.y - start.y
  const wx = point.x - start.x
  const wy = point.y - start.y
  const len2 = vx * vx + vy * vy
  const t = len2 ? Math.max(0, Math.min(1, (wx * vx + wy * vy) / len2)) : 0
  const px = start.x + t * vx
  const py = start.y + t * vy
  return (point.x - px) ** 2 + (point.y - py) ** 2
}
const nearestSegmentInsertIndex = (points = [], x, y) => {
  if (points.length < 2) return points.length
  let bestIndex = points.length
  let bestDistance = Number.POSITIVE_INFINITY
  points.slice(0, -1).forEach((point, index) => {
    const dist = segmentDistance({ x, y }, point, points[index + 1])
    if (dist < bestDistance) {
      bestDistance = dist
      bestIndex = index + 1
    }
  })
  return bestIndex
}
const DRAFT_SCHEMA_VERSION = 2

const taskBaseFields = [
  'id', 'line', 'range', 'drone', 'team', 'priority', 'step', 'risk', 'sla', 'createdAt', 'status'
]

const businessFromTask = (task = {}) => ({
  waypoints: relinkWaypoints(clone(task.routeWaypoints || task.business?.waypoints || routeWaypointsSeed)),
  materials: clone(task.materialQueue || task.business?.materials || materialSeed),
  review: {
    decision: task.reviewDecision || task.business?.review?.decision || '待复核',
    defectLevel: task.defectLevel || task.business?.review?.defectLevel || '未定级',
    defectSla: task.defectSla || task.business?.review?.defectSla || '待定级',
    gradeHistory: clone(task.gradeHistory || task.business?.review?.gradeHistory || []),
    reviewBoxes: normalizeReviewBoxes(task),
    selectedReviewBoxId: task.selectedReviewBoxId || task.business?.review?.selectedReviewBoxId || normalizeReviewBoxes(task)[0]?.id,
    reviewBox: clone(task.reviewBox || task.business?.review?.reviewBox || normalizeReviewBoxes(task)[0] || defaultReviewBox),
    samples: clone(task.samples || task.business?.review?.samples || [])
  },
  report: {
    fixed: Boolean(task.reportFixed ?? task.business?.report?.fixed),
    published: Boolean(task.reportPublished ?? task.business?.report?.published)
  },
  workorder: {
    created: Boolean(task.workorderCreated ?? task.business?.workorder?.created),
    status: task.workorderStatus || task.business?.workorder?.status || '待派单',
    closed: Boolean(task.mobileClosed ?? task.business?.workorder?.closed),
    safetyConfirmed: Boolean(task.safetyConfirmed ?? task.business?.workorder?.safetyConfirmed),
    network: task.workorderNetwork || task.business?.workorder?.network || '在线',
    gpsVerified: Boolean(task.onsiteGpsVerified ?? task.business?.workorder?.gpsVerified),
    eSignature: task.eSignature || task.business?.workorder?.eSignature || '',
    no: task.workorderNo || task.business?.workorder?.no || `WO-${task.id || 'TASK'}-01`,
    assignee: task.workorderAssignee || task.business?.workorder?.assignee || '未派发',
    logs: clone(task.workorderLogs || task.business?.workorder?.logs || []),
    photos: clone(task.rectificationPhotos || task.business?.workorder?.photos || []),
    offlineRecords: clone(task.offlineRecords || task.business?.workorder?.offlineRecords || []),
    offlineConflicts: clone(task.offlineConflicts || task.business?.workorder?.offlineConflicts || [])
  },
  knowledge: {
    action: task.knowledgeAction || task.business?.knowledge?.action || '请选择标准、方案、案例或样本动作',
    modelIterationNotes: clone(task.modelIterationNotes || task.business?.knowledge?.modelIterationNotes || [])
  },
  routeVersion: Number(task.routeVersion || task.business?.routeVersion || 1),
  uploadedBatch: Number(task.uploadedBatch || task.business?.uploadedBatch || 0)
})

const uiStateFromTask = (task = {}) => ({
  selectedWaypointId: task.uiState?.selectedWaypointId || task.selectedWaypointId || task.business?.waypoints?.[0]?.id || 'WP-31',
  waypointAddMode: Boolean(task.uiState?.waypointAddMode),
  reviewDrawMode: Boolean(task.uiState?.reviewDrawMode),
  reviewBox: clone(task.uiState?.reviewBox || null),
  selectedReviewBoxId: task.uiState?.selectedReviewBoxId || task.selectedReviewBoxId || task.business?.review?.selectedReviewBoxId || normalizeReviewBoxes(task)[0]?.id,
  retakeRound: Number(task.uiState?.retakeRound || task.retakeRound || 0),
  manualBoxSeq: Number(task.uiState?.manualBoxSeq || task.manualBoxSeq || 0)
})

const applyBusinessAliases = (task) => {
  const business = businessFromTask(task)
  task.business = business
  task.uiState = task.uiState || uiStateFromTask(task)
  task.routeWaypoints = clone(business.waypoints)
  task.materialQueue = clone(business.materials)
  task.reviewDecision = business.review.decision
  task.defectLevel = business.review.defectLevel
  task.defectSla = business.review.defectSla
  task.gradeHistory = clone(business.review.gradeHistory)
  task.reviewBoxes = clone(business.review.reviewBoxes)
  task.selectedReviewBoxId = business.review.selectedReviewBoxId || business.review.reviewBoxes[0]?.id
  task.reviewBox = clone(business.review.reviewBoxes.find((box) => box.id === task.selectedReviewBoxId) || business.review.reviewBox || business.review.reviewBoxes[0] || defaultReviewBox)
  task.samples = clone(business.review.samples)
  task.reportFixed = business.report.fixed
  task.reportPublished = business.report.published
  task.workorderCreated = business.workorder.created
  task.workorderStatus = business.workorder.status
  task.mobileClosed = business.workorder.closed
  task.safetyConfirmed = business.workorder.safetyConfirmed
  task.workorderNetwork = business.workorder.network
  task.onsiteGpsVerified = business.workorder.gpsVerified
  task.eSignature = business.workorder.eSignature
  task.workorderNo = business.workorder.no
  task.workorderAssignee = business.workorder.assignee
  task.workorderLogs = clone(business.workorder.logs)
  task.rectificationPhotos = clone(business.workorder.photos)
  task.offlineRecords = clone(business.workorder.offlineRecords)
  task.offlineConflicts = clone(business.workorder.offlineConflicts)
  task.knowledgeAction = business.knowledge.action
  task.modelIterationNotes = clone(business.knowledge.modelIterationNotes)
  return task
}

const taskDraft = (task) => {
  const business = businessFromTask(task)
  const base = taskBaseFields.reduce((acc, field) => { acc[field] = task[field]; return acc }, {})
  return { ...base, business }
}

const createTaskRecord = (base) => applyBusinessAliases({
  ...base,
  routeWaypoints: clone(base.business?.waypoints || base.routeWaypoints || routeWaypointsSeed),
  materialQueue: clone(base.business?.materials || base.materialQueue || materialSeed),
  reviewDecision: base.reviewDecision || base.business?.review?.decision || '待复核',
  defectLevel: base.defectLevel || base.business?.review?.defectLevel || '未定级',
  defectSla: base.defectSla || base.business?.review?.defectSla || '待定级',
  gradeHistory: clone(base.gradeHistory || base.business?.review?.gradeHistory || []),
  reviewBoxes: normalizeReviewBoxes(base),
  selectedReviewBoxId: base.selectedReviewBoxId || base.business?.review?.selectedReviewBoxId || normalizeReviewBoxes(base)[0]?.id,
  reviewBox: base.reviewBox || base.business?.review?.reviewBox || normalizeReviewBoxes(base)[0] || defaultReviewBox,
  reportFixed: Boolean(base.reportFixed ?? base.business?.report?.fixed),
  reportPublished: Boolean(base.reportPublished ?? base.business?.report?.published),
  workorderCreated: Boolean(base.workorderCreated ?? base.business?.workorder?.created),
  workorderStatus: base.workorderStatus || base.business?.workorder?.status || '待派单',
  mobileClosed: Boolean(base.mobileClosed ?? base.business?.workorder?.closed),
  safetyConfirmed: Boolean(base.safetyConfirmed ?? base.business?.workorder?.safetyConfirmed),
  workorderNetwork: base.workorderNetwork || base.business?.workorder?.network || '在线',
  onsiteGpsVerified: Boolean(base.onsiteGpsVerified ?? base.business?.workorder?.gpsVerified),
  eSignature: base.eSignature || base.business?.workorder?.eSignature || '',
  workorderNo: base.workorderNo || base.business?.workorder?.no || `WO-${base.id || 'TASK'}-01`,
  workorderAssignee: base.workorderAssignee || base.business?.workorder?.assignee || '未派发',
  workorderLogs: clone(base.workorderLogs || base.business?.workorder?.logs || [
    { time: '09:36', status: '待派单', content: '缺陷确认后等待主管派发工单', operator: '系统' }
  ]),
  rectificationPhotos: clone(base.rectificationPhotos || base.business?.workorder?.photos || []),
  offlineRecords: clone(base.offlineRecords || base.business?.workorder?.offlineRecords || [
    { id: 'OFF-001', type: '离线备注', content: '山区弱网，整改记录本地暂存', status: '待同步' }
  ]),
  offlineConflicts: clone(base.offlineConflicts || base.business?.workorder?.offlineConflicts || []),
  knowledgeAction: base.knowledgeAction || base.business?.knowledge?.action || '请选择标准、方案、案例或样本动作',
  modelIterationNotes: clone(base.modelIterationNotes || base.business?.knowledge?.modelIterationNotes || []),
  samples: clone(base.samples || base.business?.review?.samples || [
    { id: 'S-001', source: '青云线#31', type: '漏检', label: '待标注', status: '待审核', owner: '专家组' },
    { id: 'S-002', source: '青云线#28', type: '相似案例', label: '绝缘子破损', status: '已入库', owner: '张工' }
  ])
})

export const useTaskStore = defineStore('task', {
  state: () => ({
    role: '班组长',
    selectedTask: 'PI-20260626-001',
    workflowStep: 3,
    liveTick: 0,
    routeVersion: 1,
    routeBypassEnabled: true,
    uploadedBatch: 0,
    manualBoxSeq: 0,
    selectedReviewBoxId: 'BOX-AI-001',
    retakeRound: 0,
    selectedWaypointId: 'WP-31',
    routeLinkStartId: '',
    waypointAddMode: false,
    reviewDrawMode: false,
    closedCycles: 0,
    flightCost: 2860,
    manualReviewMinutes: 42,
    taskSeq: 3,
    searchKeyword: '',
    pageSize: 8,
    loadingAction: '',
    confirmDialog: null,
    toast: null,
    workflowPlaying: false,
    modelPaused: false,
    edgeFallback: false,
    tasks: [
      createTaskRecord({ id: 'PI-20260626-001', line: '青云线', range: '#27-#32', drone: 'M350-H30T-01', team: '班组A', priority: '紧急', status: 'AI复核', step: 3, risk: '严重', sla: '4小时派单 / 24小时闭环', createdAt: '09:00', defectLevel: '严重', defectSla: '24小时闭环' }),
      createTaskRecord({
        id: 'PI-20260626-002', line: '东岭线', range: '#11-#16', drone: 'M30T-03', team: '班组B', priority: '普通', status: '素材上传', step: 2, risk: '一般', sla: '7日内处理', createdAt: '09:18',
        routeWaypoints: routeWaypointsSeed.map((w, i) => ({ ...w, id: `DL-${i + 11}`, tower: `#${i + 11}`, x: Math.min(88, w.x + 4), y: Math.max(16, w.y - 3) })),
        materialQueue: materialSeed.map((m, i) => ({ ...m, name: `DL_${i + 1}_${m.name}`, waypoint: `DL-${i + 12}` })),
        reviewDecision: '待复核', defectLevel: '未定级', defectSla: '待定级'
      })
    ],
    selectedCapability: null,
    selectedScenario: null,
    alerts: [
      { id: 'AL-001', level: '危急', source: 'AI复核', title: '青云线#31疑似绝缘子破损', status: '待确认', owner: '班组A', response: '12m', timeout: false },
      { id: 'AL-002', level: '严重', source: '边缘节点', title: 'E-03离线36分钟，248张待补传', status: '处理中', owner: 'AI管理员', response: '36m', timeout: true },
      { id: 'AL-003', level: '一般', source: '素材质检', title: 'IMG_4836曝光不足，建议重拍', status: '待处理', owner: '巡检员', response: '8m', timeout: false },
      { id: 'AL-004', level: '提示', source: '模型治理', title: '规划配置：模型灰度指标接近熔断阈值', status: '待处理', owner: 'AI管理员', response: '3m', timeout: false },
      { id: 'AL-005', level: '提示', source: '权限审计', title: '运维主管导出审计日志需二次确认', status: '待确认', owner: '运维主管', response: '5m', timeout: false }
    ],
    audit: [
      { time: '2026-06-26 09:31', operator: '张工', role: '班组长', module: 'AI复核', action: '确认严重缺陷', before: '待复核', after: '已确认', reason: '图像证据与相似样本一致', ip: '10.24.8.21', locked: true },
      { time: '2026-06-26 10:02', operator: '系统', role: '系统', module: '模型治理', action: '暂停候选模型放量', before: '候选版本待审批', after: '稳定版本保持', reason: '模型准入门禁未通过，保持稳定版本', ip: '127.0.0.1', locked: true }
    ],
    apiHealth: '未检测',
    apiLatencyMs: null,
    evaluation: null,
    publicEvaluation: null,
    inferenceSessions: {
      'PI-20260626-001': createInferenceSession(),
      'PI-20260626-002': createInferenceSession()
    },
    liveAt: nowText(),
    schemaVersion: DRAFT_SCHEMA_VERSION,
    draftStatus: '未恢复',
    lastDraftSavedAt: '未保存',
    dataBoundaryCheck: '待校验：点击后对比两个任务的航线、素材、复核和工单数据'
  }),
  getters: {
    workflow() {
      return workflowSeed.map((step, index) => ({
        ...step,
        status: index < this.workflowStep ? '完成' : index === this.workflowStep ? '进行中' : '待处理'
      }))
    },
    currentTask(state) {
      return state.tasks.find((task) => task.id === state.selectedTask) || state.tasks[0]
    },
    routeWaypoints() {
      return this.currentTask?.routeWaypoints || []
    },
    materialQueue() {
      return this.currentTask?.materialQueue || []
    },
    reviewDecision() {
      return this.currentTask?.reviewDecision || '待复核'
    },
    defectLevel() {
      return this.currentTask?.defectLevel || '未定级'
    },
    defectSla() {
      return this.currentTask?.defectSla || '待定级'
    },
    gradeHistory() {
      return this.currentTask?.gradeHistory || []
    },
    taskDataSnapshot() {
      return {
        route: this.routeWaypoints.length,
        materials: this.materialQueue.length,
        review: this.reviewDecision,
        workorder: this.workorderStatus,
        samples: this.currentTask?.samples?.length || 0
      }
    },
    persistenceSummary() {
      return {
        schemaVersion: this.schemaVersion,
        status: this.draftStatus,
        lastSaved: this.lastDraftSavedAt,
        persistedFields: 'tasks.business / alerts / audit / selectedTask',
        skippedFields: 'uiState：选中航点、拖拽框、展开状态、临时模式'
      }
    },
    dataBoundaryRows() {
      return this.tasks.map((task) => {
        const business = businessFromTask(task)
        return {
          id: task.id,
          line: `${task.line} ${task.range}`,
          route: business.waypoints.length,
          materials: business.materials.length,
          review: business.review.decision,
          workorder: business.workorder.status,
          samples: business.review.samples.length
        }
      })
    },
    reviewBoxes() {
      return this.currentTask?.reviewBoxes || []
    },
    reviewBox() {
      return this.reviewBoxes.find((box) => box.id === this.currentTask?.selectedReviewBoxId || box.id === this.selectedReviewBoxId) || this.reviewBoxes[0] || this.currentTask?.reviewBox || null
    },
    reviewAnnotationStatus() {
      const boxes = this.reviewBoxes.filter((box) => box.source !== '待推理')
      const completed = boxes.filter((box) => box.annotationComplete && box.humanIssueType && box.issueLocation && box.issueReason)
      return {
        total: boxes.length,
        completed: completed.length,
        incomplete: Math.max(0, boxes.length - completed.length),
        ready: boxes.length > 0 && completed.length === boxes.length,
        summary: completed.map((box) => ({
          id: box.id,
          issueType: box.humanIssueType === '自定义问题' ? box.customIssueType : box.humanIssueType,
          location: box.issueLocation,
          reason: box.issueReason,
          action: box.recommendedAction
        }))
      }
    },
    currentInference() {
      return this.inferenceSessions[this.selectedTask] || createInferenceSession()
    },
    reviewImage() {
      return this.currentInference.image
    },
    modelOutput() {
      return this.currentInference.modelOutput
    },
    ruleRisk() {
      return this.currentInference.ruleRisk || defaultRuleRisk
    },
    inferenceStatus() {
      return this.currentInference.status
    },
    reviewConfidence() {
      const output = this.modelOutput
      const selected = this.reviewBox
      const modelBoxes = this.reviewBoxes.filter((box) => box.source === '模型推理')
      const raw = output?.rawConfidence ?? (selected?.source === '模型推理' ? Number(selected.confidence || 0) / 100 : null)
      return {
        total: raw === null ? null : Math.round(raw * 1000) / 10,
        visual: raw === null ? '未运行' : raw.toFixed(4),
        rule: `${this.ruleRisk.score}/100`,
        history: `${this.currentTask?.samples?.length || 0}条回流样本`,
        asset: this.ruleRisk.level,
        boxCount: modelBoxes.length,
        selectedId: selected?.id || '-'
      }
    },
    reportFixed() {
      return Boolean(this.currentTask?.reportFixed)
    },
    reportPublished() {
      return Boolean(this.currentTask?.reportPublished)
    },
    workorderCreated() {
      return Boolean(this.currentTask?.workorderCreated)
    },
    workorderStatus() {
      return this.currentTask?.workorderStatus || '待派单'
    },
    workorderLogs() {
      return this.currentTask?.workorderLogs || []
    },
    rectificationPhotos() {
      return this.currentTask?.rectificationPhotos || []
    },
    offlineRecords() {
      return this.currentTask?.offlineRecords || []
    },
    offlineConflicts() {
      return this.currentTask?.offlineConflicts || []
    },
    safetyConfirmed() {
      return Boolean(this.currentTask?.safetyConfirmed)
    },
    workorderNetwork() {
      return this.currentTask?.workorderNetwork || '在线'
    },
    onsiteGpsVerified() {
      return Boolean(this.currentTask?.onsiteGpsVerified)
    },
    mobileClosed() {
      return Boolean(this.currentTask?.mobileClosed)
    },
    selectedDrone() {
      return droneFleet.find((drone) => drone.id === this.currentTask?.drone) || droneFleet[0]
    },
    selectedWaypoint(state) {
      return this.routeWaypoints.find((w) => w.id === state.selectedWaypointId) || this.routeWaypoints[0]
    },
    weather() {
      return weatherPreset
    },
    noFlyZones() {
      return noFlyZones
    },
    droneFleet() {
      return droneFleet
    },
    assets() {
      return assetLedger
    },
    defectLevelMatrix() {
      return defectLevelMatrix
    },
    defectStandardBasis() {
      return defectStandardBasis
    },
    aiThresholdPolicies() {
      return aiThresholdPolicies
    },
    responsibilityBoundaries() {
      return responsibilityBoundaries
    },
    sampleGovernanceRules() {
      return sampleGovernanceRules
    },
    modelModalities() {
      return modelModalities
    },
    fusionRules() {
      return fusionRules
    },
    routeInspectionModes() {
      return routeInspectionModes
    },
    dataSecurityRules() {
      return dataSecurityRules
    },
    scenarioApps() {
      return scenarioApps
    },
    knowledgeAction() {
      return this.currentTask?.knowledgeAction || '请选择标准、方案、案例或样本动作'
    },
    openAlerts() {
      return this.alerts.filter((a) => !['已闭环', '已关闭', '误报'].includes(a.status))
    },
    dashboard() {
      const invalid = this.materialQueue.filter((m) => !/通过/.test(m.qc)).length
      const cost = this.flightCost + this.routeWaypoints.length * 65 + this.materialQueue.length * 18 + this.selectedDrone.cost
      const closed = this.tasks.filter((t) => t.step >= 7).length
      return {
        sorties: 7 + this.closedCycles,
        materialCount: this.materialQueue.length + this.uploadedBatch,
        invalid,
        cost,
        reviewMinutes: Math.max(18, this.manualReviewMinutes - Math.floor(this.liveTick / 2)),
        routePoints: this.routeWaypoints.length,
        battery: this.selectedDrone.battery,
        windFit: this.weather.fit,
        openAlerts: this.openAlerts.length,
        closureRate: Math.round(((closed + (this.mobileClosed ? 1 : 0)) / Math.max(1, this.tasks.length)) * 100),
        coverage: 94 + (this.closedCycles % 3),
        roi: Math.round(32 + this.closedCycles * 2)
      }
    }
  },
  actions: {
    tick() { this.liveTick += 1; this.liveAt = nowText() },
    ensureInferenceSession(taskId = this.selectedTask) {
      if (!this.inferenceSessions[taskId]) this.inferenceSessions[taskId] = createInferenceSession()
      return this.inferenceSessions[taskId]
    },
    selectSystemImage(sampleKey) {
      const names = {
        'insulator_damage.jpg': '可见光异常参考素材',
        'normal_insulator.jpg': '正常对照参考素材',
        'thermal_hotspot.png': '红外热斑参考素材',
        'lowlight_sample.jpg': '低照度参考素材'
      }
      const session = this.ensureInferenceSession()
      session.image = { name: sampleKey, url: `/system-images/${sampleKey}`, sampleKey, datasetSampleId: '', materialId: '', modality: sampleKey.includes('thermal') ? '红外热成像' : sampleKey.includes('lowlight') ? '低照度' : '可见光', source: `标准素材｜${names[sampleKey] || '已入库素材'}` }
      session.status = 'idle'
      session.error = ''
      session.modelOutput = null
      this.currentTask.reviewBoxes = []
      this.currentTask.reviewBox = null
      this.currentTask.selectedReviewBoxId = ''
      this.selectedReviewBoxId = ''
      this.auditLog('切换复核素材', 'AI复核', '-', sampleKey, '选择标准素材，等待执行模型推理')
    },
    selectPublicDatasetSample(sample) {
      if (!sample?.id || !sample?.imageUrl) return false
      const session = this.ensureInferenceSession()
      session.image = {
        name: `${sample.id}.jpg`, url: sample.imageUrl, sampleKey: '', datasetSampleId: sample.id, materialId: `EVID-${sample.id}`,
        modality: sample.modality || '可见光',
        source: `验证数据批次｜${sample.split || '-'}｜授权已登记`
      }
      session.status = 'idle'
      session.error = ''
      session.modelOutput = null
      this.currentTask.reviewBoxes = []
      this.currentTask.reviewBox = null
      this.currentTask.selectedReviewBoxId = ''
      this.selectedReviewBoxId = ''
      this.auditLog('选择验证数据样本', 'AI复核', '-', sample.id, `数据版本 v1.0.0；切分 ${sample.split || '-'}；等待执行推理`)
      return true
    },
    selectLibraryMaterial(material) {
      if (!material?.id || !material?.imageUrl) return false
      const session = this.ensureInferenceSession()
      session.image = {
        name: material.name || material.id,
        url: material.imageUrl,
        sampleKey: '',
        datasetSampleId: material.sourceDatasetId || '',
        materialId: material.id,
        modality: material.modality || '可见光',
        metadata: material.metadata || {},
        source: `素材工作区｜${material.sourceType === 'LOCAL_UPLOAD' ? '本地导入' : '数据批次'}｜授权状态已登记`
      }
      session.status = 'idle'
      session.error = ''
      session.modelOutput = null
      this.currentTask.reviewBoxes = []
      this.currentTask.reviewBox = null
      this.currentTask.selectedReviewBoxId = ''
      this.selectedReviewBoxId = ''
      this.auditLog('从系统素材库选择图片', 'AI复核', '-', material.id, `数据批次=${material.sourceType}；素材ID=${material.id}`)
      return true
    },
    uploadReviewImage(file, modality = '可见光') {
      if (!file) return Promise.resolve(false)
      return new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = async () => {
          const dataUrl = String(reader.result)
          const session = this.ensureInferenceSession()
          try {
            const response = await importMaterial({
              name: file.name,
              imageDataUrl: dataUrl,
              taskId: this.currentTask?.id || '',
              waypoint: this.selectedWaypoint?.id || this.selectedWaypointId || '',
              operator: this.role,
              modality
            })
            this.selectLibraryMaterial(response.material)
            session.image.imageDataUrl = ''
            this.notify(`素材已保存到系统素材库：${response.material.id}`)
          } catch (error) {
            session.image = { name: file.name, url: dataUrl, imageDataUrl: dataUrl, sampleKey: '', datasetSampleId: '', materialId: '', modality, source: `临时上传｜${modality}｜未入库` }
            session.status = 'idle'
            session.error = ''
            session.modelOutput = null
            this.currentTask.reviewBoxes = []
            this.currentTask.reviewBox = null
            this.currentTask.selectedReviewBoxId = ''
            this.selectedReviewBoxId = ''
            this.notify(`后端素材库保存失败，已作为临时图片载入：${error.message}`, 'warn')
          }
          this.auditLog('上传复核图片', 'AI复核', '-', file.name, '优先保存到本机SQLite素材库；失败时仅保留当前浏览器临时会话')
          resolve(true)
        }
        reader.onerror = () => reject(reader.error || new Error('图片读取失败'))
        reader.readAsDataURL(file)
      })
    },
    async checkApiHealth() {
      const startedAt = Date.now()
      try {
        const result = await getHealth()
        this.apiLatencyMs = Date.now() - startedAt
        this.apiHealth = `正常｜v${result.version}｜${result.inferenceMode}`
        return result
      } catch (error) {
        this.apiLatencyMs = null
        this.apiHealth = `异常｜${error.message}`
        throw error
      }
    },
    async loadEvaluation() {
      const [synthetic, publicResult] = await Promise.allSettled([getEvaluation(), getPublicEvaluation()])
      this.evaluation = synthetic.status === 'fulfilled' ? synthetic.value.evaluation : null
      this.publicEvaluation = publicResult.status === 'fulfilled' ? publicResult.value.evaluation : null
      return { synthetic: this.evaluation, public: this.publicEvaluation }
    },
    async runCurrentInference(roi = null) {
      const session = this.ensureInferenceSession()
      session.status = 'running'
      session.error = ''
      this.loadingAction = '图片推理'
      try {
        const body = {
          operator: this.role,
          roi,
          sampleKey: session.image.sampleKey || undefined,
          datasetSampleId: session.image.datasetSampleId || undefined,
          materialId: session.image.materialId || undefined,
          imageDataUrl: session.image.imageDataUrl || undefined
        }
        const response = await runImageInference(body)
        session.modelOutput = response.inference
        session.ruleRisk = response.ruleRisk || clone(defaultRuleRisk)
        session.status = 'success'
        session.lastRunAt = nowText()
        const manualBoxes = this.reviewBoxes.filter((box) => !['模型推理', 'AI识别', '待推理'].includes(box.source))
        const previousModelAnnotations = new Map(this.reviewBoxes.filter((box) => box.source === '模型推理').map((box) => [box.id, box]))
        const modelBoxes = (response.inference.boxes || []).map((box, index) => {
          const modelId = box.id || `MODEL-${index + 1}`
          const previous = previousModelAnnotations.get(modelId) || {}
          return {
          ...box,
          id: modelId,
          label: box.label || response.inference.prediction,
          source: '模型推理',
          confidence: Number(box.confidence),
          modelVersion: `${response.inference.model}-${response.inference.modelVersion}`,
          createdAt: nowText(),
          waypointId: this.selectedWaypoint?.id || this.selectedWaypointId,
          humanIssueType: previous.humanIssueType || '',
          customIssueType: previous.customIssueType || '',
          issueLocation: previous.issueLocation || '',
          issueReason: previous.issueReason || '',
          recommendedAction: previous.recommendedAction || '',
          annotationComplete: Boolean(previous.annotationComplete),
          humanLabel: previous.humanLabel || '',
          reviewedBy: previous.reviewedBy || '',
          reviewedAt: previous.reviewedAt || ''
        }
        })
        this.currentTask.reviewBoxes = [...modelBoxes, ...manualBoxes]
        this.currentTask.selectedReviewBoxId = this.currentTask.reviewBoxes[0]?.id || ''
        this.selectedReviewBoxId = this.currentTask.selectedReviewBoxId
        this.currentTask.reviewBox = clone(this.reviewBox)
        this.currentTask.reviewDecision = modelBoxes.length ? `模型给出${modelBoxes.length}个候选区域，待人工复核` : '模型未发现明确异常，待人工抽检'
        this.auditLog('执行图片推理', 'AI复核', '-', `${response.inference.prediction}｜原始分数${response.inference.confidence}%`, `模型=${response.inference.model} ${response.inference.modelVersion}；输入哈希=${response.inference.input.sha256.slice(0, 12)}；人工与规则未写入模型分数`)
        this.notify(`推理完成：${response.inference.prediction}，原始分数 ${response.inference.confidence}%`)
        return response.inference
      } catch (error) {
        session.status = 'error'
        session.error = error.message || '推理失败'
        this.notify(`推理失败：${session.error}`, 'warn')
        throw error
      } finally {
        this.loadingAction = ''
      }
    },
    async rerunInferenceOnSelectedBox() {
      const box = this.reviewBox
      if (!box) { this.notify('请先选择一个区域', 'warn'); return }
      await this.runCurrentInference([box.x, box.y, box.w, box.h])
    },
    async syncHumanDecision(level, reason) {
      try {
        await submitReviewDecisionApi({ decision: 'CONFIRM_DEFECT', level, reason, operator: this.role, annotations: this.reviewAnnotationStatus.summary })
      } catch (error) {
        this.notify(`后端决策留痕失败：${error.message}`, 'warn')
        throw error
      }
    },
    captureCurrentUiState() {
      const task = this.currentTask
      if (!task) return
      task.uiState = {
        selectedWaypointId: this.selectedWaypointId,
        waypointAddMode: this.waypointAddMode,
        reviewDrawMode: this.reviewDrawMode,
        reviewBox: clone(task.reviewBox || null),
        selectedReviewBoxId: this.selectedReviewBoxId,
        retakeRound: this.retakeRound,
        manualBoxSeq: this.manualBoxSeq
      }
    },
    restoreTaskUiState(task = this.currentTask) {
      if (!task) return
      const ui = uiStateFromTask(task)
      task.uiState = ui
      this.selectedWaypointId = ui.selectedWaypointId
      this.waypointAddMode = ui.waypointAddMode
      this.reviewDrawMode = ui.reviewDrawMode
      this.selectedReviewBoxId = ui.selectedReviewBoxId
      if (task) task.selectedReviewBoxId = ui.selectedReviewBoxId
      this.retakeRound = ui.retakeRound
      this.manualBoxSeq = ui.manualBoxSeq
    },
    ensureTaskLayers() {
      this.tasks = this.tasks.map((task) => applyBusinessAliases(task))
      this.restoreTaskUiState(this.currentTask)
    },
    exportPersistentDraft() {
      return {
        schemaVersion: DRAFT_SCHEMA_VERSION,
        savedAt: nowText(),
        selectedTask: this.selectedTask,
        workflowStep: this.workflowStep,
        closedCycles: this.closedCycles,
        taskSeq: this.taskSeq,
        tasks: this.tasks.map((task) => taskDraft(task)),
        alerts: clone(this.alerts),
        audit: clone(this.audit.slice(0, 160))
      }
    },
    importPersistentDraft(draft) {
      if (!draft || draft.schemaVersion !== DRAFT_SCHEMA_VERSION) {
        this.draftStatus = '本地草稿版本不匹配，已忽略旧缓存'
        return false
      }
      this.tasks = (draft.tasks || []).map((task) => createTaskRecord(task))
      this.alerts = clone(draft.alerts || this.alerts)
      this.audit = clone(draft.audit || this.audit)
      this.taskSeq = draft.taskSeq || this.taskSeq
      this.closedCycles = draft.closedCycles || 0
      this.selectedTask = this.tasks.some((task) => task.id === draft.selectedTask) ? draft.selectedTask : this.tasks[0]?.id
      this.workflowStep = this.currentTask?.step || draft.workflowStep || 0
      this.restoreTaskUiState(this.currentTask)
      this.draftStatus = `已恢复本地草稿｜${draft.savedAt || '未知时间'}`
      return true
    },
    markDraftSaved(savedAt) { this.lastDraftSavedAt = savedAt; this.draftStatus = '本地草稿已自动保存' },
    markDraftReset(message = '本地草稿已清除') { this.draftStatus = message; this.lastDraftSavedAt = '未保存'; this.notify(message) },
    verifyTaskIsolation() {
      if (this.tasks.length < 2) { this.dataBoundaryCheck = '至少需要两个任务才能校验数据隔离'; return }
      const rows = this.tasks.slice(0, 2).map((task) => ({ task, business: businessFromTask(task) }))
      const [a, b] = rows
      const routeOverlap = a.business.waypoints.some((x) => b.business.waypoints.some((y) => y.id === x.id && y.tower === x.tower))
      const materialOverlap = a.business.materials.some((x) => b.business.materials.some((y) => y.name === x.name))
      const reviewIndependent = a.business.review.decision !== b.business.review.decision || a.task.id !== b.task.id
      const ok = !routeOverlap && !materialOverlap && reviewIndependent
      this.dataBoundaryCheck = ok
        ? `数据隔离正常：${a.task.id} 与 ${b.task.id} 的航线、素材、复核、工单均独立`
        : `发现疑似串单：航点重叠=${routeOverlap}，素材重叠=${materialOverlap}，请检查任务数据`
      this.auditLog('校验任务数据隔离', '平台控制台', '-', ok ? '通过' : '疑似异常', this.dataBoundaryCheck)
      this.notify(this.dataBoundaryCheck, ok ? 'success' : 'warn')
    },
    setLoading(name) { this.loadingAction = name; window.setTimeout(() => { if (this.loadingAction === name) this.loadingAction = '' }, 650) },
    selectTask(id) {
      const task = this.tasks.find((x) => x.id === id)
      if (!task) return
      this.captureCurrentUiState()
      applyBusinessAliases(task)
      this.selectedTask = id
      this.workflowStep = task.step
      this.restoreTaskUiState(task)
      this.auditLog('切换当前任务', '任务工作台', '-', id, '选中任务后同步该任务的航线、素材、复核和工单数据')
      this.notify(`已切换到 ${id}，航线/素材/复核/工单数据已同步`)
    },
    createTask(form) {
      const n = String(this.taskSeq++).padStart(3, '0')
      const task = createTaskRecord({
        id: `PI-20260626-${n}`,
        line: form.line || '云栖线',
        range: `${form.startTower || '#18'}-${form.endTower || '#24'}`,
        drone: form.drone || droneFleet[0].id,
        team: form.team || '班组A',
        priority: form.priority || '普通',
        status: '任务创建', step: 0,
        risk: form.priority === '紧急' ? '严重' : '一般',
        sla: form.priority === '紧急' ? '24小时闭环' : '7日内处理',
        createdAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
      })
      this.tasks.unshift(task); this.selectedTask = task.id; this.inferenceSessions[task.id] = createInferenceSession(); this.workflowStep = 0; this.selectedWaypointId = task.routeWaypoints[0].id
      this.auditLog('创建巡检任务', '任务工作台', '-', task.id, `${task.line}${task.range} 生成巡检计划`)
    },
    changeCurrentDrone(id) { const old = this.currentTask.drone; this.currentTask.drone = id; this.auditLog('切换无人机机型', '任务工作台', old, id, '根据续航、抗风、载荷选择机型') },
    openWorkflowStep(index) { this.workflowStep = index; if (this.currentTask) this.currentTask.step = index },
    advanceWorkflow(step) { this.workflowStep = Math.max(this.workflowStep, step); if (this.currentTask) { this.currentTask.step = this.workflowStep; this.currentTask.status = this.workflow[this.workflowStep]?.name || '审计归档' } },
    rollbackWorkflow(index, reason = '上游数据变更，需要重新处理') { const old = this.workflowStep; this.workflowStep = Math.max(0, index); if (this.currentTask) { this.currentTask.step = this.workflowStep; this.currentTask.status = this.workflow[this.workflowStep]?.name || '任务创建' } this.auditLog('回退主链路节点', '主链路', this.workflow[old]?.name || old, this.workflow[this.workflowStep]?.name || index, reason); this.notify(`已回退到${this.workflow[this.workflowStep]?.name || '指定节点'}`) },
    requestRollbackWorkflow(index) { this.confirmHighRisk('回退主链路节点', '主链路', this.workflow[this.workflowStep]?.name || '-', this.workflow[index]?.name || index, '驳回/补充数据，需要回退到上游节点重新处理', 'rollbackWorkflow', { index }) },
    quickAdvance() { const next = Math.min(7, this.workflowStep + 1); this.advanceWorkflow(next); this.auditLog('推进节点', '主链路', this.workflow[this.workflowStep - 1]?.name || '-', this.workflow[this.workflowStep]?.name || '完成', '推进当前端到端链路') },
    runWorkflowSequence() { this.workflowPlaying = true; const steps = [1, 2, 3, 4, 5, 6, 7]; steps.forEach((step, i) => window.setTimeout(() => { this.advanceWorkflow(step); if (step === 3) this.setDefectLevel('严重'); if (step === 4) this.currentTask.reportFixed = true; if (step === 5) this.currentTask.workorderCreated = true; if (step === 6) this.currentTask.workorderStatus = '待验收'; if (step === 7) { this.currentTask.mobileClosed = true; this.workflowPlaying = false } }, 650 * (i + 1))) },
    handleCurrentStep() { const step = this.workflowStep; this.setLoading(this.workflow[step]?.name || '处理'); if (step === 0) this.advanceWorkflow(1); if (step === 1) this.advanceWorkflow(2); if (step === 2) this.advanceWorkflow(3); if (step === 3) this.currentTask.reviewDecision = '待定级'; if (step === 4) this.currentTask.reportFixed = true; if (step === 5) this.createWorkorder(); if (step === 6) this.updateWorkorder('待验收'); if (step === 7) this.completeCycleAndRestart(); this.auditLog('处理当前节点', this.workflow[step]?.name || '主链路', '待处理', '已处理', '按当前节点建议动作执行') },
    focusWaypoint(id) { this.selectedWaypointId = id; this.routeLinkStartId = id },
    toggleWaypointAddMode() { this.waypointAddMode = !this.waypointAddMode },
    syncRouteConnectivity() {
      if (!this.currentTask) return
      this.currentTask.routeWaypoints = relinkWaypoints(this.currentTask.routeWaypoints || [])
      this.currentTask.business = this.currentTask.business || {}
      this.currentTask.business.waypoints = clone(this.currentTask.routeWaypoints)
      this.currentTask.routeClosure = {
        mode: 'closed-loop',
        total: this.currentTask.routeWaypoints.length,
        updatedAt: nowText(),
        desc: '航点按顺序首尾相连，任何人工新增点或旧点点击连线都会进入同一条闭环航线'
      }
    },
    connectWaypointPair(fromId, toId) {
      if (!this.currentTask || !fromId || !toId || fromId === toId) return
      const before = this.currentTask.routeWaypoints.map((point) => point.id).join('→')
      this.currentTask.routeWaypoints = moveWaypointBeforeTarget(this.currentTask.routeWaypoints || [], fromId, toId)
      this.syncRouteConnectivity()
      this.selectedWaypointId = toId
      this.routeLinkStartId = toId
      this.routeVersion += 1
      this.currentTask.routeVersion = Number(this.currentTask.routeVersion || 1) + 1
      this.workflowStep = 1
      this.currentTask.step = 1
      const after = this.currentTask.routeWaypoints.map((point) => point.id).join('→')
      this.auditLog('自定义航点连线', '航线规划', before, after, `${fromId} 与 ${toId} 已纳入同一条闭环连续航线，首尾自动闭合，素材血缘和审计同步更新`)
      this.notify(`${fromId} → ${toId} 已连线，整条航线保持闭环`)
    },
    addWaypointAt(x, y, options = {}) {
      if (!this.waypointAddMode && !options.force) return
      const points = this.routeWaypoints.slice()
      const anchorId = options.anchorId || this.routeLinkStartId || this.selectedWaypointId
      const anchorIndex = points.findIndex((point) => point.id === anchorId)
      const insertIndex = Number.isInteger(options.insertIndex)
        ? options.insertIndex
        : anchorIndex >= 0
          ? anchorIndex + 1
          : nearestSegmentInsertIndex(points, x, y)
      const n = nextTowerNumber(points)
      const point = { id: `WP-${n}`, tower: `#${n}`, x, y, alt: 88, action: `人工点选新增航点，已与${anchorId || '最近航段'}形成闭环连线`, status: '待校验', mode: '杆塔精细化', camera: '变焦 70mm / 手动触发', safeDistance: 28, angle: '人工补点斜视 30°' }
      this.currentTask.routeWaypoints.splice(Math.max(0, Math.min(insertIndex, points.length)), 0, point)
      this.syncRouteConnectivity()
      this.selectedWaypointId = point.id
      this.routeLinkStartId = point.id
      this.routeVersion += 1
      this.currentTask.routeVersion = Number(this.currentTask.routeVersion || 1) + 1
      this.workflowStep = 1
      this.currentTask.step = 1
      this.auditLog('新增航点并接入闭环', '航线规划', anchorId || '最近航段', `${point.id} 插入序号${insertIndex + 1}`, '新增航点会自动连接前后旧航点，首尾闭合为一条连续闭环航线；航线版本、素材血缘和审计同步更新')
    },
    addWaypoint() { const last = this.routeWaypoints[this.routeWaypoints.length - 1] || { x: 18, y: 68 }; this.addWaypointAt(Math.min(90, last.x + 7), Math.max(16, last.y - 4), { force: true }) },
    deleteWaypoint(id = this.selectedWaypointId) { if (this.routeWaypoints.length <= 2) return; const target = this.routeWaypoints.find((w) => w.id === id); this.currentTask.routeWaypoints = this.routeWaypoints.filter((w) => w.id !== id); this.syncRouteConnectivity(); this.selectedWaypointId = this.routeWaypoints[Math.max(0, this.routeWaypoints.length - 1)]?.id; this.routeVersion += 1; this.auditLog('删除错误航点', '航线规划', target?.id || id, '已删除并自动重连', '删除后按序号重建点到点连续航线') },
    rerouteNoFly() { const exists = this.routeWaypoints.some((w) => w.id === 'WP-30B'); if (!exists) { const idx = Math.max(0, this.routeWaypoints.findIndex((w) => w.id === 'WP-31')); this.currentTask.routeWaypoints.splice(idx, 0, { id: 'WP-30B', tower: '#30B', x: 58, y: 24, alt: 98, action: '禁飞区北侧绕行', status: '绕行点', mode: '安全绕行', camera: '广角 24mm / 自动触发', safeDistance: 44, angle: '北侧外扩绕行' }) } this.syncRouteConnectivity(); this.routeBypassEnabled = true; this.routeVersion += 1; this.auditLog('绕行禁飞区', '航线规划', '穿越风险', '连续绕行航线', '避开临时施工吊装区和保护边界') },
    simulateUpload() { const batch = [ { name: `VIS_${Date.now()}_01.jpg`, type: '可见光', waypoint: this.selectedWaypointId, size: '8.4MB', qc: '待质检', action: '等待清晰度/GPS校验', locked: false }, { name: `IR_${Date.now()}_02.png`, type: '红外', waypoint: this.selectedWaypointId, size: '5.8MB', qc: '待质检', action: '等待热斑校准', locked: false }, { name: `VIDEO_${Date.now()}_03.mp4`, type: '视频片段', waypoint: 'WP-29', size: '126MB', qc: '待抽帧', action: '抽关键帧', locked: false } ]; this.currentTask.materialQueue.unshift(...batch); this.uploadedBatch += batch.length; this.workflowStep = 2; this.currentTask.step = 2; this.auditLog('上传巡检素材', '素材管理', '本地采集包', `${batch.length}个文件`, '导入可见光、红外和视频采集素材') },
    handleFiles(files) { const rows = Array.from(files || []).slice(0, 12).map((f, i) => ({ name: f.name, type: fileType(f.name), waypoint: this.routeWaypoints[i % this.routeWaypoints.length]?.id || 'WP-31', size: `${(f.size / 1024 / 1024).toFixed(1)}MB`, qc: '待质检', action: '等待自动质检', locked: false })); if (!rows.length) return; this.currentTask.materialQueue.unshift(...rows); this.uploadedBatch += rows.length; this.workflowStep = 2; this.currentTask.step = 2; this.auditLog('上传巡检素材', '素材管理', '本地文件', `${rows.length}个文件`, '通过上传入口导入素材') },
    materialQcPass() { this.currentTask.materialQueue = this.materialQueue.map((m, i) => (i < 6 ? { ...m, qc: i === 1 ? '曝光不足' : '通过', action: i === 1 ? '移动端重拍' : '进入AI推理', locked: i !== 1 } : m)); this.auditLog('执行素材质检', '素材管理', '待质检', '质检完成', '校验清晰度、GPS、时间、航点绑定'); this.advanceWorkflow(3) },
    deleteMaterial(name) { const item = this.materialQueue.find((m) => m.name === name); if (!item || item.locked || /通过/.test(item.qc)) return; this.currentTask.materialQueue = this.materialQueue.filter((m) => m.name !== name); this.auditLog('删除异常素材', '素材管理', name, '已删除', '未进入证据链的低质或错误记录') },
    manualMarkRegion() { this.reviewDrawMode = true; this.notify('请在复核画布上连续拖拽，可一次任务标注多个缺陷区域') },
    setReviewBox(box, reason = '人工拖拽自定义框定区域') {
      const boxes = this.currentTask.reviewBoxes || []
      const normalized = {
        ...box,
        id: box.id || `BOX-MANUAL-${Date.now()}-${boxes.length + 1}`,
        x: Math.round(box.x * 10) / 10,
        y: Math.round(box.y * 10) / 10,
        w: Math.max(2, Math.round(box.w * 10) / 10),
        h: Math.max(2, Math.round(box.h * 10) / 10),
        label: box.label || `待补充问题说明-${boxes.length + 1}`,
        source: box.source || '人工框定',
        confidence: null,
        humanIssueType: box.humanIssueType || '',
        customIssueType: box.customIssueType || '',
        issueLocation: box.issueLocation || '',
        issueReason: box.issueReason || '',
        recommendedAction: box.recommendedAction || '',
        annotationComplete: Boolean(box.annotationComplete),
        createdAt: nowText(),
        waypointId: this.selectedWaypoint?.id || this.selectedWaypointId
      }
      this.currentTask.reviewBoxes = [...boxes, normalized]
      this.currentTask.selectedReviewBoxId = normalized.id
      this.selectedReviewBoxId = normalized.id
      this.currentTask.reviewBox = clone(normalized)
      this.currentTask.reviewDecision = `人工框定 ${this.currentTask.reviewBoxes.length} 个区域`
      this.auditLog('人工框定区域', 'AI复核', `${boxes.length}个框`, `${this.currentTask.reviewBoxes.length}个框｜人工补框不改变模型原始分数`, reason)
      this.notify(`已保存第 ${this.currentTask.reviewBoxes.length} 个人工框，模型原始分数保持不变`)
    },
    selectReviewBox(id) { this.selectedReviewBoxId = id; if (this.currentTask) { this.currentTask.selectedReviewBoxId = id; this.currentTask.reviewBox = clone(this.reviewBox) } },
    updateReviewBoxAnnotation(id, payload = {}) {
      const index = this.reviewBoxes.findIndex((box) => box.id === id)
      if (index < 0) { this.notify('请先选择需要说明的问题框', 'warn'); return false }
      const humanIssueType = String(payload.humanIssueType || '').trim()
      const customIssueType = String(payload.customIssueType || '').trim()
      const issueLocation = String(payload.issueLocation || '').trim()
      const issueReason = String(payload.issueReason || '').trim()
      const recommendedAction = String(payload.recommendedAction || '').trim()
      const displayIssue = humanIssueType === '自定义问题' ? customIssueType : humanIssueType
      if (!humanIssueType || !displayIssue || !issueLocation || !issueReason) {
        this.notify('请完整填写问题类型、问题部位和风险原因', 'warn')
        return false
      }
      const before = clone(this.reviewBoxes[index])
      const updated = {
        ...before,
        humanIssueType,
        customIssueType,
        issueLocation,
        issueReason,
        recommendedAction,
        annotationComplete: true,
        humanLabel: displayIssue,
        reviewedBy: this.role,
        reviewedAt: nowText()
      }
      const next = [...this.reviewBoxes]
      next.splice(index, 1, updated)
      this.currentTask.reviewBoxes = next
      this.currentTask.selectedReviewBoxId = updated.id
      this.selectedReviewBoxId = updated.id
      this.currentTask.reviewBox = clone(updated)
      this.currentTask.reviewDecision = `${displayIssue}｜${issueLocation}：${issueReason}`
      this.auditLog('补充问题说明', 'AI复核', before.label || before.id, `${displayIssue}｜${issueLocation}`, `${issueReason}${recommendedAction ? `；建议：${recommendedAction}` : ''}；模型原始分数未改变`)
      this.notify(`问题说明已保存：${displayIssue}`)
      return true
    },
    moveReviewBox(delta = 4) { const box = this.reviewBox; if (!box) { this.notify('请先在画布上拖拽框定区域', 'warn'); return } box.x = Math.min(78, box.x + delta); box.y = Math.max(18, box.y - 2); this.currentTask.reviewBox = clone(box); this.currentTask.reviewDecision = `人工微调 ${this.reviewBoxes.length} 个区域`; this.auditLog('微调框定位置', 'AI复核', '原框定', `${box.id} ${box.x}%,${box.y}%｜模型原始分数未改变`, '复核员微调缺陷框位置，仅更新人工证据，不修改模型原始分数') },
    deleteReviewBox() { const box = this.reviewBox; if (!box) return; this.currentTask.reviewBoxes = this.reviewBoxes.filter((item) => item.id !== box.id); this.currentTask.selectedReviewBoxId = this.currentTask.reviewBoxes[0]?.id || ''; this.selectedReviewBoxId = this.currentTask.selectedReviewBoxId; this.currentTask.reviewBox = clone(this.reviewBox); this.currentTask.reviewDecision = this.reviewBoxes.length ? `人工框定 ${this.reviewBoxes.length} 个区域` : '待复核'; this.auditLog('删除错误框定', 'AI复核', box.label, `剩余${this.reviewBoxes.length}个框`, '人工发现框定位置错误，删除人工证据；模型原始输出保留审计') },
    clearReviewBoxes() { const count = this.reviewBoxes.length; this.currentTask.reviewBoxes = []; this.currentTask.reviewBox = null; this.currentTask.selectedReviewBoxId = ''; this.selectedReviewBoxId = ''; this.currentTask.reviewDecision = '待复核'; this.auditLog('清空人工框定', 'AI复核', `${count}个框`, '已清空', '重新开始多区域标注') },
    async reRunReviewOnBox() { await this.rerunInferenceOnSelectedBox() },
    markFalsePositive() { this.currentTask.reviewDecision = '标记误检'; this.currentTask.samples.unshift({ id: `S-${Date.now()}`, source: `${this.currentTask.line}${this.selectedWaypoint?.tower || ''}`, type: '误检', label: '待标注', status: '待审核', owner: '专家组' }); this.auditLog('标记误检', 'AI复核', 'AI命中', '人工否定', '人工判定为背景干扰，进入样本审核') },
    setDefectLevel(level, reason = '依据企业内部规则模板 R-INS-GRADE-001，结合资产与现场证据完成人工判断') { const map = { 一般: '7日内处理', 严重: '24小时闭环', 危急: '4小时内派单' }; const before = this.currentTask.defectLevel || '未定级'; const asset = assetLedger.find((item) => item.line === this.currentTask.line && this.currentTask.range.includes(item.tower)) || assetLedger.find((item) => item.id === 'T-QY-031'); const basis = `${asset?.voltage || '220kV'} ${asset?.tower || '#31'}｜绝缘子｜依据企业内部规则模板R-INS-GRADE-001完成人工定级；正式项目需甲方现行制度确认`; this.currentTask.defectLevel = level; this.currentTask.defectSla = map[level]; this.currentTask.risk = level; this.currentTask.sla = map[level]; this.currentTask.reviewDecision = `正式定级：${level}`; this.currentTask.gradeHistory.unshift({ time: nowText(), level, sla: map[level], basis, reason, operator: this.role, voltage: asset?.voltage || '220kV', part: '绝缘子' }); this.auditLog('缺陷正式定级', 'AI复核', before, level, `${reason}；${level}缺陷触发${map[level]}规则；${basis}`); this.notify(`${level}缺陷已定级，SLA：${map[level]}`) },
    confirmDefect() {
      if (!this.reviewAnnotationStatus.ready) {
        this.notify(`仍有 ${this.reviewAnnotationStatus.incomplete || 0} 个问题框未填写问题类型、部位或风险原因`, 'warn')
        return
      }
      if (this.defectLevel === '未定级') { this.notify('请先完成缺陷正式定级，再确认缺陷进入报告门禁', 'warn'); return }
      this.currentTask.reviewDecision = '确认缺陷'
      this.advanceWorkflow(4)
      this.auditLog('确认缺陷', 'AI复核', '待确认', `${this.defectLevel}缺陷`, `已完成${this.reviewAnnotationStatus.completed}个问题框说明、重新识别和正式定级`)
    },
    retakeAtMarkedRegion() { const wp = this.selectedWaypoint?.id || 'WP-31'; this.retakeRound += 1; this.currentTask.materialQueue.unshift({ name: `RETAKE_${wp}_${this.retakeRound}.jpg`, type: '可见光', waypoint: wp, size: '待上传', qc: '待重拍', action: '移动端按框定点位重拍', locked: false }); this.workflowStep = 2; this.currentTask.step = 2; this.currentTask.status = '素材上传'; this.auditLog('退回重拍到框定点位', 'AI复核', '复核中', '素材上传', `回流${wp}点位重新采集`) },
    fixReportGate() { this.currentTask.reportFixed = true; this.auditLog('修复报告门禁', '巡检报告', '缺处置建议', '补全处置建议', '按知识库模板补齐') },
    publishReport() { if (!this.reportFixed || !this.reviewDecision.includes('确认')) return; this.currentTask.reportPublished = true; this.advanceWorkflow(5); this.auditLog('发布正式报告', '巡检报告', '草稿', '正式发布', '质量门禁通过') },
    createWorkorder() {
      if (!this.reviewDecision.includes('确认')) return
      this.currentTask.workorderCreated = true
      this.currentTask.workorderStatus = '已派单'
      this.currentTask.workorderAssignee = this.defectLevel === '危急' ? '抢修班组' : this.currentTask.team
      this.currentTask.workorderLogs.unshift({ time: nowText(), status: '已派单', content: `${this.defectLevel}缺陷按${this.defectSla}规则派发`, operator: this.role })
      this.advanceWorkflow(6)
      this.auditLog('派发工单', '移动工单', '待派单', '已派单', `${this.defectLevel}缺陷确认后按${this.defectSla}规则派单`)
    },
    updateWorkorder(status) {
      const old = this.currentTask.workorderStatus
      this.currentTask.workorderStatus = status
      this.currentTask.workorderLogs.unshift({ time: nowText(), status, content: this.workorderLogText(status), operator: this.role })
      if (['已派单', '已接单', '已到场', '处理中', '待验收'].includes(status)) this.workflowStep = Math.max(this.workflowStep, 6)
      if (status === '已到场') this.currentTask.onsiteGpsVerified = true
      if (status === '已闭环') { this.currentTask.mobileClosed = true; this.currentTask.eSignature = this.role; this.advanceWorkflow(7) }
      this.auditLog('更新工单状态', '移动工单', old, status, this.workorderLogText(status))
    },
    workorderLogText(status) { const map = { 已派单: '主管派发工单并绑定缺陷证据', 已接单: '现场人员确认接单，移动端加载离线工单包', 已到场: 'GPS半径50米内校验通过，记录到场时间与位置', 处理中: '安全交底确认后开始整改处理', 待验收: '已上传整改前后照片、措施和耗材，提交主管验收', 已闭环: '验收通过并完成电子签名，工单闭环进入审计归档', 已驳回: '验收未通过，退回现场补充整改' }; return map[status] || '现场处理状态已更新' },
    transferWorkorder() { const old = this.currentTask.workorderAssignee; this.currentTask.workorderAssignee = '抢修班组'; this.currentTask.workorderLogs.unshift({ time: nowText(), status: '转派', content: '转派至抢修班组，保留原处理记录', operator: this.role }); this.auditLog('工单转派', '移动工单', old, '抢修班组', '当前班组距离现场较远') },
    delayWorkorder() { this.currentTask.workorderLogs.unshift({ time: nowText(), status: '延期申请', content: '备件到货延迟，提交主管审批', operator: this.role }); this.auditLog('延期申请', '移动工单', this.defectSla, '延后4小时', '备件到货延迟，主管审批') },
    rejectWorkorder() { const old = this.currentTask.workorderStatus; this.currentTask.workorderStatus = '已驳回'; this.currentTask.workorderLogs.unshift({ time: nowText(), status: '已驳回', content: '整改后照片不完整，退回现场补充；移动端需重新进入处理中', operator: this.role }); this.workflowStep = 6; this.currentTask.step = 6; this.auditLog('验收驳回', '移动工单', old, '已驳回', '整改后照片不完整，退回补充'); this.notify('验收已驳回，工单回到现场整改链路') },
    reopenRejectedWorkorder() { if (this.workorderStatus !== '已驳回') return; this.updateWorkorder('处理中'); this.auditLog('驳回后重新整改', '移动工单', '已驳回', '处理中', '现场补充整改资料') },
    uploadRectificationPhoto(stage = '整改后') { if (!this.workorderCreated) return; const stamp = nowText(); const photo = { id: `PHOTO-${Date.now()}`, stage, name: `${stage}_${this.selectedWaypoint?.id || 'WP-31'}.jpg`, gps: 'GPS 30.28, 120.12', status: '已回传', watermark: `${stamp}｜${this.role}｜${this.currentTask.line}${this.selectedWaypoint?.tower || ''}` }; this.currentTask.rectificationPhotos.unshift(photo); this.currentTask.workorderLogs.unshift({ time: stamp, status: '照片回传', content: `${stage}照片已绑定时间、位置、人员水印`, operator: this.role }); this.auditLog('上传整改照片', '移动工单', '-', stage, `${photo.name} 已回传`) },
    addOfflineRecord() { const row = { id: `OFF-${Date.now()}`, type: '离线处理', content: '无网络现场记录已本地保存，待回到信号区同步', status: '待同步' }; this.currentTask.offlineRecords.unshift(row); this.currentTask.workorderLogs.unshift({ time: nowText(), status: '离线暂存', content: row.content, operator: '移动端' }); this.auditLog('离线暂存记录', '移动工单', '-', row.id, '弱网场景本地保存') },
    syncOfflineRecords() { this.currentTask.offlineRecords = this.offlineRecords.map((r) => ({ ...r, status: '已同步' })); if (!this.currentTask.offlineConflicts.length) this.currentTask.offlineConflicts.push({ id: `CF-${Date.now()}`, item: '整改备注', cloud: '云端旧备注', field: '现场最新备注', status: '待选择' }); this.currentTask.workorderLogs.unshift({ time: nowText(), status: '离线同步', content: '离线记录与云端工单合并，发现冲突时保留双版本', operator: '移动端' }); this.auditLog('同步离线记录', '移动工单', '待同步', '已同步', '现场最新记录合并到云端') },
    setWorkorderNetwork(status) { const old = this.currentTask.workorderNetwork; this.currentTask.workorderNetwork = status; this.auditLog('切换移动端网络', '移动工单', old, status, status === '离线' ? '进入山区弱网作业模式' : '恢复在线同步') },
    confirmSafetyBrief() { this.currentTask.safetyConfirmed = true; this.currentTask.workorderLogs.unshift({ time: nowText(), status: '安全交底', content: '现场人员已确认安全风险、防护要求和作业票据', operator: this.role }); this.auditLog('确认安全交底', '移动工单', '未确认', '已确认', '作业前安全确认') },
    rejectAssignedWorkorder(reason = '天气不满足') { const old = this.currentTask.workorderStatus; this.currentTask.workorderStatus = '待派单'; this.currentTask.workorderLogs.unshift({ time: nowText(), status: '拒单', content: `现场人员拒单：${reason}，退回主管重新派发`, operator: this.role }); this.auditLog('拒单并退回派发', '移动工单', old, '待派单', reason) },
    resolveOfflineConflict(choice = '保留现场版') { const conflict = this.currentTask.offlineConflicts.find((x) => x.status === '待选择'); if (!conflict) return; conflict.status = choice; this.currentTask.workorderLogs.unshift({ time: nowText(), status: '冲突处理', content: `${conflict.item}：${choice}，双版本记录保留审计`, operator: this.role }); this.auditLog('处理离线冲突', '移动工单', '待选择', choice, conflict.item) },
    submitAcceptance() { if (!this.workorderCreated) return; if (!this.rectificationPhotos.length) this.uploadRectificationPhoto('整改后'); this.updateWorkorder('待验收') },
    closeMobile() { if (!this.workorderCreated) return; this.updateWorkorder('已闭环') },
    completeCycleAndRestart() { this.closedCycles += 1; this.auditLog('审计归档', '权限与安全审计', '待归档', '已锁定', '完整链路归档并开始下一轮'); this.createTask({ line: this.currentTask?.line || '青云线', startTower: '#33', endTower: '#38', drone: this.currentTask?.drone || droneFleet[0].id, team: this.currentTask?.team || '班组A', priority: '普通' }) },
    launchScenario(appName) { this.selectedScenario = appName; this.auditLog('打开作业域', '平台控制台', '-', appName, '从线路作业域进入关联能力') },
    openCapability(capName) { this.selectedCapability = capName; this.auditLog('查看平台能力入口', '平台控制台', '-', capName, '查看接口、SDK或规则配置入口') },
    updateAlert(id, status) { const alert = this.alerts.find((x) => x.id === id); if (!alert) return; const old = alert.status; alert.status = status; this.auditLog('处理告警', '统一告警中心', old, status, alert.title); this.notify(`${alert.id} 已更新为${status}`) },
    updateAlertWithConfirm(id, status) { const alert = this.alerts.find((x) => x.id === id); if (!alert) return; if (['已关闭', '误报'].includes(status)) this.confirmHighRisk('关闭/标记告警', '统一告警中心', alert.status, status, alert.title, 'updateAlert', { id, status }); else this.updateAlert(id, status) },
    batchUpdateAlerts(ids, status) { ids.forEach((id) => this.updateAlert(id, status)); this.notify(`已批量更新 ${ids.length} 条告警`) },
    viewDefectStandard(name) { this.currentTask.knowledgeAction = `正在查看标准：${name}，可关联复核、报告和工单处置`; this.auditLog('查看缺陷标准', '缺陷知识库', '-', name, '从标准库进入缺陷定义与分级口径') },
    applySolution(level) { this.currentTask.knowledgeAction = `已引用${level}处置方案到报告门禁`; if (level === this.defectLevel || this.defectLevel === '未定级') this.currentTask.reportFixed = true; this.auditLog('引用处置方案', '缺陷知识库', '-', level, '处置方案写入报告建议和工单要求') },
    citeCase(caseName) { this.currentTask.knowledgeAction = `已引用典型案例：${caseName}`; this.auditLog('引用典型案例', '缺陷知识库', '-', caseName, '相似案例进入AI复核证据链和报告引用') },
    createSampleFromReview() { const sample = { id: `S-${Date.now()}`, source: `${this.currentTask.line}${this.selectedWaypoint?.tower || ''}`, type: this.reviewDecision.includes('误检') ? '误检' : (this.reviewBoxes.length ? '多框人工补标' : '漏检'), label: '待标注', status: '待审核', owner: '专家组', voltage: this.currentTask.range.includes('#31') ? '220kV' : '110kV', modality: this.reviewBoxes.length ? `可见光/红外多框补标 ${this.reviewBoxes.length}个` : '多源复核', admission: `误检/漏检/人工补框准入｜模型原始分数${this.reviewConfidence.total ?? '未运行'}%｜人工补框不改分` }; this.currentTask.samples.unshift(sample); this.currentTask.knowledgeAction = `已从复核结果生成候选样本 ${sample.id}`; this.auditLog('生成候选样本', '缺陷知识库', '-', sample.id, '复核多框结果进入待标注样本库并联动模型治理') },
    bulkLabelSamples() { this.currentTask.samples = this.currentTask.samples.map((s) => s.status === '待审核' ? { ...s, label: '绝缘子破损', status: '已标注' } : s); this.currentTask.knowledgeAction = '待审核样本已完成批量标注'; this.auditLog('批量标注样本', '缺陷知识库', '待审核', '已标注', '专家确认样本标签') },
    pushSamplesToTraining() { this.currentTask.samples = this.currentTask.samples.map((s) => ['待审核', '已标注'].includes(s.status) ? { ...s, label: s.label === '待标注' ? '绝缘子破损' : s.label, status: '已入训练集' } : s); const note = { id: `ITER-${Date.now()}`, text: `新增${this.currentTask.samples.filter((s) => s.status === '已入训练集').length}条样本，重点修复低角度绝缘子漏检与雨后反光误检` }; this.currentTask.modelIterationNotes.unshift(note); this.currentTask.knowledgeAction = note.text; this.auditLog('样本进入训练集', '缺陷知识库', '已标注', '已入训练集', note.text) },
    approveSample(id) { const sample = this.currentTask.samples.find((s) => s.id === id); if (!sample) return; const old = sample.status; sample.status = '已入训练集'; sample.label = sample.label === '待标注' ? '绝缘子破损' : sample.label; this.currentTask.knowledgeAction = `${sample.id} 已入训练集`; this.auditLog('样本审核入库', '缺陷知识库', old, sample.status, `${sample.source} ${sample.type}`) },
    exportData(type) { this.auditLog('导出数据', '报表与导出', '-', type, '按当前筛选条件导出'); this.notify(`${type} 导出任务已生成`) },
    confirmHighRisk(action, module, before, after, reason, effect = '', payload = {}) { this.confirmDialog = { action, module, before, after, reason: reason || '需要记录操作原因', effect, payload } },
    executeConfirm() { if (!this.confirmDialog) return; const c = this.confirmDialog; this.auditLog(c.action, c.module, c.before, c.after, c.reason); const effect = c.effect; const payload = c.payload || {}; this.confirmDialog = null; if (effect === 'rollbackWorkflow') this.rollbackWorkflow(payload.index, c.reason); if (effect === 'updateAlert') this.updateAlert(payload.id, payload.status); if (effect === 'rejectWorkorder') this.rejectWorkorder(); if (effect === 'closeWorkorder') this.closeMobile(); if (effect === 'deleteTask') this.deleteDraftTask(payload.id); },
    cancelConfirm() { this.confirmDialog = null; this.notify('已取消高危操作') },
    notify(message, type = 'success') { this.toast = { message, type, at: Date.now() }; window.setTimeout(() => { if (this.toast?.message === message) this.toast = null }, 2200) },
    deleteDraftTask(id) { const target = this.tasks.find((t) => t.id === id); if (!target || target.step > 0) return; this.tasks = this.tasks.filter((t) => t.id !== id); this.auditLog('删除草稿任务', '任务工作台', id, '已删除', '仅允许删除未进入链路的草稿任务'); if (this.selectedTask === id && this.tasks[0]) this.selectTask(this.tasks[0].id); this.notify('草稿任务已删除') },
    auditLog(action, module, before, after, reason) { this.audit.unshift({ time: nowText(), operator: action.includes('自动') ? '系统' : '当前用户', role: this.role, module, action, before: String(before), after: String(after), reason, ip: '10.24.8.21', locked: true }) }
  }
})
