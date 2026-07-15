<template>
  <PageHeader
    title="边缘节点管理"
    desc="扩展规划配置：展示端边云节点、离线补传与模型操作交互，当前未连接真实无人机或边缘设备。"
  >
    <LiveStatus />
  </PageHeader>

  <section class="panel planning-notice"><b>边缘环境接入状态</b><span>已登记机型与网关职责；运行指标在设备完成接入与心跳认证后生成。</span></section>

  <section class="panel edge-hero">
    <div>
      <h3>三级算力路由策略</h3>
      <p>机载端实时告警 → 场站边缘预处理过滤 → 云端深度分析与训练，分层降低带宽与算力成本。</p>
    </div>
    <div class="route-chain">
      <span>机载端秒级识别</span><i />
      <span>边缘预处理</span><i />
      <span>云端深度推理</span><i />
      <span>模型回灌</span>
    </div>
  </section>

  <section class="node-grid">
    <article
      v-for="node in nodes"
      :key="node.id"
      class="node-card"
      :class="nodeClass(node)"
    >
      <div class="node-head">
        <div>
          <h3>{{ node.name }}</h3>
          <p>{{ node.location }}</p>
        </div>
        <span class="pill" :class="node.online ? 'green' : 'red'">{{ node.online ? '在线' : '离线' }}</span>
      </div>

      <div class="node-kv">
        <b>最后心跳</b><span :class="node.online ? '' : 'danger-text'">{{ node.heartbeat }}</span>
        <b>算力负载</b>
        <span>
          {{ node.computeLabel }}
          <span class="load-inline" :class="loadClass(node.load)"><i :style="{ width: `${node.load}%` }" /></span>
        </span>
        <b>业务数据</b><span>{{ node.processed }} 张已处理｜<strong :class="node.pending ? 'danger-text' : ''">{{ node.pending }} 张待补传</strong></span>
        <b>模型版本</b>
        <span>
          {{ node.model }}
          <em class="version-tag" :class="node.versionLag ? 'lag' : 'latest'">{{ node.versionLag ? `落后 ${node.versionLag} 个版本` : '最新' }}</em>
        </span>
        <b>健康评分</b><span>{{ node.health }} 分｜{{ node.health < 70 ? '需排查' : '稳定' }}</span>
        <b>核心职责</b><span>{{ node.job }}</span>
      </div>

      <div class="inline-actions">
        <button class="btn" :disabled="!canOperate || !node.online" @click="openPush(node)">远程推送</button>
        <button v-if="node.type !== 'cloud'" class="btn red" :disabled="!canOperate || !node.online" @click="openRollback(node)">版本回滚</button>
        <button v-else class="btn yellow" :disabled="!canOperate" @click="openGray(node)">下发灰度策略</button>
        <button class="btn green" @click="goGovernance(node)">查看版本</button>
      </div>
      <p v-if="!canOperate" class="permission-note">当前角色仅可查看节点状态，模型推送/回滚需 AI 管理员权限。</p>
      <p v-else-if="!node.online" class="permission-note">节点离线，联网后自动同步推送；禁止立即回滚。</p>
    </article>
  </section>

  <section v-if="operationPanel" class="panel op-panel">
    <div class="toolbar">
      <div>
        <h3>{{ operationPanel.action }}：{{ operationPanel.node.name }}</h3>
        <p class="small">高危运维操作必须填写原因，确认后写入节点事件和审计日志。</p>
      </div>
      <button class="btn" @click="operationPanel = null">取消</button>
    </div>
    <div class="form-grid">
      <label>
        目标模型版本
        <select v-model="operationForm.version">
          <option>规划模型-D</option>
          <option>规划模型-D-gray</option>
          <option>规划模型-C</option>
          <option>规划轻量模型-D</option>
        </select>
      </label>
      <label>
        操作原因
        <input v-model="operationForm.reason" placeholder="例如：灰度验证通过 / 节点稳定性回退" />
      </label>
    </div>
    <button class="btn dark" :disabled="!operationForm.reason" @click="submitOperation">确认执行并留痕</button>
  </section>

  <section class="grid g2 section-gap">
    <div class="card offline-card">
      <div class="toolbar">
        <div>
          <h3>离线补传管理</h3>
          <p class="small">以 E-03 为例展示山区弱网场景下的断点续传、优先级和冲突处理。</p>
        </div>
        <span class="pill red">E-03 离线 {{ offlineNode.offlineMinutes }}m</span>
      </div>
      <div class="offline-overview">
        <div><b>{{ offlineNode.pending }}</b><span>待补传素材</span></div>
        <div><b>{{ offlineProgress }}</b><span>已同步</span></div>
        <div><b>{{ syncPercent }}%</b><span>同步进度</span></div>
        <div><b>12m</b><span>预计耗时</span></div>
      </div>
      <div class="bar"><i class="green" :style="{ width: `${syncPercent}%` }" /></div>
      <div class="priority-grid">
        <div class="priority red"><b>第一优先级</b><span>危急 / 严重缺陷素材 + 现场整改回执</span></div>
        <div class="priority yellow"><b>第二优先级</b><span>普通缺陷素材、工单记录</span></div>
        <div class="priority gray"><b>第三优先级</b><span>常规巡检素材、日志数据</span></div>
      </div>
      <div class="check pass"><i>✓</i><span>联网同步默认以现场最新数据为准，云端保留冲突历史版本，支持人工比对合并。</span></div>
      <button class="btn red" @click="triggerOfflineFallback">触发离线降级演练</button>
      <button class="btn green" @click="syncOfflineQueue">执行断点续传测试</button>
      <button class="btn" @click="router.push('/material')">查看待补传素材</button>
    </div>

    <div class="card routing-card">
      <h3>算力调度规则</h3>
      <div class="rule-list">
        <div><b>常规巡检链路</b><span>机载端初筛高危告警 → 边缘过滤低价值素材 → 云端最终复核归档，带宽占用降低 70%。</span></div>
        <div><b>高危实时响应</b><span>机载端识别到危急缺陷立即本地告警，无需等待回传，保障秒级响应。</span></div>
        <div><b>过载自动调度</b><span>单场站算力不足时，任务自动路由至相邻场站或云端集群。</span></div>
        <div><b>离线自动降级</b><span>节点断网自动切换本地缓存模式，联网后断点续传，不影响现场作业。</span></div>
      </div>
    </div>
  </section>

  <section class="grid g2 section-gap">
    <div class="card">
      <div class="toolbar">
        <div>
          <h3>节点事件记录</h3>
          <p class="small">节点状态变化、推送、回滚和算力告警同步写入审计日志。</p>
        </div>
        <button class="btn" @click="router.push('/audit')">去审计页查看</button>
      </div>
      <table class="table">
        <thead><tr><th>时间</th><th>节点</th><th>事件类型</th><th>详情</th><th>操作人</th></tr></thead>
        <tbody>
          <tr v-for="event in eventLogs" :key="`${event.time}-${event.node}-${event.type}`" :class="event.type.includes('离线') || event.type.includes('告警') ? 'row-warn' : ''">
            <td>{{ event.time }}</td><td>{{ event.node }}</td><td>{{ event.type }}</td><td>{{ event.detail }}</td><td>{{ event.operator }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="card market-card">
      <div class="toolbar">
        <div>
          <h3>边缘应用市场</h3>
          <p class="small">除可见光模型外，可按节点能力推送红外、视频和外力破坏应用。</p>
        </div>
        <span class="pill blue">输电巡检能力底座</span>
      </div>
      <div class="app-grid">
        <div v-for="app in edgeApps" :key="app.name" class="edge-app">
          <b>{{ app.name }}</b>
          <span>{{ app.desc }}</span>
          <button class="btn" :disabled="!canOperate" @click="pushEdgeApp(app)">推送到边缘</button>
        </div>
      </div>
      <div class="batch-box">
        <h4>批量运维能力</h4>
        <p>支持多节点批量推送模型、批量重启、批量配置规则，适配后续大规模场站部署。</p>
        <button class="btn" :disabled="!canOperate" @click="batchOps('批量推送模型')">批量推送模型</button>
        <button class="btn yellow" :disabled="!canOperate" @click="batchOps('批量重启节点')">批量重启节点</button>
        <button class="btn green" :disabled="!canOperate" @click="batchOps('批量配置规则')">批量配置规则</button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const canOperate = computed(() => store.role === 'AI管理员')

const nodes = ref([
  {
    id: 'D-01', type: 'drone', name: '机载端 D-01', location: '挂载于 M350-H30T-01', online: true,
    heartbeat: '刚刚', computeLabel: 'CPU 52%', load: 52, processed: 186, pending: 0,
    model: '轻量检测模型（待准入）', versionLag: 0, health: 93, job: '最高危缺陷本地秒级告警，弱网时保留现场缓存'
  },
  {
    id: 'E-02', type: 'edge', name: '场站边缘 E-02', location: '青云线 #30 杆塔旁基站', online: true,
    heartbeat: '18秒前', computeLabel: 'GPU 68%', load: 68, processed: 842, pending: 12,
    model: '区域检测模型（待准入）', versionLag: 0, health: 88, job: '批量预处理、低质素材过滤、边缘模型路由'
  },
  {
    id: 'E-03', type: 'edge', name: '场站边缘 E-03', location: '东岭线山口临时基站', online: false,
    heartbeat: '已离线 36 分钟', offlineMinutes: 36, computeLabel: '--', load: 0, processed: 394, pending: 248,
    model: '稳定模型（待部署）', versionLag: 1, health: 58, job: '离线缓存、断点补传、待补传素材优先级调度'
  },
  {
    id: 'C-01', type: 'cloud', name: '云端中心 C-01', location: '云端调度与模型训练中心', online: true,
    heartbeat: '6秒前', computeLabel: 'GPU 集群 42%', load: 42, processed: 2386, pending: 0,
    model: '训练与模型注册环境', versionLag: 0, health: 96, job: '深度推理、模型训练、全量数据归档、全局调度'
  }
])

const eventLogs = ref([
  { time: '17:24', node: 'E-03', type: '节点离线', detail: '心跳中断，进入离线缓存模式，已生成节点告警', operator: '系统' },
  { time: '16:10', node: 'E-02', type: '模型推送', detail: '规划模型-D推送交互完成（运行事件）', operator: 'AI 管理员' },
  { time: '15:42', node: 'D-01', type: '算力告警', detail: 'GPU 利用率超过 90%，自动路由至 E-02', operator: '系统' }
])

const edgeApps = [
  { name: '红外热斑分析', desc: '端侧热斑快速告警，危急缺陷优先上报' },
  { name: '视频结构化', desc: '通道入侵、施工机械、异物悬挂抽帧分析' },
  { name: '外力破坏检测', desc: '树障、吊车、施工风险自动识别' }
]

const operationPanel = ref(null)
const operationForm = reactive({ version: '规划模型-D', reason: '' })
const offlineProgress = ref(0)
const offlineNode = computed(() => nodes.value.find((node) => node.id === 'E-03') || nodes.value[2])
const syncPercent = computed(() => Math.min(100, Math.round((offlineProgress.value / Math.max(1, offlineNode.value.pending)) * 100)))

function loadClass(load) {
  if (load >= 90) return 'red'
  if (load >= 80) return 'yellow'
  return 'green'
}
function nodeClass(node) {
  if (!node.online) return 'offline'
  if (node.load >= 80) return 'overload'
  return 'online'
}
function openPush(node) {
  operationPanel.value = { action: '远程模型推送', node }
  operationForm.version = node.type === 'drone' ? '规划轻量模型-D' : '规划模型-D'
  operationForm.reason = ''
}
function openRollback(node) {
  operationPanel.value = { action: '版本回滚', node }
  operationForm.version = '规划模型-C'
  operationForm.reason = ''
}
function openGray(node) {
  operationPanel.value = { action: '下发灰度策略', node }
  operationForm.version = '规划模型-D-gray'
  operationForm.reason = ''
}
function submitOperation() {
  const { action, node } = operationPanel.value
  const before = node.model
  node.model = operationForm.version
  node.versionLag = action.includes('回滚') ? 1 : 0
  const type = action.includes('回滚') ? '模型回滚' : action
  const detail = `${before} → ${operationForm.version}｜原因：${operationForm.reason}`
  eventLogs.value.unshift({ time: store.liveAt.slice(0, 5), node: node.id, type, detail, operator: store.role })
  store.auditLog(type, '边缘节点管理', before, operationForm.version, operationForm.reason)
  store.notify(`${node.name} ${type}已记录`)
  operationPanel.value = null
}
function triggerOfflineFallback() {
  store.edgeFallback = true
  eventLogs.value.unshift({ time: store.liveAt.slice(0, 5), node: 'E-03', type: '离线降级', detail: '切换本地缓存模式，危急素材优先回传', operator: '系统' })
  store.auditLog('触发边缘降级', '边缘节点', '实时推理', '离线缓存', 'E-03断网，危急数据优先回传')
  store.notify('E-03 已进入离线缓存模式')
}
function syncOfflineQueue() {
  offlineProgress.value = Math.min(offlineNode.value.pending, offlineProgress.value + 62)
  eventLogs.value.unshift({ time: store.liveAt.slice(0, 5), node: 'E-03', type: '断点续传', detail: `已同步 ${offlineProgress.value}/${offlineNode.value.pending} 张，优先回传危急素材`, operator: '系统' })
  store.auditLog('离线补传同步', '边缘节点', '待补传', `${offlineProgress.value}张`, '按危急/严重缺陷优先级补传')
}
function goGovernance(node) {
  store.auditLog('查看节点模型版本', '边缘节点管理', '-', node.model, node.id)
  router.push('/governance')
}
function pushEdgeApp(app) {
  eventLogs.value.unshift({ time: store.liveAt.slice(0, 5), node: 'E-02', type: '边缘应用推送', detail: `${app.name} 已加入推送队列`, operator: store.role })
  store.auditLog('推送边缘应用', '边缘节点管理', '-', app.name, '通过边缘应用市场下发')
  store.notify(`${app.name} 已加入推送队列`)
}
function batchOps(action) {
  eventLogs.value.unshift({ time: store.liveAt.slice(0, 5), node: '多节点', type: action, detail: 'D-01、E-02、C-01 已进入批量运维队列', operator: store.role })
  store.auditLog(action, '边缘节点管理', '-', '已提交', '多节点批量运维')
  store.notify(`${action} 已提交`)
}
</script>

<style scoped>
.planning-notice{display:flex;gap:12px;align-items:flex-start;border-left:5px solid #f59e0b;background:#fffbeb}.planning-notice b{color:#92400e;white-space:nowrap}.planning-notice span{color:#78350f;line-height:1.65}
.edge-hero { display:flex; align-items:center; justify-content:space-between; gap:18px; margin-bottom:16px; }
.edge-hero h3 { margin:0 0 8px; }
.edge-hero p { margin:0; color:#64748b; }
.route-chain { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.route-chain span { background:#eff6ff; color:#2563eb; border-radius:999px; padding:9px 12px; font-weight:900; font-size:13px; }
.route-chain i { width:22px; height:2px; background:#93c5fd; }
.node-grid { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:16px; }
.node-card { border:1px solid #e2e8f0; border-radius:20px; padding:18px; background:#fff; box-shadow:0 14px 34px rgba(15,23,42,.07); }
.node-card.online { border-left:5px solid #22c55e; background:#f0fdf4; }
.node-card.offline { border-left:5px solid #ef4444; background:#fef2f2; }
.node-card.overload { border-left:5px solid #f59e0b; background:#fffbeb; }
.node-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; }
.node-head h3 { margin:0 0 6px; }
.node-head p { margin:0; color:#64748b; font-size:13px; line-height:1.45; }
.node-kv { display:grid; grid-template-columns:82px minmax(0,1fr); gap:10px; margin:16px 0; font-size:13px; color:#475569; }
.node-kv b { color:#0f172a; }
.danger-text { color:#b91c1c; font-weight:900; }
.load-inline { display:block; height:8px; background:#e5edf7; border-radius:999px; overflow:hidden; margin-top:6px; }
.load-inline i { display:block; height:100%; border-radius:999px; }
.load-inline.green i { background:#22c55e; }
.load-inline.yellow i { background:#f59e0b; }
.load-inline.red i { background:#ef4444; }
.version-tag { display:inline-block; font-style:normal; border-radius:999px; padding:3px 7px; font-size:11px; font-weight:900; margin-left:6px; }
.version-tag.latest { background:#dcfce7; color:#047857; }
.version-tag.lag { background:#fff7ed; color:#c2410c; }
.permission-note { margin:6px 0 0; color:#64748b; font-size:12px; line-height:1.5; }
.op-panel { margin-top:16px; }
.offline-overview { display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); gap:10px; margin:12px 0; }
.offline-overview div { background:#fff; border:1px solid #e5e7eb; border-radius:14px; padding:12px; }
.offline-overview b { display:block; font-size:24px; }
.offline-overview span { color:#64748b; font-size:12px; }
.priority-grid { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px; margin:14px 0; }
.priority { border-radius:14px; padding:12px; border:1px solid #e5e7eb; }
.priority b { display:block; margin-bottom:5px; }
.priority span { color:#64748b; font-size:12px; line-height:1.45; }
.priority.red { background:#fef2f2; border-color:#fecaca; }
.priority.yellow { background:#fffbeb; border-color:#fed7aa; }
.priority.gray { background:#f8fafc; }
.rule-list { display:grid; gap:10px; }
.rule-list div { border:1px solid #dbeafe; background:#eff6ff; border-radius:14px; padding:13px; }
.rule-list b { display:block; margin-bottom:4px; }
.rule-list span { color:#475569; font-size:13px; line-height:1.55; }
.row-warn { background:#fff7ed; }
.app-grid { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px; }
.edge-app { border:1px solid #dbeafe; border-radius:14px; padding:12px; background:#f8fbff; }
.edge-app b { display:block; }
.edge-app span { display:block; color:#64748b; font-size:12px; min-height:42px; margin:6px 0; line-height:1.45; }
.batch-box { margin-top:14px; padding:14px; border-radius:16px; background:#f8fafc; border:1px solid #e5e7eb; }
.batch-box h4 { margin:0 0 6px; }
.batch-box p { margin:0 0 8px; color:#64748b; }
.section-gap { margin-top:16px; }
@media (max-width: 1320px) { .node-grid { grid-template-columns:repeat(2, minmax(0,1fr)); } .edge-hero { align-items:flex-start; flex-direction:column; } }
@media (max-width: 900px) { .node-grid, .offline-overview, .priority-grid, .app-grid { grid-template-columns:1fr; } }
</style>
