<template>
  <PageHeader
    title="统一告警中心"
    desc="集中处置高危缺陷、节点离线、模型异常、超 SLA 等告警；所有确认、指派、关闭和误报动作自动写入审计日志，并支持一键跳转溯源处理。"
  >
    <LiveStatus />
  </PageHeader>

  <section class="card warn queue-note">
    <b>统一告警队列</b>
    <span>告警队列按当前工作区状态统计；模型原始分数仅在完成对应素材推理后写入告警证据。</span>
  </section>

  <section class="alert-kpis">
    <div class="alert-kpi danger-strip">
      <span>待处理告警</span>
      <strong>{{ openCount }}</strong>
      <p>危急 {{ levelCount('危急') }} / 严重 {{ levelCount('严重') }} / 一般 {{ levelCount('一般') }}</p>
      <em>其中超 SLA {{ timeoutCount }} 条</em>
      <div class="segbar"><i class="red" :style="{ width: `${segWidth('危急')}%` }"></i><i class="orange" :style="{ width: `${segWidth('严重')}%` }"></i><i class="blue" :style="{ width: `${segWidth('一般')}%` }"></i></div>
    </div>
    <div class="alert-kpi critical-card">
      <span>危急告警</span>
      <strong>{{ criticalOpen }}</strong>
      <p>距 SLA 超时仅剩 <b class="countdown">{{ criticalCountdown }}</b></p>
      <em>需立即响应处置</em>
    </div>
    <div class="alert-kpi">
      <span>平均响应时长</span>
      <strong>{{ averageResponse }}<span>分钟</span></strong>
      <p>按当前告警记录动态统计</p>
      <em>SLA达标率待计算</em>
      <div class="bar"><i class="green" style="width:92%"></i></div>
    </div>
    <div class="alert-kpi timeout-card">
      <span>超时告警</span>
      <strong>{{ timeoutCount }}</strong>
      <p>已升级至运维主管</p>
      <em>最长超期 {{ maxOverdue }} 分钟</em>
    </div>
  </section>

  <section class="tabs card compact-card">
    <button v-for="tab in tabs" :key="tab.key" :class="{ active: activeTab === tab.key }" @click="activeTab = tab.key">
      {{ tab.name }} <b>{{ tabCount(tab.key) }}</b>
    </button>
  </section>

  <section class="alert-workbench">
    <div class="card list-panel">
      <div class="toolbar upgraded-toolbar">
        <div class="left filters">
          <input v-model="keyword" class="search" placeholder="搜索编号、标题、任务、责任人" />
          <select v-model="levelFilter"><option value="全部">全部等级</option><option>危急</option><option>严重</option><option>一般</option><option>提示</option></select>
          <select v-model="statusFilter"><option value="全部">全部状态</option><option>待确认</option><option>待处理</option><option>已确认</option><option>已指派</option><option>处理中</option><option>已闭环</option><option>误报</option></select>
          <select v-model="timeFilter"><option value="今天">今天</option><option value="近7天">近7天</option><option value="近30天">近30天</option></select>
          <select v-model="ownerFilter"><option value="全部">全部责任人</option><option v-for="owner in ownerOptions" :key="owner">{{ owner }}</option></select>
        </div>
        <div class="right"><span class="small">已选 {{ selectedIds.length }} 条</span></div>
      </div>

      <div class="batch-bar">
        <button class="btn" :disabled="!selectedIds.length" @click="batch('已确认')">批量确认</button>
        <button class="btn yellow" :disabled="!selectedIds.length" @click="batch('已指派')">批量指派</button>
        <button class="btn green" @click="store.exportData('告警全量信息、处理记录与操作人')">导出告警</button>
        <span class="small">关闭和误报必须逐条核实并填写原因，不支持批量操作。</span>
      </div>

      <div v-if="filteredAlerts.length" class="alert-table-wrap">
        <table class="table alert-table">
          <thead>
            <tr>
              <th><input type="checkbox" :checked="pageAllChecked" @change="togglePage($event.target.checked)" /></th>
              <th>等级</th>
              <th>告警标题</th>
              <th>来源</th>
              <th>责任人</th>
              <th>SLA剩余</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="alert in filteredAlerts" :key="alert.id" :class="[{ 'row-active': selectedAlert?.id === alert.id }, { overdue: alert.timeout }]" @click="selectAlert(alert)">
              <td @click.stop><input type="checkbox" :checked="selectedIds.includes(alert.id)" @change="toggleSelect(alert.id, $event.target.checked)" /></td>
              <td><span class="level-badge" :class="levelClass(alert.level)">{{ alert.level }}</span></td>
              <td>
                <b>{{ alert.title }}</b>
                <p class="subline">来源任务 {{ alert.taskId }} · {{ alert.triggeredAgo }} 触发</p>
              </td>
              <td><button class="link-btn" @click.stop="jumpTo(alert.route)">{{ alert.source }}</button></td>
              <td>{{ alert.owner }}</td>
              <td><span :class="alert.timeout ? 'sla-danger' : 'sla-normal'">{{ alert.slaText }}</span></td>
              <td><span class="pill" :class="statusClass(alert.status)">{{ alert.status }}</span></td>
              <td><button class="btn" @click.stop="selectAlert(alert)">详情</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty">当前筛选条件下没有告警，请调整筛选或查看全部告警。</div>
    </div>

    <aside v-if="selectedAlert" class="card detail-panel">
      <div class="detail-head">
        <div>
          <h3>{{ selectedAlert.title }}</h3>
          <p>{{ selectedAlert.id }} · 触发时间 {{ selectedAlert.triggeredAt }} · 责任人 {{ selectedAlert.owner }}</p>
        </div>
        <div><span class="level-badge" :class="levelClass(selectedAlert.level)">{{ selectedAlert.level }}</span><span class="pill" :class="statusClass(selectedAlert.status)">{{ selectedAlert.status }}</span></div>
      </div>

      <div class="detail-grid">
        <div><b>关联任务</b><button class="link-btn" @click="jumpTo('tasks')">{{ selectedAlert.taskId }}</button></div>
        <div><b>关联线路</b><button class="link-btn" @click="jumpTo('assets')">{{ selectedAlert.line }}</button></div>
        <div><b>告警来源</b><button class="link-btn" @click="jumpTo(selectedAlert.route)">{{ selectedAlert.source }}</button></div>
        <div><b>SLA截止</b><span :class="selectedAlert.timeout ? 'sla-danger' : 'sla-normal'">{{ selectedAlert.slaDeadline }}｜{{ selectedAlert.slaText }}</span></div>
      </div>

      <div class="advice-box">
        <h4>告警说明</h4>
        <p>{{ selectedAlert.description }}</p>
        <h4>分级处置建议</h4>
        <ol><li v-for="item in selectedAlert.suggestions" :key="item">{{ item }}</li></ol>
      </div>

      <div class="evidence-box">
        <h4>证据 / 附件</h4>
        <div class="evidence-grid">
          <div v-for="item in selectedAlert.evidence" :key="item.label"><b>{{ item.label }}</b><span>{{ item.value }}</span></div>
        </div>
      </div>

      <div class="timeline-box">
        <h4>处理时间线</h4>
        <div v-for="item in selectedAlert.timeline" :key="item" class="timeline-row"><i></i><span>{{ item }}</span></div>
      </div>

      <label class="remark-label">处理备注<textarea v-model="remark" placeholder="关闭、误报或处理完成前请填写处理原因，作为审计留痕。"></textarea></label>

      <div class="action-zone">
        <button class="btn green" @click="processSelected('处理中')">开始处理</button>
        <button class="btn green" @click="processSelected('已闭环')">处理完成</button>
        <button class="btn" @click="processSelected('已指派')">指派责任人</button>
        <button class="btn" @click="jumpTo(selectedAlert.route)">跳转关联页面</button>
        <button class="btn red" @click="dangerSelected('误报')">标记误报</button>
        <button class="btn red" @click="dangerSelected('已关闭')">关闭告警</button>
      </div>
      <p class="small escalation">升级规则：危急告警 2 小时未响应，自动升级至运维主管；4 小时未闭环，触发高级告警并抄送安全负责人。</p>
    </aside>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const tabs = [
  { key: '全部', name: '全部告警' },
  { key: '缺陷告警', name: '缺陷告警' },
  { key: '节点告警', name: '节点告警' },
  { key: '模型告警', name: '模型告警' },
  { key: '系统告警', name: '系统告警' }
]
const activeTab = ref('全部')
const keyword = ref('')
const levelFilter = ref('全部')
const statusFilter = ref('全部')
const timeFilter = ref('今天')
const ownerFilter = ref('全部')
const selectedIds = ref([])
const remark = ref('')

const enrichedAlerts = computed(() => store.alerts.map((alert) => ({ ...alert, ...alertPreset(alert) })))
const sortedAlerts = computed(() => [...enrichedAlerts.value].sort((a, b) => {
  const levelOrder = { 危急: 0, 严重: 1, 一般: 2, 提示: 3 }
  return (levelOrder[a.level] ?? 9) - (levelOrder[b.level] ?? 9) || (a.triggerMinutes ?? 999) - (b.triggerMinutes ?? 999)
}))
const filteredAlerts = computed(() => sortedAlerts.value.filter((alert) => {
  const text = `${alert.id} ${alert.title} ${alert.owner} ${alert.taskId} ${alert.source}`.toLowerCase()
  return (activeTab.value === '全部' || alert.category === activeTab.value)
    && (levelFilter.value === '全部' || alert.level === levelFilter.value)
    && (statusFilter.value === '全部' || alert.status === statusFilter.value)
    && (ownerFilter.value === '全部' || alert.owner === ownerFilter.value)
    && text.includes(keyword.value.toLowerCase())
}))
const selectedAlert = ref(sortedAlerts.value[0])
watch(filteredAlerts, (rows) => { if (!rows.find((row) => row.id === selectedAlert.value?.id)) selectedAlert.value = rows[0] || null })
const openCount = computed(() => enrichedAlerts.value.filter((a) => !['已闭环', '已关闭', '误报'].includes(a.status)).length)
const averageResponse = computed(() => { const rows = enrichedAlerts.value.filter((x) => Number.isFinite(Number(x.responseMinutes))); return rows.length ? Math.round(rows.reduce((a,x)=>a+Number(x.responseMinutes),0)/rows.length) : '—' })
const criticalOpen = computed(() => enrichedAlerts.value.filter((a) => a.level === '危急' && !['已闭环', '已关闭', '误报'].includes(a.status)).length)
const timeoutCount = computed(() => enrichedAlerts.value.filter((a) => a.timeout).length)
const criticalCountdown = computed(() => enrichedAlerts.value.find((a) => a.level === '危急')?.slaText?.replace('剩余 ', '') || '2h12m')
const maxOverdue = computed(() => Math.max(...enrichedAlerts.value.map((a) => a.overdueMinutes || 0), 0))
const ownerOptions = computed(() => [...new Set(enrichedAlerts.value.map((alert) => alert.owner))])
const pageAllChecked = computed(() => filteredAlerts.value.length > 0 && filteredAlerts.value.every((alert) => selectedIds.value.includes(alert.id)))

function alertPreset(alert) {
  const presets = {
    'AL-001': {
      category: '缺陷告警', taskId: 'PI-20260626-001', line: '青云线#31', route: 'review', triggeredAt: '09:42', triggeredAgo: '10分钟前', triggerMinutes: 10, slaDeadline: '2026-06-26 14:00', slaText: '剩余 2h12m', overdueMinutes: 0,
      description: `告警处置：青云线#31存在疑似异常。当前可核验模型原始分数为${store.modelOutput ? `${store.modelOutput.percentage}%` : '尚未运行'}；危急定级仍需人工确认。`,
      suggestions: ['跳转至AI复核工作台，人工确认缺陷等级与证据。', '确认严重或危急后派发紧急工单，通知现场班组按SLA到场。', '处置完成后同步更新线路健康状态，并闭环告警。', '若判定为误检，标注后进入误检候选样本库。'],
      evidence: [{ label: '缺陷缩略图', value: '当前任务以可见光推理为主；红外融合需绑定同航点原始数据' }, { label: '模型原始分数', value: store.modelOutput ? `${store.modelOutput.percentage}% / ${store.modelOutput.model}` : '尚未运行推理' }, { label: '规则命中', value: 'R-INS-GRADE-001' }],
      timeline: ['09:42 系统自动触发告警', '09:45 班组长确认告警', '09:50 指派给班组A', '当前：处理中']
    },
    'AL-002': {
      category: '节点告警', taskId: 'PI-20260626-001', line: '边缘节点 E-03', route: 'edge', triggeredAt: '09:18', triggeredAgo: '36分钟前', triggerMinutes: 36, slaDeadline: '2026-06-26 09:42', slaText: '已超时 12m', overdueMinutes: 12,
      description: '边缘节点 E-03 心跳中断，离线36分钟，存在素材补传和边缘推理排队风险。',
      suggestions: ['跳转边缘节点管理页查看最后心跳、离线位置和补传队列。', '指派AI管理员检查节点网络、电源和缓存队列。', '恢复后优先补传高危任务素材，避免报告门禁等待。'],
      evidence: [{ label: '最后心跳', value: '09:18 / 离线36分钟' }, { label: '待补传', value: '248张素材' }, { label: '节点位置', value: '青云线山区边缘站点' }],
      timeline: ['09:18 节点心跳异常', '09:32 系统生成严重告警', '09:45 已指派AI管理员', '当前：处理中']
    },
    'AL-003': {
      category: '缺陷告警', taskId: 'PI-20260626-001', line: '青云线#31', route: 'material', triggeredAt: '09:46', triggeredAgo: '8分钟前', triggerMinutes: 8, slaDeadline: '2026-06-26 18:00', slaText: '剩余 8h06m', overdueMinutes: 0,
      description: '素材质检发现IMG_4836曝光不足，可能影响AI复核证据完整性。',
      suggestions: ['跳转素材管理页查看素材质量血缘。', '生成重拍任务并绑定WP-31航点。', '素材补传完成后重新进入AI复核。'],
      evidence: [{ label: '素材质量', value: '曝光不足 / GPS正常' }, { label: '关联航点', value: 'WP-31' }, { label: '联动动作', value: '报告门禁等待素材补齐' }],
      timeline: ['09:46 素材质检失败', '09:47 生成提示告警', '当前：待处理']
    },
    'AL-004': {
      category: '模型告警', taskId: 'PI-20260626-001', line: '模型运行监控', route: 'governance', triggeredAt: '09:55', triggeredAgo: '3分钟前', triggerMinutes: 3, slaDeadline: '2026-06-26 12:00', slaText: '剩余 1h48m', overdueMinutes: 0,
      description: '灰度模型误检率接近阈值，需检查近期低质量样本和回归集表现。',
      suggestions: ['跳转模型治理页查看版本指标和灰度策略。', '检查误检样本是否已进入候选库。', '必要时暂停灰度并回退至稳定版本。'],
      evidence: [{ label: '模型版本', value: '候选模型未进入灰度' }, { label: '异常指标', value: '验收门禁未通过，保持阻断' }, { label: '触发阈值', value: '高危召回优先，低质样本需门禁' }],
      timeline: ['09:55 模型指标异常', '09:56 告警进入模型治理队列']
    },
    'AL-005': {
      category: '系统告警', taskId: 'SYS-AUDIT-0626', line: '权限与安全审计', route: 'audit', triggeredAt: '09:59', triggeredAgo: '5分钟前', triggerMinutes: 5, slaDeadline: '2026-06-26 18:00', slaText: '剩余 7h55m', overdueMinutes: 0,
      description: '检测到审计日志导出动作，涉及操作人、IP、处理原因等敏感信息，需二次确认和导出留痕。',
      suggestions: ['跳转权限与安全审计页核对导出范围。', '确认导出人员权限和导出目的。', '导出后自动记录审批原因、操作人和时间。'],
      evidence: [{ label: '导出类型', value: '审计日志' }, { label: '敏感字段', value: '操作人/IP/处理原因' }, { label: '安全策略', value: '二次确认 + 按数据处理活动分层留存' }],
      timeline: ['09:59 导出动作触发', '10:00 进入系统告警队列', '当前：待确认']
    }
  }
  return presets[alert.id] || presets['AL-001']
}

function levelCount(level) { return enrichedAlerts.value.filter((a) => a.level === level && !['已闭环', '已关闭', '误报'].includes(a.status)).length }
function segWidth(level) { const total = Math.max(openCount.value, 1); return Math.round(levelCount(level) / total * 100) }
function tabCount(key) { return key === '全部' ? enrichedAlerts.value.length : enrichedAlerts.value.filter((alert) => alert.category === key).length }
function levelClass(level) { return { 危急: 'red', 严重: 'orange', 一般: 'blue', 提示: 'gray' }[level] || 'gray' }
function statusClass(status) { return { 待确认: 'red', 待处理: 'yellow', 已确认: 'blue', 已指派: 'blue', 处理中: 'yellow', 已闭环: 'green', 已关闭: 'green', 误报: 'gray' }[status] || 'gray' }
function togglePage(checked) { const ids = filteredAlerts.value.map((alert) => alert.id); selectedIds.value = checked ? [...new Set([...selectedIds.value, ...ids])] : selectedIds.value.filter((id) => !ids.includes(id)) }
function toggleSelect(id, checked) { selectedIds.value = checked ? [...new Set([...selectedIds.value, id])] : selectedIds.value.filter((item) => item !== id) }
function selectAlert(alert) { selectedAlert.value = alert; remark.value = '' }
function batch(status) { store.batchUpdateAlerts(selectedIds.value, status); selectedIds.value = [] }
function processSelected(status) {
  if (!selectedAlert.value) return
  store.updateAlert(selectedAlert.value.id, status)
  selectedAlert.value = enrichedAlerts.value.find((alert) => alert.id === selectedAlert.value.id) || selectedAlert.value
  remark.value = ''
}
function dangerSelected(status) {
  if (!selectedAlert.value) return
  const reason = remark.value || `${selectedAlert.value.title}：${status}处理`
  store.confirmHighRisk(status === '误报' ? '标记告警误报' : '关闭告警', '统一告警中心', selectedAlert.value.status, status, reason, 'updateAlert', { id: selectedAlert.value.id, status })
}
function jumpTo(route) { router.push({ name: route || 'alerts' }) }
</script>

<style scoped>
.alert-kpis { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:16px; }
.alert-kpi { background:#fff; border:1px solid #e2e8f0; border-radius:20px; padding:18px; box-shadow:0 10px 24px rgba(15,23,42,.06); position:relative; overflow:hidden; }
.alert-kpi > span { color:#64748b; font-size:13px; font-weight:700; }
.alert-kpi strong { display:block; font-size:40px; line-height:1.1; margin:10px 0 4px; letter-spacing:-.06em; }
.alert-kpi strong span { font-size:16px; margin-left:4px; letter-spacing:0; }
.alert-kpi p, .alert-kpi em { margin:0; color:#64748b; font-style:normal; line-height:1.6; }
.danger-strip { border-left:6px solid #ef4444; }
.critical-card { background:#fff1f2; border-color:#fecdd3; }
.critical-card strong, .countdown { color:#dc2626; }
.timeout-card { background:#fff7ed; border-color:#fed7aa; }
.timeout-card strong { color:#f97316; }
.segbar { display:flex; height:10px; background:#eaf0f6; border-radius:999px; overflow:hidden; margin-top:12px; }
.segbar i { display:block; height:100%; }
.segbar .red { background:#ef4444; }
.segbar .orange { background:#f97316; }
.segbar .blue { background:#2563eb; }
.compact-card { padding:12px; margin-top:16px; }
.tabs { display:flex; flex-wrap:wrap; gap:10px; }
.tabs button { border:1px solid #dbeafe; background:#f8fbff; color:#475569; border-radius:14px; padding:10px 14px; font-weight:900; cursor:pointer; }
.tabs button.active { background:#2563eb; border-color:#2563eb; color:#fff; }
.tabs b { display:inline-grid; place-items:center; min-width:22px; height:22px; border-radius:999px; background:rgba(15,23,42,.08); margin-left:4px; font-size:12px; }
.alert-workbench { display:grid; grid-template-columns:minmax(0,1.2fr) minmax(420px,.8fr); gap:18px; margin-top:16px; align-items:start; }
.upgraded-toolbar { align-items:flex-start; }
.filters select { border:1px solid #dbe4f0; border-radius:14px; padding:11px 12px; background:#fff; color:#0f172a; }
.batch-bar { display:flex; flex-wrap:wrap; align-items:center; gap:8px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:16px; padding:12px; margin-bottom:12px; }
.alert-table-wrap { overflow:auto; }
.alert-table th:first-child, .alert-table td:first-child { width:42px; }
.alert-table tr { cursor:pointer; }
.alert-table tr.overdue { background:#fff1f2; }
.alert-table b { color:#0f172a; }
.subline { margin:5px 0 0; color:#64748b; font-size:12px; }
.level-badge { display:inline-flex; align-items:center; justify-content:center; border-radius:999px; padding:6px 10px; color:#fff; font-weight:900; font-size:12px; white-space:nowrap; }
.level-badge.red { background:#dc2626; }
.level-badge.orange { background:#f97316; }
.level-badge.blue { background:#2563eb; }
.level-badge.gray { background:#64748b; }
.link-btn { border:0; background:transparent; color:#2563eb; font-weight:900; cursor:pointer; padding:0; }
.sla-danger { color:#dc2626; font-weight:900; }
.sla-normal { color:#047857; font-weight:900; }
.detail-panel { position:sticky; top:16px; }
.detail-head { display:flex; justify-content:space-between; gap:12px; align-items:flex-start; border-bottom:1px solid #dbe4f0; padding-bottom:14px; margin-bottom:14px; }
.detail-head h3 { margin:0 0 8px; font-size:20px; }
.detail-head p { margin:0; color:#64748b; }
.detail-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-bottom:14px; }
.detail-grid div { background:#f8fafc; border:1px solid #e2e8f0; border-radius:14px; padding:12px; }
.detail-grid b { display:block; margin-bottom:6px; color:#0f172a; }
.advice-box, .evidence-box, .timeline-box { border-radius:18px; border:1px solid #bfdbfe; background:#eff6ff; padding:14px; margin-top:12px; }
.advice-box h4, .evidence-box h4, .timeline-box h4 { margin:0 0 10px; }
.advice-box p { margin:0 0 10px; }
.advice-box ol { padding-left:20px; margin:0; color:#475569; line-height:1.7; }
.evidence-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px; }
.evidence-grid div { background:#fff; border:1px solid #dbe4f0; border-radius:14px; padding:10px; }
.evidence-grid b { display:block; font-size:12px; margin-bottom:5px; }
.evidence-grid span { color:#475569; font-size:13px; line-height:1.5; }
.timeline-row { display:flex; gap:10px; align-items:flex-start; color:#475569; margin:8px 0; }
.timeline-row i { width:9px; height:9px; border-radius:999px; background:#2563eb; margin-top:7px; flex:0 0 auto; }
.remark-label { display:block; margin-top:12px; font-weight:900; color:#0f172a; }
.remark-label textarea { display:block; width:100%; min-height:84px; margin-top:8px; border:1px solid #dbe4f0; border-radius:14px; padding:12px; resize:vertical; }
.action-zone { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
.escalation { margin-top:12px; border-top:1px dashed #cbd5e1; padding-top:10px; }
@media (max-width: 1180px) { .alert-kpis, .alert-workbench, .detail-grid, .evidence-grid { grid-template-columns:1fr; } .detail-panel { position:static; } }
.queue-note{display:flex;gap:10px;align-items:flex-start;margin-bottom:16px}.queue-note b{white-space:nowrap}.queue-note span{color:#7c2d12;line-height:1.65}
</style>
