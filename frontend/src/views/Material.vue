<template>
  <PageHeader
    title="素材管理"
    desc="素材从采集、质检、推理、证据链、样本回流到归档全生命周期管理，支撑复核、报告、工单和审计追溯。"
  >
    <div class="head-actions">
      <LiveStatus />
      <button class="btn" @click="go('rules')">质检规则配置</button>
      <button class="btn green" @click="runQcAndRoute">执行自动质检并进入AI复核</button>
    </div>
  </PageHeader>

  <section class="grid g4 material-kpis">
    <button class="card kpi-link" @click="go('tasks')">
      <div class="kpi-head"><span>本次素材量</span><span class="pill blue">任务同源</span></div>
      <strong>{{ materialStats.total }}</strong>
      <p>{{ materialStats.typeText }}｜所属任务：{{ store.currentTask.id }}</p>
      <div class="bar"><i class="blue" :style="{ width: progress(materialStats.total, 12) }"></i></div>
      <small>点击跳转任务工作台，和顶部主链路任务状态同步。</small>
    </button>
    <button class="card kpi-link" @click="go('cockpit')">
      <div class="kpi-head"><span>素材可用率</span><span class="pill green">成本联动</span></div>
      <strong>{{ materialStats.usableRate }}%</strong>
      <p>低质素材 {{ materialStats.lowQualityRate }}% 需重拍｜影响重飞率下降目标</p>
      <div class="bar"><i class="green" :style="{ width: `${materialStats.usableRate}%` }"></i></div>
      <small>同步运营驾驶舱「重飞率下降」与单位作业成本收益测算。</small>
    </button>
    <button class="card kpi-link" @click="go('governance')">
      <div class="kpi-head"><span>待标注样本</span><span class="pill yellow">样本回流</span></div>
      <strong>{{ pendingSamples }}</strong>
      <p>误检 / 漏检 / 人工补框候选，来自本次任务复核标记。</p>
      <div class="bar"><i class="yellow" :style="{ width: progress(pendingSamples, 10) }"></i></div>
      <small>点击跳转模型治理候选样本库，进入标注质检与训练集。</small>
    </button>
    <button class="card kpi-link danger-soft" @click="go('audit')">
      <div class="kpi-head"><span>不可删除素材</span><span class="pill red">证据链</span></div>
      <strong>{{ lockedCount }}</strong>
      <p>已进入正式证据链，业务侧不可直接删除；留存周期按数据分类分级与处理活动配置。</p>
      <div class="bar segmented">
        <i class="red" :style="{ width: lockedRatio }"></i>
      </div>
      <small>点击查看安全审计留痕记录，导出 / 删除均进入审计日志。</small>
    </button>
  </section>

  <section class="grid upload-lineage section-gap">
    <div class="card upload-card">
      <div class="section-title">
        <div>
          <h3>素材上传入口</h3>
          <p>支持可见光、红外热成像、视频片段、铭牌 OCR 图片；上传后自动绑定任务、航点、杆塔和采集血缘。</p>
        </div>
        <span class="pill blue">边缘初检</span>
      </div>
      <label class="drop">
        <input type="file" multiple accept="image/*,video/*" @change="onFiles" />
        <b>选择本地巡检素材</b>
        <span>GPS / 时间戳会与航线规划航点自动比对，偏差过大进入异常队列。</span>
      </label>
      <div class="inline-actions">
        <button class="btn green" @click="simulateUpload">导入采集包</button>
        <button class="btn" @click="runQcAndRoute">自动质检并进入AI复核</button>
        <button class="btn yellow" @click="recheckByRule">按 R-MAT-008 重跑质检</button>
      </div>
      <div class="edge-note">
        场站边缘节点先执行素材初检，过滤 70% 低质与无价值素材后，再回传云端做深度推理，降低带宽与云端算力成本。
      </div>
    </div>

    <div class="card ai lineage-card">
      <div class="section-title">
        <h3>数据血缘全链路</h3>
        <span class="pill blue">可追溯</span>
      </div>
      <div class="lineage-grid">
        <button class="lineage-item" @click="go('route')">
          <b>采集血缘</b>
          <span>无人机 {{ store.currentTask.drone }}｜航点 {{ store.selectedWaypoint?.id || 'WP-31' }}｜GPS 30.28,120.12｜镜头 H30T 70mm</span>
        </button>
        <button class="lineage-item" @click="go('assets')">
          <b>业务血缘</b>
          <span>{{ store.currentTask.id }}｜{{ store.currentTask.line }}{{ store.currentTask.range }}｜{{ store.currentTask.team }}｜杆塔健康度联动</span>
        </button>
        <button class="lineage-item" @click="go('governance')">
          <b>AI 血缘</b>
          <span>{{ store.modelOutput?.model || 'CV-Heuristic Fallback 1.0.0（待运行）' }}｜模型原始分数独立｜输入哈希可追踪</span>
        </button>
        <button class="lineage-item" @click="go('audit')">
          <b>治理血缘</b>
          <span>证据链状态、归档状态、审计哈希、留存期限均可查。</span>
        </button>
      </div>
      <button class="btn green" @click="runQcAndRoute">完成素材上传并进入AI复核</button>
    </div>
  </section>

  <section class="card section-gap">
    <div class="section-title">
      <div>
        <h3>多模态素材分类</h3>
        <p>四类素材与多模型协同输入一一对应，每类采用独立质检标准与推理模型。</p>
      </div>
      <span class="pill gray">规则来源：R-MAT-008</span>
    </div>
    <div class="tab-row">
      <button v-for="tab in materialTabs" :key="tab" class="tab" :class="{ active: activeType === tab }" @click="activeType = tab">{{ tab }}</button>
    </div>
    <div class="modality-grid">
      <button v-for="item in modalityCards" :key="item.name" class="modality-card" @click="activeType = item.name">
        <span class="icon">{{ item.icon }}</span>
        <b>{{ item.name }}</b>
        <small>{{ item.rule }}</small>
        <em>{{ item.model }}</em>
      </button>
    </div>
  </section>

  <section class="card section-gap">
    <div class="section-title">
      <div>
        <h3>上传质检队列</h3>
        <p>质检维度：清晰度、GPS 有效性、曝光正常度、运动模糊、文件完整性。已进入证据链的素材不可删除。</p>
      </div>
      <div class="inline-actions">
        <button class="btn yellow" @click="batchQc">批量质检</button>
        <button class="btn red" :disabled="!selectedRows.length" @click="openBatchDelete">批量删除异常</button>
      </div>
    </div>
    <div class="filter-row">
      <input v-model="keyword" placeholder="搜索文件、航点、结论" />
      <select v-model="qualityFilter"><option value="">全部质检结论</option><option>通过</option><option>曝光不足</option><option>待重拍</option><option>待质检</option></select>
      <span class="small">当前筛选：{{ activeType }}｜已选 {{ selectedRows.length }} 条</span>
    </div>
    <div class="rule-source">
      质检规则来源：<button class="link-btn" @click="go('rules')">R-MAT-008 素材质量标准</button>｜按素材类型、线路等级和任务风险动态应用阈值，规则修改后支持重检。
    </div>
    <table class="table material-table">
      <thead>
        <tr>
          <th><input type="checkbox" :checked="pageSelected" @change="togglePage" /></th>
          <th>文件 / 血缘</th>
          <th>类型</th>
          <th>航点 / 杆塔</th>
          <th>质检结论</th>
          <th>生命周期</th>
          <th>处理闭环</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in filteredRows" :key="row.name" :class="{ locked: row.locked, abnormal: row.isAbnormal }">
          <td><input type="checkbox" :checked="selectedNames.includes(row.name)" @change="toggleRow(row.name)" /></td>
          <td>
            <b>{{ row.name }}</b>
            <div class="small">{{ row.time }}｜GPS {{ row.gps }}｜{{ row.drone }}</div>
          </td>
          <td><span class="pill" :class="typeClass(row.type)">{{ row.type }}</span></td>
          <td><button class="link-btn" @click="go('route')">{{ row.waypoint }}</button><div class="small">{{ row.tower }}｜{{ store.currentTask.line }}</div></td>
          <td>
            <span class="pill" :class="row.qcClass">{{ row.qc }}</span>
            <div class="small">{{ row.qcReason }}</div>
          </td>
          <td>
            <span class="pill" :class="row.lifeClass">{{ row.life }}</span>
            <div class="lifecycle-mini"><i :style="{ width: row.lifeProgress }"></i></div>
            <div class="small">{{ row.storageTier }}</div>
          </td>
          <td>{{ row.action }}<div class="small">{{ row.flowNote }}</div></td>
          <td>
            <button class="btn" @click="selectMaterial(row)">详情</button>
            <button v-if="row.isAbnormal" class="btn yellow" @click="createRetake(row)">生成重拍工单</button>
            <button class="btn red" :disabled="!canDelete(row)" :title="deleteHint(row)" @click="askDelete(row)">删除</button>
          </td>
        </tr>
      </tbody>
    </table>
  </section>

  <section class="grid g2 section-gap">
    <div class="card evidence-card">
      <div class="section-title"><h3>素材全生命周期状态</h3><span class="pill green">归档合规</span></div>
      <div class="status-flow">
        <span v-for="status in lifecycleSteps" :key="status">{{ status }}</span>
      </div>
      <p>任务闭环后自动归档；归档素材不可编辑、不可删除，留存周期按数据分级策略执行。所有状态变更记录操作人、时间、原因，并同步安全审计。</p>
      <div class="archive-box">
        <b>当前选中：{{ selectedMaterial?.name || '请选择素材' }}</b>
        <span>{{ selectedMaterial ? selectedMaterial.lineage : '点击队列中的“详情”查看完整血缘与生命周期。' }}</span>
      </div>
    </div>
    <div class="card warn">
      <div class="section-title"><h3>离线 / 证据链治理</h3><span class="pill yellow">安全优先</span></div>
      <div class="check pass"><i>✓</i><span>危急缺陷整改回执与严重缺陷证据优先补传，和边缘节点离线补传规则同源。</span></div>
      <div class="check pass"><i>✓</i><span>现场最新数据优先，云端保留冲突双版本，人工比对合并后写审计。</span></div>
      <div class="check fail"><i>!</i><span>已进入正式报告 / 工单 / 审计证据链的素材永久不可删，仅允许追加说明。</span></div>
      <button class="btn" @click="go('edge')">查看边缘补传规则</button>
      <button class="btn" @click="go('audit')">查看删除审计</button>
    </div>
  </section>

  <section class="grid g3 section-gap">
    <div class="card">
      <div class="section-title"><h3>分级存储与成本优化</h3><span class="pill blue">成本意识</span></div>
      <p>近 3 个月热数据在线高速存储，3 个月以上冷数据低频存储，已闭环超 1 年的归档数据离线存储。</p>
      <div class="storage-bars">
        <span><b>热数据</b><i style="width:58%"></i></span>
        <span><b>冷数据</b><i style="width:31%"></i></span>
        <span><b>离线归档</b><i style="width:11%"></i></span>
      </div>
      <p class="small">存储成本纳入运营驾驶舱单位作业成本测算。</p>
    </div>
    <div class="card">
      <div class="section-title"><h3>智能去重与相似聚类</h3><span class="pill green">数据飞轮</span></div>
      <p>同一航点重复拍摄和高度相似素材自动聚类，减少冗余存储与无效推理。</p>
      <div class="cluster-item"><b>WP-31 相似素材簇</b><span>IMG_4821 / IR_1208 / RETAKE_WP-35_1，建议保留证据链样本 2 份</span></div>
      <button class="btn" @click="go('knowledge')">沉淀到缺陷知识库</button>
    </div>
    <div class="card">
      <div class="section-title"><h3>素材质量分析看板</h3><span class="pill yellow">采集优化</span></div>
      <div class="quality-row"><b>M350-H30T-01</b><span>合格率 97%，重拍率 3%</span></div>
      <div class="quality-row"><b>青云线 #33-#38</b><span>逆光段重拍率偏高，建议调整 15:00 后航线顺序</span></div>
      <div class="quality-row"><b>班组A</b><span>GPS 水印完整率 100%</span></div>
      <button class="btn" @click="go('route')">优化航线采集规范</button>
    </div>
  </section>

  <section class="card section-gap">
    <div class="section-title"><h3>处理日志</h3><span class="pill gray">全程留痕</span></div>
    <table class="table">
      <thead><tr><th>时间</th><th>模块</th><th>动作</th><th>前后状态</th><th>原因</th><th>审计</th></tr></thead>
      <tbody>
        <tr v-for="item in materialAudit" :key="item.time + item.action">
          <td>{{ item.time }}</td><td>{{ item.module }}</td><td>{{ item.action }}</td><td>{{ item.before }} → {{ item.after }}</td><td>{{ item.reason }}</td><td><span class="pill red">永久不可删</span></td>
        </tr>
      </tbody>
    </table>
  </section>

  <div v-if="deletePanel.open" class="drawer-mask">
    <div class="drawer">
      <h3>{{ deletePanel.batch ? '批量删除异常素材' : '删除异常素材' }}</h3>
      <p>删除低质异常素材属于高危数据操作，必须填写原因并写入安全审计。已进入证据链或质检通过的素材不可删除。</p>
      <div class="delete-list">
        <span v-for="name in deletePanel.names" :key="name">{{ name }}</span>
      </div>
      <label class="mini-label">删除原因<textarea v-model="deletePanel.reason" rows="4" placeholder="例如：重复误传、低质无效、未进入证据链，已生成重拍工单"></textarea></label>
      <div class="inline-actions right-actions">
        <button class="btn" @click="deletePanel.open = false">取消</button>
        <button class="btn red" :disabled="!deletePanel.reason.trim()" @click="confirmDelete">确认删除并留痕</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const activeType = ref('全部')
const keyword = ref('')
const qualityFilter = ref('')
const selectedNames = ref([])
const selectedMaterialName = ref('')
const deletePanel = reactive({ open: false, batch: false, names: [], reason: '' })

const materialTabs = ['全部', '可见光', '红外', '视频片段', '铭牌 OCR']
const lifecycleSteps = ['待上传', '质检中', '质检合格', '推理中', '已进入证据链', '任务闭环后自动归档']
const modalityCards = [
  { name: '可见光', icon: '📷', rule: '清晰度 / 曝光 / 运动模糊', model: '当前：GridVision Region开发基线；准入通过后切换受控版本' },
  { name: '红外', icon: '🌡️', rule: '热斑温度 / 热矩阵完整性', model: '支持红外素材入库与热矩阵完整性检查；温度分析模型按部署配置接入' },
  { name: '视频片段', icon: '🎥', rule: '抽帧完整 / 关键帧质量', model: '规划能力：视频模型尚未接入' },
  { name: '铭牌 OCR', icon: '🔤', rule: '铭牌清晰 / 字段完整', model: '规划能力：OCR模型尚未接入' }
]

const progress = (value, max) => `${Math.min(100, Math.round((Number(value || 0) / max) * 100))}%`
const go = (page) => router.push(`/${page}`)
const now = () => new Date().toLocaleString('zh-CN', { hour12: false })
const materialType = (type = '') => type.includes('红外') ? '红外' : type.includes('视频') ? '视频片段' : type.includes('OCR') || type.includes('铭牌') ? '铭牌 OCR' : '可见光'
const typeClass = (type) => ({ 可见光: 'blue', 红外: 'red', 视频片段: 'yellow', '铭牌 OCR': 'gray' }[materialType(type)] || 'gray')

const enrichedRows = computed(() => store.materialQueue.map((row, index) => {
  const type = materialType(row.type)
  const isPassed = /通过/.test(row.qc)
  const isRetake = /重拍/.test(row.qc) || /重拍/.test(row.action)
  const isPending = /待/.test(row.qc) && !isRetake
  const isAbnormal = !isPassed || isRetake
  const locked = Boolean(row.locked || isPassed)
  const life = locked ? '已进入证据链' : isPassed ? '推理中' : isPending ? '质检中' : isRetake ? '待重拍' : '待上传'
  const lifeProgressMap = { 待上传: '12%', 质检中: '28%', 待重拍: '36%', 质检合格: '52%', 推理中: '70%', 已进入证据链: '88%' }
  return {
    ...row,
    type,
    tower: row.waypoint?.replace('WP-', '#') || '#31',
    time: `2026/6/27 ${String(17 + (index % 3)).padStart(2, '0')}:${String(20 + index).padStart(2, '0')}:45`,
    gps: index % 2 ? '30.28,120.12' : '30.29,120.11',
    drone: store.currentTask.drone,
    qcClass: isPassed ? 'green' : isRetake ? 'red' : isPending ? 'yellow' : 'gray',
    qcReason: isPassed ? '清晰度/GPS/曝光/完整性通过' : isRetake ? '低质素材需移动端按航点重拍' : '等待 R-MAT-008 自动质检',
    isAbnormal,
    locked,
    life,
    lifeClass: locked ? 'green' : isRetake ? 'red' : isPending ? 'yellow' : 'blue',
    lifeProgress: lifeProgressMap[life] || '20%',
    storageTier: locked ? '热数据 + 证据链留存' : isRetake ? '重拍闭环待回流' : '热数据待处理',
    flowNote: locked ? '复核/报告/工单可引用' : isRetake ? '低质→重拍→复检' : '上传后自动绑定血缘',
    lineage: `${store.currentTask.id}｜${store.currentTask.line}${store.currentTask.range}｜${row.waypoint}｜${type}｜${store.modelOutput?.model || '模型待运行'}｜R-MAT-008`
  }
}))

const filteredRows = computed(() => enrichedRows.value.filter((row) => {
  const kw = keyword.value.trim().toLowerCase()
  const typeOk = activeType.value === '全部' || row.type === activeType.value
  const qcOk = !qualityFilter.value || row.qc === qualityFilter.value
  const kwOk = !kw || [row.name, row.type, row.waypoint, row.qc, row.action].some((x) => String(x).toLowerCase().includes(kw))
  return typeOk && qcOk && kwOk
}))

const materialStats = computed(() => {
  const total = store.materialQueue.length
  const counts = materialTabs.slice(1).map((type) => `${type}${enrichedRows.value.filter((r) => r.type === type).length}`).join(' / ')
  const low = enrichedRows.value.filter((r) => r.isAbnormal).length
  const usableRate = total ? Math.max(0, Math.round(((total - low) / total) * 100)) : 0
  return { total, typeText: counts, usableRate, lowQualityRate: total ? 100 - usableRate : 0 }
})
const pendingSamples = computed(() => store.currentTask.samples.filter((s) => ['待审核', '已标注'].includes(s.status)).length)
const lockedCount = computed(() => enrichedRows.value.filter((row) => row.locked).length)
const lockedRatio = computed(() => progress(lockedCount.value, Math.max(1, store.materialQueue.length)))
const selectedRows = computed(() => enrichedRows.value.filter((row) => selectedNames.value.includes(row.name)))
const pageSelected = computed(() => filteredRows.value.length > 0 && filteredRows.value.every((row) => selectedNames.value.includes(row.name)))
const selectedMaterial = computed(() => enrichedRows.value.find((row) => row.name === selectedMaterialName.value) || enrichedRows.value[0])
const materialAudit = computed(() => store.audit.filter((item) => ['素材管理', '移动工单', 'AI复核'].includes(item.module)).slice(0, 8))

const toggleRow = (name) => {
  selectedNames.value = selectedNames.value.includes(name) ? selectedNames.value.filter((item) => item !== name) : [...selectedNames.value, name]
}
const togglePage = () => {
  const names = filteredRows.value.map((row) => row.name)
  selectedNames.value = pageSelected.value ? selectedNames.value.filter((name) => !names.includes(name)) : [...new Set([...selectedNames.value, ...names])]
}
const selectMaterial = (row) => { selectedMaterialName.value = row.name; store.auditLog('查看素材血缘详情', '素材管理', '-', row.name, row.lineage) }
const onFiles = (event) => { store.handleFiles(event.target.files); event.target.value = ''; store.notify('素材已上传并自动绑定航点/时间/GPS血缘') }
const simulateUpload = () => { store.simulateUpload(); store.notify('采集包已导入，进入待质检队列') }
const runQcAndRoute = () => { store.materialQcPass(); store.auditLog('素材质检通过并流转', '素材管理', '素材上传', 'AI复核', '质检通过素材自动进入AI推理队列，主链路同步推进'); store.notify('质检完成，已进入AI复核节点') }
const recheckByRule = () => { store.auditLog('按规则重跑素材质检', '素材管理', '旧质检结果', 'R-MAT-008重检完成', '规则中心素材质量标准更新后自动重检'); store.notify('已按 R-MAT-008 重跑质检') }
const batchQc = () => { store.materialQcPass(); store.notify('已批量质检并将合格素材送入推理队列') }
const canDelete = (row) => row.isAbnormal && !row.locked
const deleteHint = (row) => row.locked ? '已进入证据链，不可删除' : !row.isAbnormal ? '质检通过素材不可删除，仅可追加说明' : '异常素材可删除，但必须填写原因并留审计'
const askDelete = (row) => { if (!canDelete(row)) { store.notify(deleteHint(row), 'warn'); return } deletePanel.open = true; deletePanel.batch = false; deletePanel.names = [row.name]; deletePanel.reason = '' }
const openBatchDelete = () => {
  const names = selectedRows.value.filter(canDelete).map((row) => row.name)
  if (!names.length) { store.notify('当前选择中没有可删除的异常素材', 'warn'); return }
  deletePanel.open = true; deletePanel.batch = true; deletePanel.names = names; deletePanel.reason = ''
}
const confirmDelete = () => {
  deletePanel.names.forEach((name) => {
    store.deleteMaterial(name)
    store.auditLog(deletePanel.batch ? '批量删除异常素材' : '删除异常素材', '素材管理', name, '已删除', deletePanel.reason)
  })
  selectedNames.value = selectedNames.value.filter((name) => !deletePanel.names.includes(name))
  store.notify(`${deletePanel.names.length} 条异常素材已删除并写入审计`)
  deletePanel.open = false
}
const createRetake = (row) => {
  store.retakeAtMarkedRegion()
  store.currentTask.workorderCreated = true
  store.currentTask.workorderStatus = '已派单'
  store.currentTask.workorderLogs.unshift({ time: now(), status: '重拍工单', content: `${row.name} 低质，已生成 ${row.waypoint} 重拍工单，绑定杆塔与重拍要求`, operator: store.role })
  store.auditLog('生成重拍工单', '素材管理', row.name, '移动工单队列', `低质素材${row.qc}，航点${row.waypoint}进入重拍闭环`)
  store.notify('已生成重拍工单，并同步移动工单队列')
}
</script>

<style scoped>
.head-actions,.section-title,.filter-row,.tab-row,.inline-actions{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.section-title h3{margin-bottom:4px}.section-title p{margin:0;color:var(--muted)}.section-gap{margin-top:16px}.material-kpis .card{text-align:left}.kpi-link{border:1px solid var(--line);cursor:pointer;transition:.15s}.kpi-link:hover{transform:translateY(-2px);box-shadow:0 20px 44px rgba(15,23,42,.1)}.kpi-head{display:flex;justify-content:space-between;align-items:center;gap:8px;color:#475467;font-weight:800}.kpi-link strong{display:block;font-size:38px;line-height:1;margin:14px 0 8px}.kpi-link p{margin:0 0 12px;color:#667085}.kpi-link small{display:block;margin-top:10px;color:#667085;line-height:1.5}.danger-soft{background:#fff9f9}.segmented{background:linear-gradient(90deg,#fee4e2,#fff7ed,#eef4ff)}.upload-lineage{grid-template-columns:1fr 1fr}.drop{display:grid;place-items:center;gap:8px;min-height:160px;border:2px dashed #93c5fd;border-radius:18px;background:#eff6ff;cursor:pointer;margin:14px 0;color:#2563eb}.drop input{display:none}.drop span{color:#64748b}.edge-note{margin-top:12px;padding:12px;border-radius:14px;background:#f8fafc;color:#475467;line-height:1.6}.lineage-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}.lineage-item{text-align:left;border:1px solid #bfdbfe;background:#f8fbff;border-radius:14px;padding:12px;cursor:pointer}.lineage-item b{display:block;margin-bottom:6px}.lineage-item span{color:#667085;line-height:1.45}.tab{border:0;border-radius:999px;background:#eef4ff;color:#175cd3;font-weight:900;padding:9px 14px;cursor:pointer}.tab.active{background:#2563eb;color:#fff}.modality-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:12px}.modality-card{text-align:left;border:1px solid var(--line);background:#fff;border-radius:16px;padding:14px;cursor:pointer}.modality-card .icon{display:inline-flex;width:36px;height:36px;border-radius:12px;background:#eff6ff;align-items:center;justify-content:center;margin-bottom:8px}.modality-card b,.modality-card small,.modality-card em{display:block}.modality-card small{color:#667085;line-height:1.4;margin:7px 0}.modality-card em{font-style:normal;color:#175cd3;font-weight:800;font-size:12px}.filter-row{justify-content:flex-start;margin:12px 0}.filter-row input,.filter-row select{min-width:220px}.rule-source{padding:10px 12px;border-radius:14px;background:#fffbeb;color:#92400e;margin:10px 0}.link-btn{border:0;background:transparent;color:#175cd3;font-weight:900;cursor:pointer;padding:0}.material-table th:first-child,.material-table td:first-child{width:38px}.material-table tr.locked{background:#f8fffb}.material-table tr.abnormal{box-shadow:inset 4px 0 0 #f79009}.lifecycle-mini{height:7px;background:#eef2f7;border-radius:999px;overflow:hidden;margin:7px 0}.lifecycle-mini i{display:block;height:100%;background:#12b76a;border-radius:999px}.status-flow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:14px 0}.status-flow span{display:inline-flex;align-items:center;gap:8px;border-radius:999px;background:#eef4ff;color:#175cd3;font-weight:900;padding:8px 11px}.status-flow span:not(:last-child)::after{content:'→';color:#667085}.archive-box{border:1px solid var(--line);border-radius:14px;padding:14px;background:#f9fafb}.archive-box b,.archive-box span{display:block}.archive-box span{color:#667085;margin-top:6px}.storage-bars{display:grid;gap:10px}.storage-bars span{display:grid;grid-template-columns:88px 1fr;gap:10px;align-items:center}.storage-bars i{display:block;height:10px;border-radius:999px;background:#2563eb}.cluster-item{border:1px solid var(--line);border-radius:14px;padding:12px;background:#f8fafc;margin:10px 0}.cluster-item b,.cluster-item span{display:block}.cluster-item span{color:#667085;margin-top:5px}.quality-row{border-bottom:1px solid var(--line);padding:10px 0}.quality-row b,.quality-row span{display:block}.quality-row span{color:#667085;margin-top:4px}.drawer-mask{position:fixed;inset:0;background:rgba(15,23,42,.28);z-index:30;display:flex;justify-content:flex-end}.drawer{width:460px;max-width:94vw;background:#fff;height:100%;padding:24px;box-shadow:-20px 0 44px rgba(15,23,42,.18);overflow:auto}.delete-list{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.delete-list span{background:#fef3f2;color:#b42318;border-radius:999px;padding:7px 10px;font-weight:800}.mini-label{display:block;font-size:13px;color:#475467;font-weight:900;margin:14px 0}.mini-label textarea{width:100%;margin-top:8px}.right-actions{justify-content:flex-end}@media(max-width:1160px){.upload-lineage,.modality-grid,.lineage-grid{grid-template-columns:1fr}.head-actions{justify-content:flex-start}}
</style>
