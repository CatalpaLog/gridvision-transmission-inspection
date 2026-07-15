<template>
  <PageHeader
    title="设备资产台账"
    desc="线路、杆塔全生命周期档案统一沉淀，作为巡检任务发起、AI缺陷定级权重计算、风险等级判定的核心数据底座，所有资产变更均留审计痕迹。"
  >
    <div class="header-actions">
      <LiveStatus />
      <button v-if="canEditAsset" class="btn green" @click="showCreateAsset = !showCreateAsset">新增杆塔资产</button>
      <button class="btn" @click="exportAssets">导出资产台账</button>
    </div>
  </PageHeader>

  <section class="asset-kpis">
    <div class="card asset-kpi">
      <span class="kpi-strip blue"></span>
      <div class="small">杆塔资产总量</div>
      <div class="kpi">{{ store.assets.length }}</div>
      <p>已纳入巡检范围 / 共 {{ store.assets.length }} 基</p>
      <div class="bar"><i class="blue" style="width:100%"></i></div>
    </div>
    <div class="card asset-kpi risk-card">
      <span class="kpi-strip red"></span>
      <div class="small">风险资产分布</div>
      <div class="kpi">{{ riskCount }}</div>
      <p>高危 {{ highRiskCount }} / 风险 {{ riskCount }} / 关注 {{ attentionCount }}</p>
      <div class="segmented-bar">
        <span class="red" :style="{ width: riskSegment.high }"></span>
        <span class="yellow" :style="{ width: riskSegment.risk }"></span>
        <span class="blue" :style="{ width: riskSegment.attention }"></span>
        <span class="green" :style="{ width: riskSegment.normal }"></span>
      </div>
    </div>
    <div class="card asset-kpi">
      <span class="kpi-strip green"></span>
      <div class="small">平均健康度</div>
      <div class="kpi">{{ avgHealth }}</div>
      <p>基于服役年限 / 历史缺陷 / 环境风险计算</p>
      <div class="bar"><i class="green" :style="{ width: `${avgHealth}%` }"></i></div>
    </div>
    <div class="card asset-kpi">
      <span class="kpi-strip green"></span>
      <div class="small">本年巡检覆盖</div>
      <div class="kpi">100%</div>
      <p>{{ store.assets.length }} 基均已完成本年度巡检</p>
      <div class="bar"><i class="green" style="width:100%"></i></div>
    </div>
  </section>

  <section v-if="showCreateAsset" class="card create-asset-panel">
    <div class="panel-head">
      <div>
        <h3>新增杆塔资产</h3>
        <p class="small">新增资产会进入本地台账视图，并记录审计；后续可作为巡检任务发起对象。</p>
      </div>
      <button class="btn" @click="showCreateAsset = false">收起</button>
    </div>
    <div class="asset-form-grid">
      <label>资产ID<input v-model="draftAsset.id" /></label>
      <label>所属线路<input v-model="draftAsset.line" /></label>
      <label>杆塔编号<input v-model="draftAsset.tower" /></label>
      <label>电压等级<select v-model="draftAsset.voltage"><option>110kV</option><option>220kV</option><option>500kV</option></select></label>
      <label>杆塔型式<select v-model="draftAsset.model"><option>耐张塔</option><option>直线塔</option><option>转角塔</option></select></label>
      <label>服役年限<input v-model.number="draftAsset.years" type="number" /></label>
      <label>地形<select v-model="draftAsset.terrain"><option>山区</option><option>平原</option><option>城区</option><option>施工交叉区</option></select></label>
      <label>气象分区<select v-model="draftAsset.weatherZone"><option>普通区</option><option>雷暴区</option><option>覆冰区</option><option>大风区</option></select></label>
    </div>
    <button class="btn green" @click="createAsset">保存资产并写入审计</button>
  </section>

  <section class="asset-workbench">
    <div class="card list-panel">
      <div class="panel-head">
        <div>
          <h3>线路 / 杆塔列表</h3>
          <p class="small">默认按健康度升序排列，风险越高越靠前。</p>
        </div>
        <span v-if="selectedAsset.status === '风险'" class="pill red">优先关注</span>
      </div>
      <div class="asset-filters">
        <input v-model="keyword" placeholder="搜索资产ID、线路、杆塔" />
        <select v-model="filterLine"><option value="">全部线路</option><option v-for="line in filterOptions.lines" :key="line" :value="line">{{ line }}</option></select>
        <select v-model="filterVoltage"><option value="">全部电压</option><option v-for="voltage in filterOptions.voltages" :key="voltage" :value="voltage">{{ voltage }}</option></select>
        <select v-model="filterHealth"><option value="">全部健康度</option><option value="high">≥90</option><option value="middle">70-90</option><option value="low">&lt;70</option></select>
        <select v-model="filterRisk"><option value="">全部风险</option><option>健康</option><option>关注</option><option>风险</option><option>高危</option></select>
      </div>
      <div class="batch-bar">
        <button class="btn" @click="selectCurrentPage">选择本页</button>
        <button class="btn green" :disabled="!selectedRows.length" @click="launchTaskFromAssets">批量发起巡检任务</button>
        <button class="btn" :disabled="!selectedRows.length" @click="store.exportData(`资产台账选中${selectedRows.length}条`) ">导出选中</button>
        <span class="small">已选 {{ selectedRows.length }} 条</span>
      </div>
      <div v-if="!filteredAssets.length" class="empty">暂无符合条件的资产，可调整筛选或新增杆塔资产</div>
      <div v-else class="asset-table-wrap">
        <table class="table asset-table">
          <thead>
            <tr>
              <th><input type="checkbox" :checked="isAllFilteredSelected" @change="toggleAllFiltered" /></th>
              <th>资产ID</th>
              <th>杆塔信息</th>
              <th>健康度</th>
              <th>风险</th>
              <th>最近巡检</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="asset in filteredAssets"
              :key="asset.id"
              :class="['asset-row', riskRowClass(asset), { 'row-active': selectedAsset.id === asset.id }]"
              @click="selectAsset(asset)"
            >
              <td @click.stop><input type="checkbox" :checked="selectedIds.includes(asset.id)" @change="toggleSelect(asset.id)" /></td>
              <td><b>{{ asset.id }}</b></td>
              <td>
                <b>{{ asset.line }} {{ asset.tower }}</b>
                <div class="small">{{ asset.voltage }} · {{ asset.model }}</div>
              </td>
              <td>
                <div class="health-cell">
                  <b :class="healthClass(asset.health)">{{ asset.health }}</b>
                  <div class="bar"><i :class="healthColor(asset.health)" :style="{ width: `${asset.health}%` }"></i></div>
                </div>
              </td>
              <td><span :class="['pill', riskPill(asset.status)]">{{ asset.status }}</span></td>
              <td :class="{ overdue: isInspectionOverdue(asset.lastInspection) }">{{ asset.lastInspection }}</td>
              <td><button class="btn" @click.stop="selectAsset(asset)">查看详情</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <aside class="card detail-panel">
      <div class="detail-header">
        <div>
          <div class="small">当前资产</div>
          <h3>{{ selectedAsset.id }}｜{{ selectedAsset.line }}{{ selectedAsset.tower }}</h3>
          <p>{{ selectedAsset.voltage }} · {{ selectedAsset.model }} · 服役 {{ selectedAsset.years }} 年</p>
        </div>
        <span :class="['pill', riskPill(selectedAsset.status)]">{{ selectedAsset.status }}</span>
      </div>

      <div class="detail-actions">
        <button class="btn green" @click="launchTaskFromAssets([selectedAsset])">发起巡检任务</button>
        <button class="btn" @click="go('tasks')">查看任务</button>
        <button class="btn" @click="go('mobile')">查看工单</button>
        <button v-if="canEditAsset" class="btn yellow" @click="markAssetReviewed">更新巡检记录</button>
      </div>

      <section class="detail-section">
        <h4>核心资产档案</h4>
        <div class="kv-grid">
          <div><span>资产编号</span><b>{{ selectedAsset.id }}</b></div>
          <div><span>所属线路</span><b>{{ selectedAsset.line }}</b></div>
          <div><span>电压等级</span><b>{{ selectedAsset.voltage }}</b></div>
          <div><span>杆塔型式</span><b>{{ selectedAsset.model }}</b></div>
          <div><span>投运年限</span><b>{{ selectedAsset.years }} 年</b></div>
          <div><span>GPS坐标</span><b>{{ selectedAsset.location }}</b></div>
        </div>
        <div class="tag-row">
          <span :class="['pill', envPill(selectedAsset.terrain)]">{{ selectedAsset.terrain }}</span>
          <span :class="['pill', envPill(selectedAsset.weatherZone)]">{{ selectedAsset.weatherZone }}</span>
        </div>
        <div class="component-grid">
          <div><b>绝缘子</b><p>{{ selectedAsset.insulator }}</p></div>
          <div><b>金具</b><p>{{ selectedAsset.fitting }}</p></div>
          <div><b>导线</b><p>{{ selectedAsset.conductor }}</p></div>
        </div>
      </section>

      <section class="detail-section ai-weight">
        <h4>AI定级权重上下文</h4>
        <p class="small">以下资产属性将作为AI缺陷定级的权重因子，自动修正缺陷严重等级。</p>
        <div class="weight-list">
          <div v-for="item in weightFactors" :key="item.name" class="weight-item"><span>{{ item.name }}</span><b>{{ item.weight }}</b><em>{{ item.reason }}</em></div>
        </div>
        <div class="coefficient">综合定级修正系数：<b>{{ gradeCoefficient }}x</b></div>
      </section>

      <section class="detail-section">
        <h4>历史缺陷与巡检记录</h4>
        <div class="timeline">
          <button v-for="record in historyRecords" :key="record.date" class="timeline-item" @click="go(record.target)">
            <span>{{ record.date }}</span>
            <b>{{ record.defect }}</b>
            <em>{{ record.level }}｜{{ record.result }}</em>
          </button>
        </div>
      </section>

      <section class="detail-section related-grid">
        <button class="related-card" @click="go('tasks')"><span>历史巡检任务</span><b>6 次</b></button>
        <button class="related-card" @click="go('mobile')"><span>历史缺陷工单</span><b>{{ selectedAsset.defects }} 单</b></button>
        <button class="related-card danger" @click="go('alerts')"><span>在途风险</span><b>{{ selectedAsset.status === '风险' ? '1 单' : '0 单' }}</b></button>
      </section>

      <section class="detail-section">
        <h4>附件与技术资料</h4>
        <div class="attachment-grid">
          <button v-for="file in attachments" :key="file" @click="store.exportData(`${selectedAsset.id}-${file}`)">{{ file }}</button>
        </div>
      </section>

      <p class="score-rule">健康度评分规则：基础分100分，扣除服役年限折旧、历史缺陷扣分、环境风险扣分、部件老化扣分，每月随巡检结果动态更新。</p>
    </aside>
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
const keyword = ref('')
const filterLine = ref('')
const filterVoltage = ref('')
const filterHealth = ref('')
const filterRisk = ref('')
const selectedIds = ref([])
const showCreateAsset = ref(false)
const extraAssets = ref([])
const selectedAsset = ref([...store.assets].sort((a, b) => a.health - b.health)[0] || store.assets[0])
const draftAsset = reactive({ id: `T-QY-${String(40 + store.assets.length).padStart(3, '0')}`, line: '青云线', tower: '#40', voltage: '220kV', model: '耐张塔', years: 1, terrain: '山区', weatherZone: '雷暴区' })

const allAssets = computed(() => [...store.assets, ...extraAssets.value])
const avgHealth = computed(() => Math.round(allAssets.value.reduce((s, a) => s + Number(a.health || 0), 0) / Math.max(1, allAssets.value.length)))
const highRiskCount = computed(() => allAssets.value.filter((a) => a.status === '高危').length)
const riskCount = computed(() => allAssets.value.filter((a) => a.status === '风险' || a.health < 70).length)
const attentionCount = computed(() => allAssets.value.filter((a) => a.status === '关注').length)
const canEditAsset = computed(() => ['运维主管', '班组长'].includes(store.role))
const filterOptions = computed(() => ({
  lines: [...new Set(allAssets.value.map((a) => a.line))],
  voltages: [...new Set(allAssets.value.map((a) => a.voltage))]
}))
const riskSegment = computed(() => {
  const total = Math.max(1, allAssets.value.length)
  const pct = (n) => `${Math.max(6, Math.round((n / total) * 100))}%`
  const normal = allAssets.value.filter((a) => a.status === '健康').length
  return { high: pct(highRiskCount.value), risk: pct(riskCount.value), attention: pct(attentionCount.value), normal: pct(normal) }
})
const filteredAssets = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  return allAssets.value
    .filter((a) => !kw || [a.id, a.line, a.tower, a.model, a.location].some((v) => String(v).toLowerCase().includes(kw)))
    .filter((a) => !filterLine.value || a.line === filterLine.value)
    .filter((a) => !filterVoltage.value || a.voltage === filterVoltage.value)
    .filter((a) => !filterRisk.value || a.status === filterRisk.value)
    .filter((a) => {
      if (!filterHealth.value) return true
      if (filterHealth.value === 'high') return a.health >= 90
      if (filterHealth.value === 'middle') return a.health >= 70 && a.health < 90
      return a.health < 70
    })
    .sort((a, b) => a.health - b.health)
})
const selectedRows = computed(() => allAssets.value.filter((asset) => selectedIds.value.includes(asset.id)))
const isAllFilteredSelected = computed(() => filteredAssets.value.length && filteredAssets.value.every((asset) => selectedIds.value.includes(asset.id)))
const weightFactors = computed(() => [
  { name: `服役 ${selectedAsset.value.years} 年`, weight: selectedAsset.value.years >= 12 ? '+15%' : '+5%', reason: selectedAsset.value.years >= 12 ? '超过重点关注年限' : '正常折旧' },
  { name: `历史缺陷 ${selectedAsset.value.defects} 次`, weight: selectedAsset.value.defects >= 5 ? '+20%' : '+8%', reason: selectedAsset.value.defects >= 5 ? '同部位重复缺陷概率高' : '历史风险可控' },
  { name: `${selectedAsset.value.terrain} / ${selectedAsset.value.weatherZone}`, weight: /雷暴|覆冰|施工/.test(`${selectedAsset.value.terrain}${selectedAsset.value.weatherZone}`) ? '+10%' : '+3%', reason: '环境风险修正' },
  { name: selectedAsset.value.insulator, weight: '+5%', reason: '部件老化与材质差异修正' }
])
const gradeCoefficient = computed(() => (1 + weightFactors.value.reduce((sum, item) => sum + Number(item.weight.replace('%', '').replace('+', '')), 0) / 100).toFixed(2))
const historyRecords = computed(() => [
  { date: selectedAsset.value.lastInspection, defect: selectedAsset.value.history, level: selectedAsset.value.status === '风险' ? '危急' : '一般', result: selectedAsset.value.status === '风险' ? '待处置' : '已闭环', target: selectedAsset.value.status === '风险' ? 'review' : 'audit' },
  { date: '2025-12-14', defect: '绝缘子轻微裂纹', level: '一般', result: '已闭环', target: 'mobile' },
  { date: '2025-06-08', defect: '金具轻微锈蚀', level: '轻微', result: '观察待复查', target: 'audit' }
])
const attachments = ['杆塔结构图与参数表', '出厂技术资料', '历次检修记录', '通道安全距离备案']

const selectAsset = (asset) => { selectedAsset.value = asset }
const toggleSelect = (id) => { selectedIds.value = selectedIds.value.includes(id) ? selectedIds.value.filter((item) => item !== id) : [...selectedIds.value, id] }
const toggleAllFiltered = () => { selectedIds.value = isAllFilteredSelected.value ? [] : filteredAssets.value.map((asset) => asset.id) }
const selectCurrentPage = () => { selectedIds.value = filteredAssets.value.map((asset) => asset.id) }
const healthColor = (value) => value >= 90 ? 'green' : value >= 70 ? 'yellow' : 'red'
const healthClass = (value) => value >= 90 ? 'health-good' : value >= 70 ? 'health-warn' : 'health-danger'
const riskPill = (status) => status === '风险' || status === '高危' ? 'red' : status === '关注' ? 'yellow' : 'green'
const riskRowClass = (asset) => asset.status === '风险' || asset.status === '高危' ? 'row-risk' : asset.status === '关注' ? 'row-attention' : ''
const envPill = (text) => /雷暴|覆冰|施工/.test(text) ? 'yellow' : 'blue'
const isInspectionOverdue = (date) => date < '2026-06-20'
const go = (name) => router.push({ name })
const launchTaskFromAssets = (assets = selectedRows.value) => {
  const rows = Array.isArray(assets) ? assets : [assets]
  const first = rows[0] || selectedAsset.value
  if (!first) return
  const last = rows[rows.length - 1] || first
  store.createTask({ line: first.line, startTower: first.tower, endTower: last.tower, team: '班组A', priority: first.status === '风险' ? '紧急' : '普通', drone: store.selectedDrone.id })
  store.auditLog('从资产台账发起巡检任务', '设备资产台账', '-', `${first.line}${first.tower}-${last.tower}`, '高风险或选中资产进入任务创建链路')
  store.notify('已从资产台账发起巡检任务')
  router.push({ name: 'tasks' })
}
const exportAssets = () => store.exportData(`资产台账${filteredAssets.value.length}条`)
const markAssetReviewed = () => {
  selectedAsset.value.lastInspection = new Date().toISOString().slice(0, 10)
  selectedAsset.value.health = Math.min(100, selectedAsset.value.health + 3)
  store.auditLog('更新资产巡检记录', '设备资产台账', selectedAsset.value.id, '已更新', '本次巡检记录写入资产档案')
  store.notify('资产巡检记录已更新')
}
const createAsset = () => {
  const row = {
    ...draftAsset,
    defects: 0,
    health: 88,
    location: '待补充GPS坐标',
    status: '关注',
    lastInspection: '待巡检',
    insulator: '复合绝缘子 / 待补充串数',
    fitting: '金具规格待补充',
    conductor: '导线截面待补充',
    history: '新建资产，等待首次巡检'
  }
  extraAssets.value.unshift(row)
  selectedAsset.value = row
  selectedIds.value = [row.id]
  showCreateAsset.value = false
  store.auditLog('新增杆塔资产', '设备资产台账', '-', row.id, '运维主管新建资产档案')
  store.notify(`${row.id} 已加入资产台账`)
}
</script>
<style scoped>
.header-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.asset-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}.asset-kpi{position:relative;overflow:hidden}.asset-kpi .kpi{font-size:36px;font-weight:900;letter-spacing:-.04em}.asset-kpi p{margin:0 0 10px;color:#64748b}.kpi-strip{position:absolute;left:0;top:0;bottom:0;width:4px}.kpi-strip.blue{background:#2563eb}.kpi-strip.red{background:#f04438}.kpi-strip.green{background:#12b76a}.risk-card{background:#fff7f7}.segmented-bar{height:10px;border-radius:999px;background:#edf2f7;display:flex;overflow:hidden}.segmented-bar span{height:100%;display:block}.segmented-bar .red{background:#f04438}.segmented-bar .yellow{background:#f79009}.segmented-bar .blue{background:#2563eb}.segmented-bar .green{background:#12b76a}.create-asset-panel{margin-top:16px}.panel-head{display:flex;justify-content:space-between;align-items:flex-start;gap:14px}.panel-head h3,.detail-panel h3{margin:0 0 6px}.asset-form-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0}.asset-form-grid label{font-weight:800;color:#334155}.asset-form-grid input,.asset-form-grid select{width:100%;margin-top:6px}.asset-workbench{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(460px,.9fr);gap:18px;margin-top:16px}.asset-filters{display:grid;grid-template-columns:1.4fr repeat(4,1fr);gap:10px;margin:14px 0}.asset-filters input,.asset-filters select{width:100%}.batch-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}.asset-table-wrap{overflow:auto;border-radius:16px;border:1px solid #e2e8f0}.asset-table{min-width:760px}.asset-row{cursor:pointer}.asset-row:hover{background:#f8fbff}.asset-row.row-risk{background:#fff7f7}.asset-row.row-attention{background:#fffbeb}.asset-row.row-active{background:#eff6ff;outline:2px solid #bfdbfe}.health-cell{min-width:120px}.health-cell .bar{margin-top:6px}.health-good{color:#027a48}.health-warn{color:#b54708}.health-danger{color:#b42318}.overdue{color:#b42318;font-weight:900}.detail-panel{background:#f8fbff;border-left:4px solid #2563eb}.detail-header{display:flex;justify-content:space-between;gap:16px}.detail-header p{margin:0;color:#64748b}.detail-actions{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}.detail-section{background:#fff;border:1px solid #e2e8f0;border-radius:18px;padding:16px;margin-top:14px}.detail-section h4{margin:0 0 12px}.kv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.kv-grid div{background:#f8fafc;border-radius:12px;padding:10px}.kv-grid span{display:block;color:#64748b;font-size:12px}.kv-grid b{display:block;margin-top:4px}.tag-row{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.component-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.component-grid div{border:1px solid #dbeafe;background:#eff6ff;border-radius:12px;padding:10px}.component-grid p{margin:6px 0 0;color:#64748b}.ai-weight{background:#eff6ff}.weight-list{display:grid;gap:8px;margin-top:12px}.weight-item{display:grid;grid-template-columns:1fr auto;gap:4px 12px;background:#fff;border-radius:12px;padding:10px}.weight-item span{font-weight:800}.weight-item b{color:#b42318}.weight-item em{grid-column:1/-1;color:#64748b;font-style:normal;font-size:12px}.coefficient{margin-top:12px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;padding:10px;color:#9a3412}.timeline{display:grid;gap:8px}.timeline-item{text-align:left;border:1px solid #e2e8f0;background:#fff;border-radius:12px;padding:10px;cursor:pointer}.timeline-item:hover{border-color:#93c5fd;background:#eff6ff}.timeline-item span{display:block;color:#64748b;font-size:12px}.timeline-item b{display:block;margin:4px 0}.timeline-item em{font-style:normal;color:#64748b}.related-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;background:transparent;border:0;padding:0}.related-card{border:1px solid #bbf7d0;background:#f0fdf4;border-radius:16px;padding:14px;text-align:left;cursor:pointer}.related-card.danger{border-color:#fecaca;background:#fff7f7}.related-card span{display:block;color:#64748b}.related-card b{display:block;font-size:24px;margin-top:6px}.attachment-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.attachment-grid button{border:1px solid #dbeafe;background:#eff6ff;color:#175cd3;border-radius:12px;padding:10px;text-align:left;font-weight:800;cursor:pointer}.score-rule{margin:14px 0 0;color:#64748b;font-size:12px;line-height:1.7}@media(max-width:1200px){.asset-kpis,.asset-workbench{grid-template-columns:1fr}.asset-filters,.asset-form-grid{grid-template-columns:1fr 1fr}.detail-panel{min-width:0}}@media(max-width:760px){.asset-filters,.asset-form-grid,.component-grid,.kv-grid,.related-grid,.attachment-grid{grid-template-columns:1fr}}
</style>
