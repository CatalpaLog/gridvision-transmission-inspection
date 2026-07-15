<template>
  <PageHeader
    title="运营数据驾驶舱"
    desc="上方主链路展示当前任务进度；本页展示全局运营数据，也可切换查看当前任务的成本、风险和质量表现。"
  >
    <div class="header-actions">
      <LiveStatus />
      <div class="freshness-note">
        <b>数据时效</b>
        <span>核心业务指标实时更新，运营报表每日凌晨全量重算</span>
      </div>
      <button class="btn" @click="refreshData">刷新数据</button>
      <button class="btn green" @click="exportDashboard">导出报表</button>
    </div>
  </PageHeader>

  <section class="command-panel">
    <div class="scope-bar">
      <div>
        <b>运营视角</b>
        <span>{{ scope === 'global' ? '全局运营用于调度决策，覆盖全部线路、班组和告警。' : '当前任务用于微观溯源，展示选中任务的成本、风险、质量和SLA。' }}</span>
      </div>
      <div class="scope-toggle" role="group" aria-label="驾驶舱数据视角切换">
        <button :class="{ active: scope === 'global' }" @click="scope = 'global'">全局运营</button>
        <button :class="{ active: scope === 'task' }" @click="scope = 'task'">当前任务</button>
      </div>
    </div>

    <div class="filter-strip">
      <label>时间范围<select v-model="filters.range"><option>今日</option><option>本周</option><option>本月</option><option>自定义</option></select></label>
      <label>线路范围<select v-model="filters.line"><option>全部线路</option><option>青云线</option><option>东岭线</option><option>云栖线</option></select></label>
      <label>班组范围<select v-model="filters.team"><option>全部班组</option><option>班组A</option><option>班组B</option><option>班组C</option></select></label>
      <div class="custom-export">
        <span>自定义导出指标</span>
        <label v-for="item in exportMetricOptions" :key="item"><input v-model="exportMetrics" type="checkbox" :value="item" />{{ item }}</label>
        <button class="btn" @click="exportCustomDashboard">导出自定义报表</button>
      </div>
    </div>

    <div class="kpi-grid">
      <button
        v-for="metric in coreMetrics"
        :key="metric.key"
        class="metric-card"
        :class="metric.tone"
        :title="metric.formula"
        @click="drill(metric.route, metric.drillText)"
      >
        <div class="metric-head">
          <span>{{ metric.name }}</span>
          <i title="统计口径与数据源">i</i>
        </div>
        <strong>{{ metric.value }}</strong>
        <p>{{ metric.scope }}</p>
        <div class="trend" :class="metric.trendType">{{ metric.trend }}</div>
        <div class="progress" :class="metric.progressType">
          <span :class="metric.barClass" :style="{ width: metric.progress + '%' }"></span>
        </div>
        <small class="progress-caption">{{ metric.progressCaption }}</small>
      </button>
    </div>
  </section>

  <section class="analysis-grid section-gap">
    <div class="card roi-card">
      <div class="section-title">
        <div>
          <h3>成本与 ROI 分析</h3>
          <p>{{ scope === 'global' ? '把飞行、航点、素材、人审和重飞统一换算成单线路成本，判断投入产出是否合理。' : '当前任务按机型、航点、素材质检、人审和重拍轮次拆解，便于定位成本异常。' }}</p>
        </div>
        <span class="badge-soft">成本价值</span>
      </div>
      <div class="cost-relation">
        {{ costRelationText }}
      </div>
      <div class="stacked-bar" aria-label="成本结构占比">
        <span class="drone" :style="{ width: costShares.drone + '%' }">机型 {{ costShares.drone }}%</span>
        <span class="route" :style="{ width: costShares.route + '%' }">航点 {{ costShares.route }}%</span>
        <span class="review" :style="{ width: costShares.review + '%' }">素材人审 {{ costShares.review }}%</span>
        <span class="refly" :style="{ width: costShares.refly + '%' }">重飞 {{ costShares.refly }}%</span>
      </div>
      <div class="cost-table">
        <div><span>单架次综合成本</span><b>¥{{ viewCost.total }}</b><em>100%</em></div>
        <div><span>机型成本</span><b>¥{{ viewCost.drone }}</b><em>{{ costShares.drone }}%</em></div>
        <div><span>航点成本</span><b>¥{{ viewCost.route }}</b><em>{{ costShares.route }}%</em></div>
        <div><span>素材与人审</span><b>¥{{ viewCost.review }}</b><em>{{ costShares.review }}%</em></div>
        <div><span>重飞冗余</span><b>¥{{ viewCost.refly }}</b><em>{{ costShares.refly }}%</em></div>
      </div>
      <div class="benefit-grid">
        <div><b>{{ scope === 'global' ? '42%' : '38%' }}</b><span>人工复核效率测算<br />基于候选量、无效素材过滤率与人审工时参数</span></div>
        <div><b>{{ scope === 'global' ? '11%' : '9%' }}</b><span>重飞率下降<br />素材质检 + 航线预校验减少无效架次</span></div>
        <div><b>{{ scope === 'global' ? '85%' : '76%' }}</b><span>高危发现时效测算<br />基于任务入库、候选生成与人工确认链路参数</span></div>
      </div>
      <div class="roi-summary">
        <b>{{ scope === 'global' ? '中性场景 ROI 测算' : '当前任务成本结论' }}</b>
        <span>{{ scope === 'global' ? '单条 20km 线路年巡检成本节省约 12.8 万元，投资回收期约 14 个月。' : '当前任务成本主要来自航点与机型，若重拍素材继续增加，应优先检查航线安全距离和采集质量。' }}</span>
      </div>
    </div>

    <div class="card risk-card">
      <div class="section-title">
        <div>
          <h3>高危风险看板</h3>
          <p>{{ scope === 'global' ? '安全优先，高危缺陷和超时告警直接作为调度入口。' : '当前任务展示缺陷风险、SLA进度和下一处置入口。' }}</p>
        </div>
        <span class="badge-soft danger">风险调度</span>
      </div>
      <div class="risk-levels">
        <button class="risk-level critical" @click="drill('alerts', '查看危急告警')"><b>{{ riskCount.critical }}</b><span>危急</span></button>
        <button class="risk-level severe" @click="drill('alerts', '查看严重告警')"><b>{{ riskCount.severe }}</b><span>严重</span></button>
        <button class="risk-level normal" @click="drill('alerts', '查看一般告警')"><b>{{ riskCount.normal }}</b><span>一般</span></button>
      </div>
      <div class="top-risk">
        <div class="risk-title"><span>🚨</span><b>{{ topRisk.title }}</b><i>{{ topRisk.level }}</i></div>
        <p>责任人：{{ topRisk.owner }}｜触发时间：{{ topRisk.time }}</p>
        <p>距 SLA 超时剩余：<strong>{{ topRisk.slaLeft }}</strong></p>
        <div class="inline-actions">
          <button class="btn red" @click="drill('alerts', '进入告警中心处置高危项')">一键处置</button>
          <button class="btn" @click="drill('review', '跳转 AI 复核确认缺陷')">进入复核</button>
        </div>
      </div>
      <div class="risk-links">
        <button @click="drill('alerts', '缺陷类告警')">缺陷类告警 → 统一告警中心</button>
        <button @click="drill('edge', '节点离线告警')">节点离线告警 → 边缘节点管理</button>
        <button @click="drill('governance', '模型异常告警')">模型异常告警 → 模型治理</button>
      </div>
    </div>
  </section>

  <section class="trend-grid section-gap">
    <div class="card trend-card">
      <div class="section-title">
        <div>
          <h3>{{ scope === 'global' ? '近 7 日运营趋势' : '当前任务链路趋势' }}</h3>
          <p>{{ scope === 'global' ? '柱状图代表每日巡检任务量，折线代表缺陷闭环率。' : '柱状图代表任务节点完成度，折线代表素材/复核质量表现。' }}</p>
        </div>
        <span class="badge-soft">趋势分析</span>
      </div>
      <div class="chart-legend">
        <span><i class="legend-bar"></i>柱状 = {{ scope === 'global' ? '巡检任务量' : '节点完成度' }}</span>
        <span><i class="legend-line"></i>折线 = {{ scope === 'global' ? '缺陷闭环率' : '质量通过率' }}</span>
        <span class="legend-alert"><i></i>红点 = 异常波动</span>
      </div>
      <svg class="trend-chart" viewBox="0 0 700 260" role="img" aria-label="近7日巡检任务量和闭环率趋势图">
        <line x1="42" y1="214" x2="670" y2="214" class="axis" />
        <line x1="42" y1="24" x2="42" y2="214" class="axis" />
        <g v-for="(point, index) in activeTrendData" :key="point.day">
          <rect :x="70 + index * 86" :y="214 - point.tasks * chartScale" width="34" :height="point.tasks * chartScale" rx="8" :class="point.anomaly ? 'bar-task anomaly' : 'bar-task'" />
          <text :x="87 + index * 86" y="234" text-anchor="middle" class="chart-label">{{ point.day }}</text>
          <text :x="87 + index * 86" :y="206 - point.tasks * chartScale" text-anchor="middle" class="chart-value">{{ point.tasks }}</text>
        </g>
        <polyline :points="trendLinePoints" class="line-rate" />
        <circle v-for="point in trendLineDots" :key="point.x" :cx="point.x" :cy="point.y" r="5" :class="point.anomaly ? 'line-dot anomaly' : 'line-dot'" />
        <foreignObject x="354" y="28" width="306" height="70">
          <div class="event-note"><b>模型观察窗口</b><br />持续观察误检率、人工改判率、闭环率与平均复核时长，未通过门禁不得扩大流量。</div>
        </foreignObject>
        <foreignObject v-if="anomalyNote" x="110" y="84" width="250" height="54">
          <div class="anomaly-note">{{ anomalyNote }}</div>
        </foreignObject>
      </svg>
    </div>

    <div class="card rank-card">
      <div class="section-title">
        <div>
          <h3>短板排行榜</h3>
          <p>定位高风险线路与低效率班组，支持管理决策。</p>
        </div>
        <span class="badge-soft">排行定位</span>
      </div>
      <div class="rank-block">
        <h4>线路缺陷率 Top5</h4>
        <button v-for="line in lineRanks" :key="line.name" :title="`跳转资产台账，筛选${line.name}`" @click="drill('assets', `查看${line.name}资产详情`)">
          <span>{{ line.name }}</span><b>{{ line.rate }}</b><em>{{ line.note }}</em>
        </button>
      </div>
      <div class="rank-block">
        <h4>班组闭环效率排行</h4>
        <button v-for="team in teamRanks" :key="team.name" :title="`跳转任务工作台，筛选${team.name}`" @click="drill('tasks', `查看${team.name}任务闭环表现`)">
          <span>{{ team.name }}</span><b>{{ team.hours }}</b><em>{{ team.note }}</em>
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const scope = ref('global')
const filters = ref({ range: '本月', line: '全部线路', team: '全部班组' })
const exportMetricOptions = ['覆盖率', '闭环率', '成本', 'AI采纳率', '告警', '排行']
const exportMetrics = ref(['覆盖率', '闭环率', '成本', '告警'])

const taskMaterialTotal = computed(() => Math.max(1, store.materialQueue.length))
const taskMaterialPassRate = computed(() => Math.round((store.materialQueue.filter((m) => /通过/.test(m.qc)).length / taskMaterialTotal.value) * 100))
const taskAiAdoption = computed(() => (store.defectLevel && store.defectLevel !== '未定级' ? 91.0 : 72.5))
const taskClosureRate = computed(() => (store.currentTask?.mobileClosed ? 100 : store.currentTask?.workorderCreated ? 45 : 0))

const taskRouteCost = computed(() => store.routeWaypoints.length * 65)
const taskReviewCost = computed(() => store.materialQueue.length * 18 + store.dashboard.reviewMinutes * 6)
const taskReflyCost = computed(() => Math.max(180, store.materialQueue.filter((m) => !/通过/.test(m.qc)).length * 90))

const viewCost = computed(() => {
  if (scope.value === 'task') {
    const total = store.selectedDrone.cost + taskRouteCost.value + taskReviewCost.value + taskReflyCost.value
    const towers = Math.max(3.2, store.routeWaypoints.length / 1.5)
    return {
      drone: store.selectedDrone.cost,
      route: taskRouteCost.value,
      review: taskReviewCost.value,
      refly: taskReflyCost.value,
      total,
      unit: Math.round(total / towers),
      towers: Number(towers.toFixed(1))
    }
  }
  return { drone: 390, route: 585, review: 216, refly: 360, total: 1551, unit: 382, towers: 4.1 }
})

const percent = (value, total = viewCost.value.total) => Math.max(5, Math.round((value / total) * 100))
const costShares = computed(() => {
  const raw = {
    drone: percent(viewCost.value.drone),
    route: percent(viewCost.value.route),
    review: percent(viewCost.value.review),
    refly: percent(viewCost.value.refly)
  }
  const delta = 100 - Object.values(raw).reduce((sum, item) => sum + item, 0)
  raw.refly = Math.max(5, raw.refly + delta)
  return raw
})

const costRelationText = computed(() => `单架次可覆盖约 ${viewCost.value.towers} 基杆塔，折算单位作业成本 ¥${viewCost.value.unit} / 杆塔；堆叠占比按下方明细金额四舍五入计算。`)

const openAlertPool = computed(() => store.alerts.filter((a) => !['已闭环', '已关闭', '误报'].includes(a.status)))
const currentTaskAlerts = computed(() => openAlertPool.value.filter((a) => a.title.includes(store.currentTask?.line || '青云线') || a.title.includes('#31')))
const activeAlerts = computed(() => (scope.value === 'task' ? currentTaskAlerts.value : openAlertPool.value))

const riskCount = computed(() => ({
  critical: activeAlerts.value.filter((a) => a.level === '危急').length,
  severe: activeAlerts.value.filter((a) => a.level === '严重').length,
  normal: activeAlerts.value.filter((a) => ['一般', '提示'].includes(a.level)).length
}))
const highRiskRatio = computed(() => {
  const total = Math.max(1, riskCount.value.critical + riskCount.value.severe + riskCount.value.normal)
  return Math.round(((riskCount.value.critical + riskCount.value.severe) / total) * 100)
})

const topRisk = computed(() => {
  const alert = activeAlerts.value.find((a) => a.level === '危急') || activeAlerts.value[0] || { title: '当前任务暂无未闭环告警', level: '一般', owner: store.currentTask?.team || '班组A' }
  return { ...alert, slaLeft: scope.value === 'task' ? '1 小时 38 分' : '2 小时 12 分', time: '09:42' }
})

const responseProgress = computed(() => {
  const target = 60
  const current = scope.value === 'task' ? 38 : 45
  const ratio = Math.min(100, Math.round((current / target) * 100))
  const good = current <= target
  return {
    current,
    progress: ratio,
    trend: good ? `优于目标 ${Math.round((1 - current / target) * 100)}%` : `超出目标 ${Math.round((current / target - 1) * 100)}%`,
    bar: good ? 'green' : 'red',
    tone: good ? 'safe' : 'danger'
  }
})

const coreMetrics = computed(() => {
  const taskMode = scope.value === 'task'
  const alertTotal = riskCount.value.critical + riskCount.value.severe + riskCount.value.normal
  return [
    {
      key: 'coverage', name: '巡检覆盖率', value: taskMode ? `${Math.min(100, store.workflowStep * 16 + 36)}%` : '95%', scope: taskMode ? `当前任务｜${store.currentTask?.line || ''}${store.currentTask?.range || ''} 节点完成度` : '本月累计｜已巡检杆塔数 / 计划杆塔数', trend: taskMode ? '当前任务航线已校验' : '较上月 +3%', trendType: 'up', progress: taskMode ? Math.min(100, store.workflowStep * 16 + 36) : 95, tone: 'good', barClass: 'green', progressCaption: '正向指标：越高越好', route: 'tasks', drillText: '查看巡检任务', formula: '数据源：任务台账 + 资产台账；公式：已巡检杆塔数 / 计划杆塔数'
    },
    {
      key: 'closure', name: '缺陷闭环率', value: taskMode ? `${taskClosureRate.value}%` : '67%', scope: taskMode ? `当前任务｜${store.currentTask?.workorderStatus || '待派单'} / ${store.defectSla}` : '本月累计｜已闭环工单 / 应闭环工单', trend: taskMode ? '跟随当前工单状态更新' : '较上周 +8%', trendType: 'up', progress: taskMode ? Math.max(10, taskClosureRate.value) : 67, tone: 'good', barClass: 'green', progressCaption: '正向指标：越高越好', route: 'mobile', drillText: '查看移动工单', formula: '数据源：工单台账；公式：已闭环工单 / 应闭环工单'
    },
    {
      key: 'response', name: '高危响应时长', value: `${responseProgress.value.current} 分钟`, scope: '目标 60 分钟内派单｜反向指标，越短越好', trend: responseProgress.value.trend, trendType: responseProgress.value.bar === 'green' ? 'up' : 'down', progress: responseProgress.value.progress, tone: responseProgress.value.tone, barClass: responseProgress.value.bar, progressType: 'inverse', progressCaption: `反向进度：${responseProgress.value.current}/60 分钟`, route: 'alerts', drillText: '查看高危告警', formula: '数据源：AI复核 + 告警中心 + 工单日志；目标60分钟，越短越好'
    },
    {
      key: 'cost', name: '单位作业成本', value: `¥${viewCost.value.unit} / 杆塔`, scope: `单架次 ¥${viewCost.value.total}，约覆盖 ${viewCost.value.towers} 基`, trend: taskMode ? '当前任务成本实时折算' : '较纯人工下降 34%', trendType: 'up', progress: 66, tone: 'cost', barClass: 'blue', progressCaption: '成本指标：结合单位口径看趋势', route: 'material', drillText: '查看素材与重飞成本', formula: '数据源：机型成本 + 航点 + 素材质检 + 人审工时；单位成本=单架次成本/覆盖杆塔数'
    },
    {
      key: 'ai', name: 'AI 建议采纳率', value: taskMode ? `${taskAiAdoption.value.toFixed(1)}%` : '89.2%', scope: taskMode ? `当前任务｜素材合格率 ${taskMaterialPassRate.value}% / AI建议采纳` : '人工确认 AI 建议数 / AI 总建议数', trend: taskMode ? '跟随复核定级结果更新' : '较 v0.5 +2.1%', trendType: 'up', progress: taskMode ? Math.round(taskAiAdoption.value) : 89, tone: 'ai', barClass: 'purple', progressCaption: '正向指标：越高越好', route: 'governance', drillText: '查看模型治理', formula: '数据源：AI复核记录 + 人工定级结果 + 模型版本'
    },
    {
      key: 'risk', name: '待处置告警', value: `${alertTotal} 条`, scope: `未闭环｜危急 ${riskCount.value.critical} / 严重 ${riskCount.value.severe} / 一般 ${riskCount.value.normal}`, trend: `高危占比 ${highRiskRatio.value}%｜其中超 SLA 1 条`, trendType: 'down', progress: Math.min(100, highRiskRatio.value), tone: 'danger', barClass: 'segmented', progressCaption: '状态指标：红/橙/蓝分段代表危急/严重/一般', route: 'alerts', drillText: '查看待处置告警', formula: '数据源：统一告警中心；按危急、严重、一般和超SLA拆分'
    }
  ]
})

const globalTrendData = [
  { day: '6.21', tasks: 9, rate: 61 },
  { day: '6.22', tasks: 12, rate: 63 },
  { day: '6.23', tasks: 10, rate: 66 },
  { day: '6.24', tasks: 13, rate: 58, anomaly: true },
  { day: '6.25', tasks: 16, rate: 73 },
  { day: '6.26', tasks: 14, rate: 75 },
  { day: '6.27', tasks: 18, rate: 79 }
]
const taskTrendData = [
  { day: '任务', tasks: 3, rate: 52 },
  { day: '航线', tasks: 5, rate: 76 },
  { day: '素材', tasks: 7, rate: taskMaterialPassRate.value },
  { day: '复核', tasks: 8, rate: Math.round(taskAiAdoption.value), anomaly: store.defectLevel === '未定级' },
  { day: '报告', tasks: 5, rate: 70 },
  { day: '工单', tasks: 3, rate: taskClosureRate.value + 35 },
  { day: '归档', tasks: 1, rate: 48 }
]
const activeTrendData = computed(() => (scope.value === 'task' ? taskTrendData : globalTrendData))
const chartScale = computed(() => (scope.value === 'task' ? 18 : 10))
const trendLineDots = computed(() => activeTrendData.value.map((point, index) => ({ x: 87 + index * 86, y: 214 - point.rate * 1.75, anomaly: Boolean(point.anomaly) })))
const trendLinePoints = computed(() => trendLineDots.value.map((point) => `${point.x},${point.y}`).join(' '))
const anomalyNote = computed(() => scope.value === 'global' ? '6.24 缺陷率突增，闭环率短时下滑，已自动标红提示' : (store.defectLevel === '未定级' ? '复核节点未完成正式定级，报告门禁保持拦截' : ''))

const lineRanks = [
  { name: '青云线', rate: '1.2‰', note: '主要风险：绝缘子老化 + 覆冰区环境' },
  { name: '东岭线', rate: '0.9‰', note: '主要风险：异物悬挂 + 山区风口' },
  { name: '云栖线', rate: '0.7‰', note: '主要风险：通道树障 + 施工交叉' },
  { name: '南川线', rate: '0.6‰', note: '主要风险：金具锈蚀 + 潮湿环境' },
  { name: '北桥线', rate: '0.5‰', note: '主要风险：轻微发热 + 接头老化' }
]
const teamRanks = [
  { name: '班组 A', hours: '18h', note: '优势：熟悉青云线，平均闭环最快' },
  { name: '班组 C', hours: '22h', note: '表现：高危响应稳定，验收返工少' },
  { name: '班组 B', hours: '26h', note: '待提升：偏远线路占比高 + 新人占比高' }
]

function drill(routeName, message) {
  router.push({ name: routeName })
  store.notify(message || '已进入关联页面')
}
function refreshData() {
  store.tick()
  store.notify(`驾驶舱数据已刷新｜${filters.value.range} / ${filters.value.line} / ${filters.value.team}`)
}
function exportDashboard() {
  store.exportData(`运营驾驶舱报表｜${filters.value.range}｜${filters.value.line}｜${filters.value.team}`)
}
function exportCustomDashboard() {
  store.exportData(`自定义运营报表：${exportMetrics.value.join('、')}｜${filters.value.range}｜${filters.value.line}｜${filters.value.team}`)
}
</script>

<style scoped>
.header-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; justify-content: flex-end; }
.freshness-note { max-width: 260px; padding: 7px 11px; border-radius: 14px; background: #f8fafc; border: 1px solid #e2e8f0; color: #64748b; font-size: 12px; line-height: 1.45; }
.freshness-note b { display: block; color: #0f172a; }
.command-panel { display: grid; gap: 16px; }
.scope-bar { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 16px 18px; border: 1px solid #dbeafe; border-radius: 20px; background: linear-gradient(135deg, #ffffff, #f8fbff); box-shadow: 0 12px 28px rgba(15, 23, 42, .06); }
.scope-bar b { display: block; margin-bottom: 4px; font-size: 16px; }
.scope-bar span { color: #64748b; font-size: 13px; }
.scope-toggle { display: inline-flex; padding: 5px; border-radius: 999px; background: #eef4ff; }
.scope-toggle button { border: 0; border-radius: 999px; padding: 9px 14px; background: transparent; color: #2563eb; font-weight: 900; cursor: pointer; }
.scope-toggle button.active { background: #2563eb; color: #fff; box-shadow: 0 8px 18px rgba(37,99,235,.22); }
.filter-strip { display: grid; grid-template-columns: 160px 180px 180px minmax(0, 1fr); gap: 12px; align-items: end; padding: 14px; border-radius: 18px; background: #fff; border: 1px solid #e2e8f0; }
.filter-strip > label { display: grid; gap: 6px; color: #64748b; font-size: 12px; font-weight: 900; }
.filter-strip select { border: 1px solid #e2e8f0; border-radius: 12px; padding: 9px 10px; background: #fff; color: #0f172a; }
.custom-export { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: flex-end; }
.custom-export span { color: #64748b; font-size: 12px; font-weight: 900; }
.custom-export label { display: inline-flex; align-items: center; gap: 4px; border: 1px solid #e2e8f0; border-radius: 999px; padding: 6px 9px; background: #f8fafc; font-size: 12px; }
.kpi-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; }
.metric-card { text-align: left; border: 1px solid #e2e8f0; border-radius: 20px; background: #fff; padding: 17px; box-shadow: 0 12px 28px rgba(15,23,42,.06); cursor: pointer; transition: .18s ease; min-height: 198px; }
.metric-card:hover { transform: translateY(-3px); box-shadow: 0 18px 38px rgba(15,23,42,.1); }
.metric-card.danger { background: #fff7f7; border-color: #fecaca; }
.metric-card.ai { background: #f8f5ff; border-color: #ddd6fe; }
.metric-card.cost { background: #f8fbff; }
.metric-card.safe { background: #f0fdf4; border-color: #bbf7d0; }
.metric-head { display: flex; justify-content: space-between; color: #64748b; font-size: 13px; font-weight: 900; }
.metric-head i { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 999px; background: #eef4ff; color: #2563eb; font-style: normal; }
.metric-card strong { display: block; margin: 14px 0 6px; font-size: 32px; line-height: 1; letter-spacing: -0.03em; }
.metric-card p { min-height: 44px; margin: 0; color: #64748b; font-size: 12px; line-height: 1.55; }
.trend { margin-top: 10px; display: inline-flex; border-radius: 999px; padding: 4px 8px; font-size: 12px; font-weight: 900; }
.trend.up { background: #dcfce7; color: #047857; }
.trend.down { background: #fee2e2; color: #b91c1c; }
.progress { height: 10px; margin-top: 12px; background: #eaf0f6; border-radius: 999px; overflow: hidden; }
.progress span { display: block; height: 100%; border-radius: 999px; background: #2563eb; }
.progress.inverse { background: linear-gradient(90deg, #dcfce7 0 100%); border: 1px solid #bbf7d0; }
.progress .green { background: #10b981; }
.progress .blue { background: #2563eb; }
.progress .purple { background: #7c3aed; }
.progress .red { background: #ef4444; }
.progress .segmented { background: linear-gradient(90deg, #ef4444 0 34%, #f59e0b 34% 67%, #2563eb 67%); }
.progress-caption { display: block; margin-top: 7px; color: #64748b; font-size: 11px; }
.section-gap { margin-top: 18px; }
.analysis-grid { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(360px, .75fr); gap: 18px; }
.section-title { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-bottom: 14px; }
.section-title h3 { margin: 0 0 6px; }
.section-title p { margin: 0; color: #64748b; font-size: 13px; }
.badge-soft { white-space: nowrap; border-radius: 999px; padding: 7px 10px; background: #eaf2ff; color: #2563eb; font-size: 12px; font-weight: 900; }
.badge-soft.danger { background: #fee2e2; color: #b91c1c; }
.cost-relation { margin-bottom: 10px; border-radius: 14px; padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; color: #475569; font-size: 13px; }
.stacked-bar { display: flex; height: 42px; overflow: hidden; border-radius: 16px; background: #eef2f7; border: 1px solid #e2e8f0; }
.stacked-bar span { display: grid; place-items: center; color: #fff; font-size: 12px; font-weight: 900; min-width: 68px; }
.stacked-bar .drone { background: #2563eb; }
.stacked-bar .route { background: #06b6d4; }
.stacked-bar .review { background: #10b981; }
.stacked-bar .refly { background: #f59e0b; }
.cost-table { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
.cost-table div { border: 1px solid #e2e8f0; border-radius: 16px; padding: 12px; background: #f8fafc; }
.cost-table span { display: block; color: #64748b; font-size: 12px; }
.cost-table b { display: block; margin: 8px 0 3px; font-size: 20px; }
.cost-table em { color: #2563eb; font-style: normal; font-size: 12px; font-weight: 900; }
.benefit-grid { display: grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap: 12px; margin-top: 14px; }
.benefit-grid div { border: 1px solid #bbf7d0; border-radius: 16px; padding: 14px; background: #f0fdf4; }
.benefit-grid b { display: block; color: #047857; font-size: 26px; }
.benefit-grid span { color: #475569; font-size: 12px; line-height: 1.55; }
.roi-summary { margin-top: 14px; padding: 16px; border-radius: 18px; background: #fff7ed; border: 1px solid #fed7aa; color: #9a3412; }
.roi-summary b { display: block; margin-bottom: 4px; font-size: 16px; }
.risk-card { background: #fffafa; border-color: #fecaca; }
.risk-levels { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.risk-level { border: 0; border-radius: 18px; padding: 14px; color: #fff; cursor: pointer; text-align: center; }
.risk-level b { display: block; font-size: 30px; }
.risk-level span { font-size: 13px; font-weight: 900; }
.risk-level.critical { background: #dc2626; }
.risk-level.severe { background: #f97316; }
.risk-level.normal { background: #2563eb; }
.top-risk { margin-top: 14px; padding: 16px; border-radius: 18px; border: 1px solid #fecaca; background: #fff; }
.risk-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.risk-title b { font-size: 16px; }
.risk-title i { font-style: normal; border-radius: 999px; padding: 4px 8px; background: #fee2e2; color: #b91c1c; font-weight: 900; font-size: 12px; }
.top-risk p { margin: 8px 0 0; color: #475569; }
.top-risk strong { color: #b91c1c; }
.risk-links { display: grid; gap: 8px; margin-top: 14px; }
.risk-links button { border: 1px solid #e2e8f0; border-radius: 14px; padding: 11px 12px; background: #fff; color: #334155; text-align: left; cursor: pointer; font-weight: 800; }
.trend-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(360px, .75fr); gap: 18px; }
.chart-legend { display: flex; flex-wrap: wrap; gap: 10px; margin: -4px 0 12px; color: #64748b; font-size: 12px; font-weight: 800; }
.chart-legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend-bar { width: 14px; height: 10px; background: #bfdbfe; border-radius: 3px; }
.legend-line { width: 18px; height: 4px; background: #10b981; border-radius: 99px; }
.legend-alert i { width: 10px; height: 10px; background: #ef4444; border-radius: 999px; }
.trend-chart { width: 100%; height: 320px; border-radius: 18px; background: linear-gradient(180deg, #f8fafc, #ffffff); border: 1px solid #e2e8f0; }
.axis { stroke: #cbd5e1; stroke-width: 2; }
.bar-task { fill: #bfdbfe; }
.bar-task.anomaly { fill: #fecaca; }
.line-rate { fill: none; stroke: #10b981; stroke-width: 4; stroke-linecap: round; stroke-linejoin: round; }
.line-dot { fill: #10b981; stroke: #fff; stroke-width: 3; }
.line-dot.anomaly { fill: #ef4444; stroke: #fff; stroke-width: 4; }
.chart-label { fill: #64748b; font-size: 13px; font-weight: 800; }
.chart-value { fill: #2563eb; font-size: 12px; font-weight: 900; }
.event-note { padding: 9px 12px; border-radius: 14px; background: #ecfdf3; color: #047857; font-size: 12px; font-weight: 900; border: 1px solid #bbf7d0; }
.anomaly-note { padding: 9px 12px; border-radius: 14px; background: #fff1f2; color: #be123c; font-size: 12px; font-weight: 900; border: 1px solid #fecdd3; }
.rank-card { display: grid; gap: 14px; }
.rank-block { border: 1px solid #e2e8f0; border-radius: 18px; padding: 14px; background: #f8fafc; }
.rank-block h4 { margin: 0 0 10px; }
.rank-block button { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; width: 100%; border: 0; border-bottom: 1px solid #e2e8f0; padding: 10px 0; background: transparent; text-align: left; cursor: pointer; }
.rank-block button:last-child { border-bottom: 0; }
.rank-block button:hover span { color: #2563eb; }
.rank-block span { font-weight: 900; }
.rank-block b { color: #2563eb; }
.rank-block em { grid-column: 1 / -1; color: #64748b; font-style: normal; font-size: 12px; }
@media (max-width: 1380px) {
  .kpi-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .filter-strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .custom-export { grid-column: 1 / -1; justify-content: flex-start; }
}
@media (max-width: 1280px) {
  .analysis-grid, .trend-grid { grid-template-columns: 1fr; }
}
@media (max-width: 760px) {
  .kpi-grid, .cost-table, .benefit-grid, .filter-strip { grid-template-columns: 1fr; }
  .scope-bar, .section-title { flex-direction: column; }
}
</style>
