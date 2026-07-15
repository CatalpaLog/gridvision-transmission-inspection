<template>
  <PageHeader
    title="报表与导出"
    desc="日报、周报、月报按线路、班组和时间筛选，支持报告、工单、审计日志导出。"
  >
    <div class="header-actions">
      <LiveStatus />
      <span class="freshness">工作区实时统计与受控导出</span>
      <button class="btn" @click="refreshData">刷新数据</button>
      <button class="btn green" @click="exportCustomReport">导出自定义报表</button>
    </div>
  </PageHeader>

  <section class="card warn report-disclaimer">
    <b>报表与数据导出</b>
    <span>报表按当前工作区任务、工单、审计和模型评测记录汇总；所有导出操作保留筛选口径与操作审计。</span>
  </section>

  <section class="metrics-grid">
    <article v-for="metric in reportMetrics" :key="metric.key" class="card metric-card" :class="metric.tone">
      <div class="metric-head">
        <span class="small">{{ metric.name }}</span>
        <button class="info-dot" :title="metric.formula">i</button>
      </div>
      <div class="metric-value">{{ metric.value }}</div>
      <p>{{ metric.note }}</p>
      <span class="trend" :class="metric.trendType">{{ metric.trend }}</span>
      <div class="bar semantic-bar" :class="metric.semantic">
        <i :class="metric.color" :style="{ width: metric.progress + '%' }"></i>
      </div>
      <p class="small source">数据源：{{ metric.source }}</p>
    </article>
  </section>

  <section class="card section-gap">
    <div class="toolbar report-titlebar">
      <div>
        <h3>报表工作台</h3>
        <p class="small">筛选条件会联动顶部指标、报表列表与导出记录，保证查看口径和导出口径一致。</p>
      </div>
      <div class="right action-stack">
        <div class="audit-tip">所有导出操作均记录审计日志：导出人、时间、筛选范围、导出格式。</div>
        <div>
          <button class="btn green" @click="exportByType('报告导出 PDF')">报告导出 PDF</button>
          <button class="btn" @click="exportByType('工单导出 Excel')">工单导出 Excel</button>
          <button class="btn yellow" :disabled="!canExportAudit" @click="exportByType('审计日志加密包')">审计日志导出</button>
        </div>
      </div>
    </div>

    <div class="export-explain">
      <div><b>报告导出 PDF</b><span>正式汇报与存档，不可编辑。</span></div>
      <div><b>工单导出 Excel</b><span>二次统计、绩效加工和SLA复盘。</span></div>
      <div><b>审计日志导出</b><span>加密压缩包，仅运维主管/安全审计员可导出。</span></div>
    </div>

    <div class="tabs">
      <button v-for="tab in reportTabs" :key="tab" :class="{ active: activeTab === tab }" @click="selectTab(tab)">{{ tab }}</button>
    </div>

    <div class="filter-panel">
      <select v-model="filters.time" class="search">
        <option>今日</option>
        <option>本周</option>
        <option>本月</option>
        <option>自定义</option>
      </select>
      <select v-model="filters.line" class="search">
        <option>全部线路</option>
        <option>青云线</option>
        <option>东岭线</option>
        <option>云栖线</option>
      </select>
      <select v-model="filters.team" class="search">
        <option>全部班组</option>
        <option>班组A</option>
        <option>班组B</option>
        <option>班组C</option>
      </select>
      <input v-if="filters.time === '自定义'" v-model="filters.customRange" class="search" placeholder="例：2026-06-01 至 2026-06-27" />
      <span class="pill gray">当前筛选：{{ filterText }}</span>
      <button class="btn" @click="showMetricSpec = !showMetricSpec">口径说明</button>
      <button class="btn green" @click="subscribeReport">订阅报表</button>
    </div>

    <div v-if="showMetricSpec" class="spec-card">
      <div v-for="item in metricSpecs" :key="item.name">
        <b>{{ item.name }}</b>
        <span>{{ item.desc }}</span>
      </div>
    </div>

    <div class="report-workspace">
      <div class="report-list">
        <div class="toolbar compact">
          <div class="left"><input v-model="keyword" class="search" placeholder="搜索编号、线路、班组、异常原因" /></div>
          <div class="right"><span class="small">已选 {{ selectedRows.length }} 条</span><button class="btn" @click="togglePageSelect">{{ allCurrentSelected ? '取消本页' : '选择本页' }}</button><button class="btn green" :disabled="!selectedRows.length" @click="exportSelected">导出选中</button></div>
        </div>
        <table class="table report-table">
          <thead>
            <tr>
              <th><input type="checkbox" :checked="allCurrentSelected" @change="togglePageSelect" /></th>
              <th>编号</th>
              <th>类型/周期</th>
              <th>范围</th>
              <th>{{ activeTab === '审计报表' ? '高危动作' : '关键指标' }}</th>
              <th>异常判断</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filteredRows" :key="row.id" :class="[{ abnormal: row.abnormal }, selectedReport?.id === row.id ? 'row-active' : '']">
              <td><input type="checkbox" :checked="selectedIds.includes(row.id)" @change="toggleRow(row.id)" /></td>
              <td><b>{{ row.id }}</b></td>
              <td><span class="pill gray">{{ row.type }}</span><p class="small">{{ row.range }}</p></td>
              <td><b>{{ row.line }}</b><p class="small">{{ row.team }}</p></td>
              <td>{{ row.mainMetric }}</td>
              <td><span class="pill" :class="row.abnormal ? 'red' : 'green'">{{ row.abnormal ? row.reason : '正常' }}</span></td>
              <td><button class="btn" @click="previewReport(row)">预览</button></td>
            </tr>
          </tbody>
        </table>
      </div>

      <aside v-if="selectedReport" class="preview-panel">
        <div class="toolbar compact">
          <div>
            <h3>报表预览</h3>
            <p class="small">{{ selectedReport.id }}｜{{ selectedReport.type }}｜{{ selectedReport.range }}</p>
          </div>
          <span class="pill" :class="selectedReport.abnormal ? 'red' : 'green'">{{ selectedReport.abnormal ? '存在异常' : '指标正常' }}</span>
        </div>
        <div class="preview-block">
          <h4>{{ previewTitle }}</h4>
          <div class="preview-grid">
            <div v-for="item in previewCards" :key="item.label">
              <span>{{ item.label }}</span>
              <b>{{ item.value }}</b>
            </div>
          </div>
          <p>{{ previewSummary }}</p>
          <div class="deep-links">
            <button class="btn" @click="go('assets')">查看线路资产</button>
            <button class="btn" @click="go('tasks')">查看任务</button>
            <button class="btn" @click="go('review')">回到AI复核</button>
          </div>
        </div>
        <div v-if="selectedReport.abnormal" class="preview-block warn-block">
          <b>异常提醒</b>
          <p>{{ selectedReport.reason }}，建议从报表预览下钻定位责任线路、班组和关联任务。</p>
        </div>
      </aside>
    </div>
  </section>

  <section class="grid g2 section-gap">
    <div class="card">
      <div class="toolbar compact"><div><h3>自定义报表生成</h3><p class="small">选择指标、维度与时间范围，生成可复用模板。</p></div><button class="btn green" @click="saveTemplate">保存模板</button></div>
      <div class="custom-grid">
        <label v-for="item in customMetrics" :key="item"><input v-model="selectedMetrics" type="checkbox" :value="item" /> {{ item }}</label>
      </div>
      <div class="form-grid mini-form">
        <div class="form-field"><label>统计维度</label><select v-model="template.dimension"><option>按线路</option><option>按班组</option><option>按缺陷等级</option></select></div>
        <div class="form-field"><label>推送频率</label><select v-model="template.frequency"><option>每日</option><option>每周</option><option>每月</option></select></div>
      </div>
    </div>
    <div class="card ai">
      <div class="toolbar compact"><div><h3>报表订阅与自动推送</h3><p class="small">用于运维主管日常巡检复盘，推送记录同步审计。</p></div><span class="pill green">已配置 {{ subscriptions.length }} 条</span></div>
      <div v-for="item in subscriptions" :key="item.name" class="subscription-row">
        <b>{{ item.name }}</b><span>{{ item.frequency }}｜{{ item.channel }}｜{{ item.scope }}</span>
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
const reportTabs = ['运营报表', '工单报表', '审计报表']
const activeTab = ref('运营报表')
const keyword = ref('')
const selectedIds = ref([])
const selectedReport = ref(null)
const showMetricSpec = ref(false)
const filters = reactive({ time: '本月', line: '全部线路', team: '全部班组', customRange: '' })
const template = reactive({ dimension: '按线路', frequency: '每日' })
const selectedMetrics = ref(['巡检覆盖率', '闭环率', '作业成本', 'AI建议采纳率'])

const customMetrics = ['巡检覆盖率', '缺陷发现率', '闭环率', '平均处理时长', 'AI建议采纳率', 'SLA达标率', '高危动作数']
const subscriptions = ref([
  { name: '运维主管日报', frequency: '每日 08:30', channel: '系统消息', scope: '全部线路' },
  { name: '班组周报', frequency: '每周一 09:00', channel: '邮箱', scope: '班组A / 班组B' }
])

const metricSpecs = [
  { name: '巡检覆盖率', desc: '已完成巡检杆塔数 / 计划巡检杆塔数，统计周期内任务闭环则计入。' },
  { name: '缺陷发现率', desc: '有效缺陷数 / 巡检杆塔数，仅统计人工确认后的正式缺陷。' },
  { name: '高危响应时长', desc: '危急缺陷确认时间至工单派发时间的平均耗时。' },
  { name: '闭环率', desc: '已闭环工单 / 应闭环工单，统计周期内到期工单计入分母。' },
  { name: 'AI建议采纳率', desc: '人工确认采纳的AI建议数量 / AI总建议数量，对齐模型治理口径。' }
]

const baseRows = [
  { id: 'R-DAY-0626', tab: '运营报表', type: '日报', range: '2026-06-26', line: '青云线', team: '班组A', mainMetric: '覆盖率96%｜闭环率82%', abnormal: true, reason: '缺陷率超标', timeRank: 3 },
  { id: 'R-WEEK-26', tab: '运营报表', type: '周报', range: '第26周', line: '全部线路', team: '全部班组', mainMetric: '覆盖率91%｜闭环率88%', abnormal: false, reason: '', timeRank: 2 },
  { id: 'R-MON-06', tab: '运营报表', type: '月报', range: '2026-06', line: '全部线路', team: '全部班组', mainMetric: '覆盖率94%｜闭环率90%', abnormal: false, reason: '', timeRank: 1 },
  { id: 'WO-WEEK-A', tab: '工单报表', type: '周报', range: '第26周', line: '青云线', team: '班组A', mainMetric: '工单12单｜超时1单｜SLA 92%', abnormal: true, reason: '存在超时工单', timeRank: 3 },
  { id: 'WO-MON-06', tab: '工单报表', type: '月报', range: '2026-06', line: '全部线路', team: '全部班组', mainMetric: '工单47单｜平均闭环22.1h', abnormal: false, reason: '', timeRank: 2 },
  { id: 'AU-DAY-0626', tab: '审计报表', type: '日报', range: '2026-06-26', line: '全部线路', team: '运维主管', mainMetric: '高危动作5次｜越权0次', abnormal: false, reason: '', timeRank: 3 },
  { id: 'AU-WEEK-26', tab: '审计报表', type: '周报', range: '第26周', line: '全部线路', team: '安全审计员', mainMetric: '导出8次｜删除2次｜二次确认100%', abnormal: true, reason: '高危导出频次升高', timeRank: 2 }
]

const metricPreset = computed(() => {
  const isQingyun = filters.line === '青云线'
  const isTeamA = filters.team === '班组A'
  const base = activeTab.value === '工单报表' ? 88 : activeTab.value === '审计报表' ? 99 : 94
  return {
    coverage: isQingyun ? 96 : base,
    defectRate: isQingyun ? 7.2 : 6.3,
    closeRate: isTeamA ? 94 : activeTab.value === '工单报表' ? 87 : 90,
    duration: activeTab.value === '工单报表' ? 26.4 : isTeamA ? 18.6 : 22.1,
    aiAdoption: isQingyun ? 91.4 : 89.2
  }
})

const reportMetrics = computed(() => {
  const m = metricPreset.value
  const durationProgress = Math.min(100, Math.round((24 / Math.max(m.duration, 1)) * 100))
  const defectProgress = Math.min(100, Math.round((m.defectRate / 10) * 100))
  return [
    { key: 'coverage', name: '巡检覆盖率', value: `${m.coverage}%`, note: `${filters.time}｜已巡检杆塔数 / 计划杆塔数`, trend: '较上月 +2%', trendType: 'good', progress: m.coverage, color: 'green', semantic: 'positive', source: '任务台账 + 资产台账', formula: '已完成巡检杆塔数 / 计划巡检杆塔数' },
    { key: 'defect', name: '缺陷发现率', value: `${m.defectRate}‰`, note: '有效缺陷数 / 巡检杆塔数', trend: '较上月 +0.8‰｜高于行业均值', trendType: 'warn', progress: defectProgress, color: m.defectRate > 5 ? 'yellow' : 'green', semantic: 'reverse', source: 'AI复核 + 人工定级', formula: '人工确认后的正式缺陷数 / 巡检杆塔数' },
    { key: 'close', name: '闭环率', value: `${m.closeRate}%`, note: '已闭环工单 / 应闭环工单', trend: '较上月 +5%', trendType: 'good', progress: m.closeRate, color: 'green', semantic: 'positive', source: '移动工单', formula: '已闭环工单 / 应闭环工单' },
    { key: 'duration', name: '平均处理时长', value: `${m.duration}h`, note: '目标 24h 内闭环，越短越好', trend: m.duration <= 24 ? '较上月缩短 3.2h' : '超目标 10%', trendType: m.duration <= 24 ? 'good' : 'bad', progress: durationProgress, color: m.duration <= 24 ? 'green' : 'red', semantic: 'reverse', source: '工单流转日志', formula: '工单完成时间 - 派发时间' },
    { key: 'ai', name: 'AI建议采纳率', value: `${m.aiAdoption}%`, note: '人工确认AI建议数 / AI总建议数', trend: '较 v0.6 +2.1%', trendType: 'good', progress: m.aiAdoption, color: 'purple', semantic: 'positive', tone: 'ai-tone', source: '模型治理 + AI复核', formula: '人工采纳建议数 / AI总建议数' }
  ]
})

const filteredRows = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return baseRows
    .filter((row) => row.tab === activeTab.value)
    .filter((row) => filters.line === '全部线路' || row.line === filters.line || row.line === '全部线路')
    .filter((row) => filters.team === '全部班组' || row.team === filters.team || row.team === '全部班组')
    .filter((row) => !kw || Object.values(row).some((value) => String(value).toLowerCase().includes(kw)))
    .sort((a, b) => b.timeRank - a.timeRank)
})

const selectedRows = computed(() => filteredRows.value.filter((row) => selectedIds.value.includes(row.id)))
const allCurrentSelected = computed(() => filteredRows.value.length > 0 && filteredRows.value.every((row) => selectedIds.value.includes(row.id)))
const filterText = computed(() => `${filters.line}｜${filters.team}｜${filters.time === '自定义' ? filters.customRange || '自定义时间' : filters.time}`)
const canExportAudit = computed(() => ['运维主管', '安全审计员'].includes(store.role))
const previewTitle = computed(() => selectedReport.value?.tab === '工单报表' ? '工单履约明细' : selectedReport.value?.tab === '审计报表' ? '审计动作分布' : '运营日报概览')
const previewCards = computed(() => {
  if (!selectedReport.value) return []
  if (selectedReport.value.tab === '工单报表') return [{ label: '工单量', value: '12单' }, { label: '超时', value: '1单' }, { label: 'SLA达标', value: '92%' }]
  if (selectedReport.value.tab === '审计报表') return [{ label: '高危动作', value: '5次' }, { label: '二次确认', value: '100%' }, { label: '越权事件', value: '0次' }]
  return [{ label: '任务', value: '8条' }, { label: '缺陷', value: '6处' }, { label: '风险提醒', value: '3条' }]
})
const previewSummary = computed(() => selectedReport.value?.tab === '运营报表'
  ? '包含当日任务清单、缺陷分布、工单进展和风险提醒，支持从线路、任务和缺陷继续下钻。'
  : selectedReport.value?.tab === '工单报表'
    ? '包含班组工单明细、超时清单、闭环排行和SLA达标情况。'
    : '包含操作日志统计、高危动作分布、权限越权事件和导出记录。')

function selectTab(tab) { activeTab.value = tab; selectedIds.value = []; selectedReport.value = filteredRows.value[0] || null }
function toggleRow(id) { selectedIds.value = selectedIds.value.includes(id) ? selectedIds.value.filter((item) => item !== id) : [...selectedIds.value, id] }
function togglePageSelect() { selectedIds.value = allCurrentSelected.value ? [] : filteredRows.value.map((row) => row.id) }
function previewReport(row) { selectedReport.value = row; store.notify(`已打开${row.id}预览`) }
function exportByType(type) { store.exportData(`${type}｜${filterText.value}`) }
function exportSelected() { store.exportData(`${activeTab.value}选中${selectedRows.value.length}条｜${filterText.value}`) }
function exportCustomReport() { store.exportData(`自定义报表｜${selectedMetrics.value.join('、')}｜${filterText.value}`) }
function refreshData() { store.liveTick += 1; store.notify(`报表数据已按${filterText.value}刷新`) }
function subscribeReport() { subscriptions.value.unshift({ name: `${activeTab.value}订阅`, frequency: template.frequency, channel: '系统消息/邮箱', scope: filterText.value }); store.notify('报表订阅已保存') }
function saveTemplate() { store.notify(`自定义模板已保存：${template.dimension}｜${selectedMetrics.value.length}项指标`) }
function go(page) { router.push(`/${page}`) }
</script>

<style scoped>
.header-actions { display:flex; align-items:center; justify-content:flex-end; gap:10px; flex-wrap:wrap; }
.freshness { color:#64748b; font-size:12px; background:#f8fafc; border:1px solid #dbe4f0; border-radius:999px; padding:7px 10px; }
.metrics-grid { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:16px; }
.metric-card { min-height:210px; }
.metric-card.ai-tone { background:#f5f3ff; border-color:#ddd6fe; }
.metric-head { display:flex; justify-content:space-between; align-items:center; }
.info-dot { width:24px; height:24px; border:0; border-radius:999px; background:#eaf2ff; color:#2563eb; font-weight:900; cursor:help; }
.metric-value { font-size:34px; font-weight:900; letter-spacing:-.04em; margin:10px 0 6px; }
.trend { display:inline-flex; border-radius:999px; padding:5px 10px; margin:6px 0; font-size:12px; font-weight:900; }
.trend.good { background:#dcfce7; color:#047857; }
.trend.warn { background:#fff7ed; color:#c2410c; }
.trend.bad { background:#fee2e2; color:#b91c1c; }
.bar i.purple { background:#8b5cf6; }
.semantic-bar.reverse { background:linear-gradient(90deg, #dcfce7, #fff7ed, #fee2e2); }
.source { margin-top:8px !important; }
.section-gap { margin-top:16px; }
.action-stack { align-items:flex-end !important; flex-direction:column; }
.audit-tip { color:#64748b; font-size:12px; }
.export-explain { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:12px; margin:12px 0 16px; }
.export-explain div { background:#f8fafc; border:1px solid #e2e8f0; border-radius:14px; padding:12px; }
.export-explain b { display:block; margin-bottom:4px; }
.export-explain span { color:#64748b; font-size:13px; }
.tabs { display:flex; gap:10px; margin:10px 0 14px; }
.tabs button { border:0; border-radius:999px; padding:10px 18px; background:#f1f5f9; color:#64748b; font-weight:900; cursor:pointer; }
.tabs button.active { background:#2563eb; color:#fff; box-shadow:0 10px 24px rgba(37,99,235,.24); }
.filter-panel { display:flex; gap:10px; flex-wrap:wrap; align-items:center; background:#f8fafc; border:1px solid #e2e8f0; border-radius:18px; padding:14px; margin-bottom:16px; }
.spec-card { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px; margin-bottom:16px; }
.spec-card div { background:#eff6ff; border:1px solid #bfdbfe; border-radius:14px; padding:12px; }
.spec-card b { display:block; margin-bottom:4px; }
.spec-card span { color:#475569; font-size:13px; }
.report-workspace { display:grid; grid-template-columns:minmax(0, 1.5fr) minmax(340px, .75fr); gap:16px; }
.report-list, .preview-panel { background:#fff; border:1px solid #e2e8f0; border-radius:18px; padding:16px; }
.compact { margin-bottom:10px; }
.report-table td, .report-table th { vertical-align:top; }
.report-table tr.abnormal { background:#fff7ed; }
.report-table tr.row-active { outline:2px solid #93c5fd; outline-offset:-2px; }
.preview-block { border:1px solid #e2e8f0; border-radius:16px; padding:14px; margin-top:12px; background:#f8fafc; }
.preview-grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; margin:10px 0; }
.preview-grid div { background:#fff; border:1px solid #e2e8f0; border-radius:12px; padding:10px; }
.preview-grid span { display:block; color:#64748b; font-size:12px; }
.preview-grid b { font-size:20px; }
.deep-links { display:flex; flex-wrap:wrap; gap:8px; }
.warn-block { background:#fff7ed; border-color:#fdba74; }
.custom-grid { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px; margin:12px 0; }
.custom-grid label { background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px; font-weight:800; }
.mini-form { margin-top:12px; }
.subscription-row { display:flex; justify-content:space-between; gap:12px; padding:12px 0; border-bottom:1px solid #e2e8f0; color:#64748b; }
.subscription-row b { color:#0f172a; }
@media (max-width: 1250px) { .metrics-grid { grid-template-columns:repeat(2, minmax(0,1fr)); } .report-workspace, .export-explain, .spec-card { grid-template-columns:1fr; } }
.report-disclaimer{display:flex;gap:10px;align-items:flex-start;margin-bottom:16px}.report-disclaimer b{white-space:nowrap}.report-disclaimer span{color:#7c2d12;line-height:1.65}
</style>
