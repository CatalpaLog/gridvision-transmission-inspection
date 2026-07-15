<template>
  <PageHeader title="缺陷知识库" desc="把标准、处置、案例和样本回流做成可检索、可引用、可追溯、可审核的业务工具。"><LiveStatus /></PageHeader>

  <div class="card section-gap standard-matrix">
    <div class="toolbar matrix-head">
      <div>
        <h3>定级依据与电压等级矩阵</h3>
        <p class="small">知识库中的正式定级不使用通用三色标签，而是结合电压等级、缺陷部位、资产上下文和行业规程进行判定。</p>
      </div>
      <span class="pill blue">人工正式定级依据</span>
    </div>
    <div class="basis-list"><span v-for="basis in store.defectStandardBasis" :key="basis.name">{{ basis.name }}：{{ basis.desc }}</span></div>
    <div class="matrix-table-wrap">
      <table class="table">
        <thead><tr><th>电压等级</th><th>缺陷部位</th><th>一般</th><th>严重</th><th>危急</th></tr></thead>
        <tbody><tr v-for="row in store.defectLevelMatrix" :key="`${row.voltage}-${row.part}`"><td>{{ row.voltage }}</td><td>{{ row.part }}</td><td>{{ row.normal }}</td><td>{{ row.serious }}</td><td>{{ row.critical }}</td></tr></tbody>
      </table>
    </div>
  </div>

  <section class="knowledge-command section-gap">
    <aside class="card filter-panel command-card">
      <div class="toolbar tight"><h3>知识检索</h3><span class="pill gray">筛选入口</span></div>
      <input v-model="keyword" class="search full" placeholder="搜索缺陷、杆塔、处置关键词" />
      <div class="filter-grid">
        <label>设备类型<select v-model="deviceType" class="search full"><option value="">全部设备</option><option>绝缘子</option><option>导线</option><option>金具</option><option>杆塔</option></select></label>
        <label>缺陷等级<select v-model="level" class="search full"><option value="">全部等级</option><option>危急</option><option>严重</option><option>一般</option><option>轻微</option></select></label>
        <label>适用场景<select v-model="scene" class="search full"><option value="">全部场景</option><option>可见光巡检</option><option>红外复核</option><option>现场处置</option></select></label>
      </div>
      <div class="version-card">
        <b>标准库版本 v2026.06</b>
        <p>更新人：运检部标准组｜更新时间：2026-06-20</p>
        <button class="btn" @click="showHistory = !showHistory">查看版本变更</button>
      </div>
      <ul v-if="showHistory" class="history-list">
        <li>2026.06：补充雨后绝缘子破损判定口径。</li>
        <li>2026.05：调整严重缺陷处置时限说明。</li>
      </ul>
    </aside>

    <section class="card command-card top-card">
      <div class="toolbar tight">
        <div><h3>常用知识 TOP5</h3><p class="small">高频条目置顶，点击后右侧详情、三库联动和样本回流同步更新。</p></div>
        <span class="pill green">{{ filteredEntries.length }} 条</span>
      </div>
      <div class="top-list compact-top">
        <button v-for="entry in topEntries" :key="entry.id" :class="['entry-chip', { active: selectedEntry.id === entry.id }]" @click="selectEntry(entry)">
          <img class="top-entry-image" :src="entry.image" :alt="`${entry.name}典型案例`" />
          <span class="top-entry-copy"><b>{{ entry.name }}</b><span>{{ entry.device }}｜{{ entry.level }}｜引用{{ entry.usage }}次</span></span>
        </button>
      </div>
    </section>

    <section class="card command-card active-brief">
      <div class="toolbar tight">
        <div><h3>当前条目快照</h3><p class="small">用于复核、报告、工单引用前的快速确认。</p></div>
        <span :class="['pill', levelColor(selectedEntry.level)]">{{ selectedEntry.level }}</span>
      </div>
      <div class="brief-media">
        <img :src="selectedEntry.image" :alt="`${selectedEntry.name}当前条目图片`" />
        <div><div class="brief-title"><b>{{ selectedEntry.name }}</b><span>{{ selectedEntry.standardCode }}｜引用{{ selectedEntry.usage }}次</span></div><p>{{ selectedEntry.summary }}</p></div>
      </div>
      <div class="brief-actions">
        <button class="btn" @click="quoteStandard">关联到AI复核</button>
        <button class="btn green" @click="quoteSolution">引用到报告/工单</button>
        <button class="btn yellow" @click="quoteCase">引用案例为证据</button>
      </div>
    </section>
  </section>

  <section class="knowledge-detail-grid section-gap">
    <section class="card list-panel">
      <div class="toolbar">
        <div><h3>条目列表</h3><p class="small">列表采用清晰的图文横向卡片，图片、摘要、等级与标准信息保持完整可读；选中后右侧详情同步更新。</p></div>
        <button class="btn green" @click="openCreateForm()">人工新建条目</button>
      </div>

      <form v-if="showCreateForm" class="new-entry-form" @submit.prevent="saveNewEntry">
        <div class="toolbar tight">
          <div><h3>人工新建知识条目</h3><p class="small">录入后立即进入条目列表、右侧详情和三库联动结果，不再只是静态按钮。</p></div>
          <button type="button" class="btn" @click="cancelCreateForm">收起</button>
        </div>
        <div class="new-entry-grid">
          <label>缺陷名称<input v-model.trim="draftEntry.name" class="search full" placeholder="例如：复合绝缘子伞裙破损" /></label>
          <label>设备类型<select v-model="draftEntry.device" class="search full"><option>绝缘子</option><option>导线</option><option>金具</option><option>杆塔</option></select></label>
          <label>缺陷等级<select v-model="draftEntry.level" class="search full"><option>一般</option><option>严重</option><option>危急</option><option>轻微</option></select></label>
          <label>适用场景<select v-model="draftEntry.scene" class="search full"><option>可见光巡检</option><option>红外复核</option><option>现场处置</option></select></label>
          <label class="wide">缺陷摘要<textarea v-model.trim="draftEntry.summary" class="search full" placeholder="说明识别现象、影响范围和初步判断依据"></textarea></label>
        </div>
        <div class="brief-actions">
          <button type="submit" class="btn green">保存并选中条目</button>
          <button type="button" class="btn yellow" @click="saveNewEntry(true)">保存并生成候选样本</button>
        </div>
      </form>
      <div v-if="!filteredEntries.length" class="empty">没有匹配条目，可调整筛选条件或从候选样本审核入库，也可以直接人工新建条目。</div>
      <div v-else class="entry-grid">
        <article v-for="entry in filteredEntries" :key="entry.id" :class="['entry-row', { active: selectedEntry.id === entry.id }]" @click="selectEntry(entry)">
          <button class="entry-image-button" type="button" :aria-label="`查看${entry.name}高清图片`" @click.stop="openPreview(entry)">
            <img class="entry-thumb" :src="entry.image" :alt="`${entry.name}案例图片`" loading="lazy" decoding="async" />
            <span>查看高清图</span>
          </button>
          <div class="entry-copy">
            <div class="entry-heading">
              <b>{{ entry.name }}</b>
              <span :class="['pill', levelColor(entry.level)]">{{ entry.level }}</span>
            </div>
            <p>{{ entry.summary }}</p>
            <div class="entry-meta">
              <span class="pill gray">{{ entry.device }}</span>
              <span class="pill">{{ entry.scene }}</span>
              <span class="usage-text">引用 {{ entry.usage }} 次</span>
            </div>
            <div class="entry-footer">
              <span>{{ entry.standardCode }}</span>
              <button class="btn" @click.stop="selectEntry(entry)">查看详情</button>
            </div>
          </div>
        </article>
      </div>
    </section>

    <section class="card detail-panel">
      <div class="toolbar">
        <div><h3>{{ selectedEntry.name }}</h3><p class="small">{{ selectedEntry.standardCode }}｜历史引用 {{ selectedEntry.usage }} 次</p></div>
        <span :class="['pill', levelColor(selectedEntry.level)]">{{ selectedEntry.level }}</span>
      </div>
      <figure class="detail-hero">
        <img :src="selectedEntry.image" :alt="`${selectedEntry.name}典型图像`" decoding="async" />
        <figcaption><b>{{ selectedEntry.caseTitle }}</b><span>{{ selectedEntry.device }}｜{{ selectedEntry.scene }}</span></figcaption>
        <button class="hero-preview-button" type="button" @click="openPreview(selectedEntry)">查看高清大图</button>
      </figure>
      <div class="detail-tabs">
        <button v-for="tab in tabs" :key="tab" :class="{ active: activeTab === tab }" @click="activeTab = tab">{{ tab }}</button>
      </div>
      <div class="detail-content">
        <template v-if="activeTab === '标准详情'">
          <div class="detail-block"><b>缺陷定义</b><p>{{ selectedEntry.definition }}</p></div>
          <div class="detail-block"><b>分级判定</b><p>{{ selectedEntry.grading }}</p></div>
          <div class="detail-block"><b>安全注意事项</b><p>{{ selectedEntry.safety }}</p></div>
        </template>
        <template v-else-if="activeTab === '处置方案'">
          <div class="linked-card"><b>{{ selectedEntry.solutionTitle }}</b><ol><li v-for="step in selectedEntry.solution" :key="step">{{ step }}</li></ol></div>
        </template>
        <template v-else-if="activeTab === '典型案例'">
          <div class="linked-card case-detail">
            <img :src="selectedEntry.image" :alt="selectedEntry.caseTitle" />
            <div><b>{{ selectedEntry.caseTitle }}</b><p>相似样本：{{ selectedEntry.samples.join('、') }}</p><p>用于AI复核证据链、报告引用和现场处置说明。</p></div>
          </div>
        </template>
        <template v-else>
          <ul class="history-list"><li v-for="reference in selectedEntry.references" :key="reference.id"><button class="link-button" @click="go(reference.route)">{{ reference.name }}</button>｜{{ reference.type }}｜{{ reference.time }}</li></ul>
        </template>
      </div>
    </section>
  </section>

  <section class="knowledge-link-grid section-gap">
    <div class="card linked-card-block">
      <div class="toolbar"><div><h3>三库联动结果</h3><p class="small">选中一个标准后，处置方案、典型案例、引用记录和候选样本自动跟随。</p></div><span class="pill green">当前：{{ selectedEntry.name }}</span></div>
      <div class="grid g4 linked-summary">
        <button class="linked-step" @click="activeTab = '标准详情'"><b>缺陷标准</b><span>{{ selectedEntry.grading }}</span></button>
        <button class="linked-step" @click="activeTab = '处置方案'"><b>处置方案</b><span>{{ selectedEntry.solutionTitle }}</span></button>
        <button class="linked-step" @click="activeTab = '典型案例'"><b>典型案例</b><span>{{ selectedEntry.caseTitle }}</span></button>
        <button class="linked-step" @click="activeTab = '引用记录'"><b>双向溯源</b><span>{{ selectedEntry.references.length }} 条引用记录</span></button>
      </div>
    </div>

    <div class="ops-stack">
      <div class="card ai mini-action-card">
        <h3>当前知识动作</h3>
        <p>{{ store.knowledgeAction }}</p>
        <div class="action-grid"><button class="btn" @click="go('/review')">去复核页使用</button><button class="btn green" @click="go('/report')">去报告页引用</button><button class="btn yellow" @click="go('/mobile')">去工单页查看</button></div>
      </div>
      <div class="card warn mini-action-card">
        <h3>审核入库</h3>
        <p>明确知识从哪里来，再进入候选库审核。</p>
        <div class="actions"><button class="btn" @click="createCandidate('复核漏检/误检样本')">复核样本入库</button><button class="btn yellow" @click="createCandidate('历史典型缺陷')">历史案例入库</button><button class="btn green" @click="openCreateForm()">人工新建条目</button></div>
        <p class="small">当前来源：{{ currentSource }}</p>
      </div>
    </div>
  </section>

  <section class="flywheel-layout section-gap">
    <div class="card ai">
      <div class="toolbar">
        <div><h3>数据飞轮操作台</h3><p class="small">每个节点都是入口，不再只是说明文字。</p></div>
        <span class="pill green">本月沉淀 {{ flywheelStats.deposit }} 条</span>
      </div>
      <div class="flywheel-grid">
        <button v-for="node in flywheelNodes" :key="node.name" class="flywheel-card" @click="runFlywheel(node)">
          <b>{{ node.name }}</b><strong>{{ node.count }}</strong><p>{{ node.desc }}</p><span class="pill">{{ node.action }}</span>
        </button>
      </div>
    </div>
    <div class="card ok sample-audit-card">
      <h3>样本审核</h3>
      <p>候选样本需要标注、审核，再进入训练集。</p>
      <button class="btn" @click="store.createSampleFromReview">从复核结果生成样本</button>
      <button class="btn yellow" @click="store.bulkLabelSamples">批量标注</button>
      <button class="btn green" @click="store.pushSamplesToTraining">送入训练集</button>
    </div>
  </section>

  <div class="card section-gap">
    <div class="toolbar"><h3>待标注样本库</h3><button class="btn green" @click="store.pushSamplesToTraining">批量入训练集</button></div>
    <BaseTable :headers="['样本','来源','类型','标签','状态','责任人']" :keys="['id','source','type','label','status','owner']" :rows="store.currentTask.samples" filter-key="status">
      <template #toolbar><button class="btn yellow" @click="store.bulkLabelSamples">批量标注</button></template>
      <template #actions="{ row }"><button class="btn green" :disabled="row.status === '已入训练集'" @click="store.approveSample(row.id)">审核入训练集</button></template>
    </BaseTable>
  </div>

  <Teleport to="body">
    <div v-if="previewEntry" class="image-preview-overlay" role="dialog" aria-modal="true" :aria-label="`${previewEntry.name}高清图片预览`" @click.self="closePreview">
      <div class="image-preview-dialog">
        <div class="image-preview-head">
          <div><b>{{ previewEntry.name }}</b><span>{{ previewEntry.caseTitle }}</span></div>
          <button type="button" @click="closePreview">关闭</button>
        </div>
        <img :src="previewEntry.image" :alt="`${previewEntry.name}高清图片`" />
        <div class="image-preview-meta">
          <span class="pill gray">{{ previewEntry.device }}</span>
          <span :class="['pill', levelColor(previewEntry.level)]">{{ previewEntry.level }}</span>
          <span class="pill">{{ previewEntry.scene }}</span>
        </div>
      </div>
    </div>
  </Teleport>
</template>


<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import BaseTable from '../components/BaseTable.vue'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const keyword = ref('')
const deviceType = ref('')
const level = ref('')
const scene = ref('')
const showHistory = ref(false)
const currentSource = ref('未选择')
const showCreateForm = ref(false)
const draftEntry = ref({ name: '', device: '绝缘子', level: '一般', scene: '可见光巡检', summary: '' })
const tabs = ['标准详情', '处置方案', '典型案例', '引用记录']
const activeTab = ref('标准详情')
const previewEntry = ref(null)

const baseEntries = [
  { id:'insulator-broken', image:'/knowledge/insulator-broken.jpg', name:'绝缘子破损', device:'绝缘子', level:'严重', scene:'可见光巡检', usage:128, standardCode:'缺陷标准库 v2026.06', summary:'裂纹、缺口、闪络痕迹分级，影响爬电距离和绝缘性能。', definition:'绝缘子本体出现裂纹、缺口、破片或明显闪络烧蚀痕迹，可能降低绝缘性能。', grading:'轻微为表面轻微缺口；一般为局部破损但未影响串体；严重为破损面积明显或伴随闪络；危急为断裂、脱落或存在立即停电风险。', solutionTitle:'严重缺陷处置：24小时内现场复核并整改', caseTitle:'青云线#28 暴雨后绝缘子破损', safety:'登塔前确认作业票、接地线、风速和安全距离，AI识别结果只作为辅助证据。', samples:['S-001','S-002','S-雨后-17'], solution:['核对AI框定区域与原始图片','按严重等级生成处置建议','派发现场复核工单','整改后上传前后对比照片并验收'], references:[{ id:'R-001', name:'AI复核 PI-20260626-001', type:'复核引用', time:'09:31', route:'/review' }, { id:'R-002', name:'报告门禁 PI-20260626-001', type:'报告引用', time:'10:12', route:'/report' }, { id:'R-003', name:'工单 WO-001', type:'工单引用', time:'10:35', route:'/mobile' }] },
  { id:'wire-broken', image:'/knowledge/wire-broken.jpg', name:'导线断股', device:'导线', level:'危急', scene:'可见光巡检', usage:76, standardCode:'缺陷标准库 v2026.06', summary:'断股数量、位置、散股长度和受力影响判定。', definition:'导线出现断股、散股或明显机械损伤，影响导线载流和机械强度。', grading:'断股数量较多、位于耐张段或伴随放电痕迹时判为危急。', solutionTitle:'危急缺陷处置：4小时内派单，必要时停电检修', caseTitle:'江北线#44 大风后导线断股', safety:'必须核对线路负荷和带电距离，高风险情况下优先申请停电检修。', samples:['S-DX-011','S-DX-018'], solution:['确认断股位置和数量','同步调度与运检负责人','生成危急工单','现场处理后复拍验收'], references:[{ id:'R-011', name:'告警 AL-004', type:'告警引用', time:'08:48', route:'/alerts' }] },
  { id:'hardware-rust', image:'/knowledge/hardware-rust.jpg', name:'金具锈蚀', device:'金具', level:'一般', scene:'现场处置', usage:64, standardCode:'缺陷标准库 v2026.05', summary:'面积、深度、承力影响和连接部位风险分级。', definition:'金具表面或连接处出现锈蚀，需评估承力影响和扩展趋势。', grading:'轻微为表面浮锈；一般为局部锈蚀；严重为承力部位明显腐蚀。', solutionTitle:'一般缺陷处置：7日内闭环', caseTitle:'南桥线#19 金具锈蚀复发', safety:'作业前检查连接件受力状态，避免误判普通锈蚀和承力件腐蚀。', samples:['S-JJ-007'], solution:['记录锈蚀面积和深度','生成下次巡检观察项','必要时安排更换','更新设备健康评分'], references:[{ id:'R-021', name:'资产台账 T-031', type:'资产引用', time:'11:03', route:'/assets' }] },
  { id:'foreign-object', image:'/knowledge/foreign-object.jpg', name:'异物悬挂', device:'杆塔', level:'严重', scene:'红外复核', usage:59, standardCode:'缺陷标准库 v2026.06', summary:'杆塔或导线异物悬挂，需结合风速、位置和放电风险判定。', definition:'线路、杆塔、绝缘子串附近存在风筝线、塑料布、树枝等异物。', grading:'接近带电体、风速较高或有放电风险时判定为严重或危急。', solutionTitle:'严重缺陷处置：现场清除并复核', caseTitle:'东岭线#12 大风异物悬挂', safety:'清除异物前必须确认安全距离和作业方式，必要时使用绝缘工具。', samples:['S-YW-003','S-YW-009'], solution:['确认异物位置','判断是否接近带电体','派发清除工单','上传清除前后照片'], references:[{ id:'R-031', name:'移动工单 WO-东岭-12', type:'工单引用', time:'14:20', route:'/mobile' }] },
  { id:'tower-tilt', image:'/knowledge/tower-tilt.jpg', name:'杆塔倾斜', device:'杆塔', level:'危急', scene:'可见光巡检', usage:41, standardCode:'缺陷标准库 v2026.04', summary:'结合倾角、基础沉降和历史趋势判断结构风险。', definition:'杆塔姿态异常、基础沉降或构件变形导致结构稳定性下降。', grading:'倾斜持续扩大或伴随基础开裂时按危急处理。', solutionTitle:'危急缺陷处置：立即复核并限制运行风险', caseTitle:'溪口线#07 台风后杆塔倾斜', safety:'现场靠近前需评估倒塔风险，优先设置警戒区。', samples:['S-GT-002'], solution:['复核倾角和基础沉降','联动设备台账历史数据','发起危急告警','形成抢修工单'], references:[{ id:'R-041', name:'设备台账 T-007', type:'资产引用', time:'15:11', route:'/assets' }] }
]

const customEntries = ref([])
const entries = computed(() => [...baseEntries, ...customEntries.value])
const selectedEntry = ref(baseEntries[0])
const topEntries = computed(() => [...entries.value].sort((a, b) => b.usage - a.usage).slice(0, 5))
const filteredEntries = computed(() => entries.value.filter((entry) => {
  const text = `${entry.name}${entry.device}${entry.level}${entry.scene}${entry.summary}${entry.definition}`
  return (!keyword.value || text.includes(keyword.value)) && (!deviceType.value || entry.device === deviceType.value) && (!level.value || entry.level === level.value) && (!scene.value || entry.scene === scene.value)
}))
const flywheelStats = computed(() => ({ deposit: 32 + store.currentTask.samples.length, approved: store.currentTask.samples.filter((sample) => ['已标注', '已入训练集'].includes(sample.status)).length, trained: store.currentTask.samples.filter((sample) => sample.status === '已入训练集').length }))
const flywheelNodes = computed(() => [
  { name:'业务操作', count:'复核/报告/工单', desc:'业务产生缺陷证据和处理记录', action:'进入AI复核', route:'/review' },
  { name:'自动沉淀', count:`${flywheelStats.value.deposit}条`, desc:'Bad Case进入候选样本库', action:'生成候选样本', fn: store.createSampleFromReview },
  { name:'专家审核', count:`${flywheelStats.value.approved}条`, desc:'确认标签和处置方案', action:'批量标注', fn: store.bulkLabelSamples },
  { name:'反哺AI', count:`${flywheelStats.value.trained}条`, desc:'进入训练集并形成版本关联记录', action:'送入训练集', fn: store.pushSamplesToTraining, route:'/governance' }
])

const selectEntry = (entry) => { selectedEntry.value = entry; activeTab.value = '标准详情'; store.viewDefectStandard(entry.name) }
const levelColor = (value) => ({ 危急:'red', 严重:'red', 一般:'yellow', 轻微:'green' }[value] || 'gray')
const go = (path) => router.push(path)
const openPreview = (entry) => { previewEntry.value = entry }
const closePreview = () => { previewEntry.value = null }
const quoteStandard = () => { store.viewDefectStandard(selectedEntry.value.name); activeTab.value = '标准详情' }
const quoteSolution = () => { store.applySolution(selectedEntry.value.level); activeTab.value = '处置方案' }
const quoteCase = () => { store.citeCase(selectedEntry.value.caseTitle); activeTab.value = '典型案例' }
const resetDraft = () => { draftEntry.value = { name: '', device: '绝缘子', level: '一般', scene: '可见光巡检', summary: '' } }
const openCreateForm = () => { currentSource.value = '人工新建条目'; showCreateForm.value = true }
const cancelCreateForm = () => { showCreateForm.value = false; resetDraft() }
const saveNewEntry = (alsoCreateSample = false) => {
  const name = draftEntry.value.name || `人工补充缺陷-${customEntries.value.length + 1}`
  const entry = {
    id: `custom-${Date.now()}`,
    name,
    device: draftEntry.value.device,
    level: draftEntry.value.level,
    scene: draftEntry.value.scene,
    usage: 1,
    image: '/knowledge/insulator-broken.jpg',
    standardCode: '人工补充条目｜待专家审核',
    summary: draftEntry.value.summary || '由现场复核或人工经验补充的缺陷知识，保存后进入候选知识库，待专家审核后纳入正式标准库。',
    definition: draftEntry.value.summary || '人工新建条目尚需专家补充完整定义。',
    grading: `${draftEntry.value.level}：由人工录入，需结合电压等级、缺陷部位和现场证据复核。`,
    solutionTitle: `${draftEntry.value.level}缺陷候选处置：待专家审核`,
    caseTitle: `${name} 候选案例`,
    safety: '未审核条目仅作为候选知识，不直接替代现场作业票和人工正式定级。',
    samples: ['人工新建'],
    solution: ['补充缺陷定义和证据图', '由专家审核分级口径', '审核通过后引用到报告和工单', '进入样本回流闭环'],
    references: [{ id: `R-${Date.now()}`, name: '人工新建知识条目', type: '候选入库', time: '刚刚', route: '/knowledge' }]
  }
  customEntries.value.unshift(entry)
  selectEntry(entry)
  showCreateForm.value = false
  currentSource.value = `人工新建：${name}`
  if (alsoCreateSample) store.createSampleFromReview()
  store.auditLog('人工新建知识条目', '缺陷知识库', '-', name, `设备=${entry.device}，等级=${entry.level}，场景=${entry.scene}`)
  store.notify(`${name} 已进入候选知识条目`)
  resetDraft()
}
const createCandidate = (source) => {
  currentSource.value = source
  if (source === '人工新建') { openCreateForm(); return }
  store.createSampleFromReview()
}

const runFlywheel = (node) => { if (node.fn) node.fn(); if (node.route) router.push(node.route) }
</script>

<style scoped>
.section-gap { margin-top:18px; }
.standard-matrix{overflow:hidden}.matrix-head{align-items:flex-start}.matrix-table-wrap{overflow:auto}.basis-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0 16px}.basis-list span{display:block;border:1px solid #dbeafe;background:#eff6ff;color:#1e40af;border-radius:14px;padding:11px 13px;font-size:13px;line-height:1.6}
.knowledge-command{display:grid;grid-template-columns:minmax(300px,.78fr) minmax(420px,1.2fr) minmax(420px,1fr);gap:18px;align-items:stretch}.command-card{min-height:unset}.toolbar.tight{margin-bottom:10px}.filter-panel label{display:block;margin:10px 0 6px;font-weight:900;color:#334155}.filter-grid{display:grid;grid-template-columns:1fr;gap:10px}.filter-grid label{margin:0}.search.full{width:100%}.version-card{margin-top:14px;padding:14px;border-radius:16px;background:#f8fafc;border:1px solid #e2e8f0}.history-list{margin:8px 0 0;padding-left:18px;color:#64748b;line-height:1.9}
.top-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.compact-top{align-content:start}.entry-chip{border:1px solid #e2e8f0;border-radius:14px;padding:9px;background:#fff;text-align:left;cursor:pointer;transition:.16s;display:grid;grid-template-columns:92px minmax(0,1fr);gap:11px;align-items:center;overflow:hidden}.top-entry-image{width:92px;height:66px;border-radius:10px;object-fit:cover;background:#e2e8f0}.top-entry-copy{min-width:0}.top-entry-copy b,.top-entry-copy span{display:block}.top-entry-copy b{font-size:15px}.top-entry-copy span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#64748b;font-size:12px;margin-top:5px}.entry-chip:hover,.entry-row:hover,.linked-step:hover,.flywheel-card:hover{transform:translateY(-2px);box-shadow:0 12px 26px rgba(15,23,42,.08)}.entry-chip.active{border-color:#60a5fa;background:#eff6ff}
.active-brief{background:linear-gradient(180deg,#fff,#f8fbff)}.brief-media{display:grid;grid-template-columns:180px minmax(0,1fr);gap:14px;align-items:stretch;margin-top:10px}.brief-media>img{width:180px;height:126px;object-fit:cover;border-radius:16px;border:1px solid #dbeafe;background:#e2e8f0}.brief-title{border:1px solid #e2e8f0;background:#f8fafc;border-radius:16px;padding:12px;margin:0 0 8px}.brief-title b,.brief-title span{display:block}.brief-title span{color:#64748b;font-size:12px;margin-top:4px}.active-brief p{color:#64748b;line-height:1.7}.brief-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.knowledge-detail-grid{display:grid;grid-template-columns:minmax(0,1.18fr) minmax(500px,.82fr);gap:20px;align-items:start}.list-panel,.detail-panel{min-height:unset}.list-panel .toolbar{align-items:flex-start}.entry-grid{display:grid;grid-template-columns:1fr;gap:14px}.entry-row{display:grid;grid-template-columns:230px minmax(0,1fr);gap:16px;align-items:stretch;border:1px solid #dce5f0;border-radius:18px;padding:14px;cursor:pointer;background:#fff;transition:.18s;overflow:hidden;min-width:0}.entry-row.active{border-color:#3b82f6;box-shadow:inset 5px 0 #3b82f6,0 12px 28px rgba(37,99,235,.09);background:#fbfdff}.entry-image-button{position:relative;border:0;padding:0;background:#e2e8f0;border-radius:14px;overflow:hidden;cursor:zoom-in;min-height:150px}.entry-thumb{display:block;width:100%;height:100%;min-height:150px;aspect-ratio:16/10;border-radius:14px;object-fit:cover;background:#e2e8f0;image-rendering:auto}.entry-image-button span{position:absolute;right:10px;bottom:10px;border-radius:999px;padding:6px 10px;background:rgba(15,23,42,.78);color:#fff;font-size:12px;font-weight:800;backdrop-filter:blur(8px)}.entry-copy{display:flex;min-width:0;flex-direction:column;justify-content:center}.entry-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.entry-heading b{font-size:20px;line-height:1.35;letter-spacing:-.02em;word-break:keep-all}.entry-row p{margin:8px 0 10px;color:#52637a;line-height:1.75;font-size:14px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.entry-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px}.usage-text{margin-left:auto;color:#64748b;font-size:13px;font-weight:700;white-space:nowrap}.entry-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;padding-top:12px;border-top:1px solid #edf2f7}.entry-footer>span{color:#64748b;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.entry-footer .btn{margin:0;white-space:nowrap}
.detail-panel{position:sticky;top:16px;min-height:560px}.detail-hero{position:relative;margin:14px 0 16px;border-radius:20px;overflow:hidden;height:330px;background:#0f172a;box-shadow:0 18px 36px rgba(15,23,42,.14)}.detail-hero img{display:block;width:100%;height:100%;object-fit:cover;image-rendering:auto}.detail-hero:after{content:'';position:absolute;inset:48% 0 0;background:linear-gradient(transparent,rgba(15,23,42,.86))}.detail-hero figcaption{position:absolute;left:18px;right:150px;bottom:17px;z-index:1;color:#fff}.detail-hero figcaption b,.detail-hero figcaption span{display:block}.detail-hero figcaption b{font-size:18px}.detail-hero figcaption span{font-size:13px;color:#dbeafe;margin-top:5px}.hero-preview-button{position:absolute;right:16px;bottom:16px;z-index:2;border:1px solid rgba(255,255,255,.38);border-radius:999px;padding:9px 13px;background:rgba(255,255,255,.92);color:#1d4ed8;font-weight:900;cursor:zoom-in}.detail-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.detail-tabs button{border:0;border-radius:999px;padding:9px 13px;background:#f1f5f9;color:#64748b;font-weight:900;cursor:pointer}.detail-tabs button.active{background:#eaf2ff;color:#2563eb}.detail-content{border:1px solid #e2e8f0;border-radius:18px;padding:18px;background:#f8fafc;min-height:310px}.detail-block{margin-bottom:16px}.detail-block:last-child{margin-bottom:0}.detail-block b{font-size:15px}.detail-block p{margin:7px 0 0;color:#475569;line-height:1.85}.linked-card ol{color:#475569;line-height:1.9;padding-left:20px}.case-detail{display:grid;grid-template-columns:210px minmax(0,1fr);gap:16px;align-items:center}.case-detail img{width:210px;height:145px;border-radius:14px;object-fit:cover;background:#e2e8f0}.link-button{border:0;background:none;color:#2563eb;font-weight:900;cursor:pointer}
.knowledge-link-grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(340px,.55fr);gap:18px;align-items:stretch}.linked-summary .linked-step{min-height:112px;border:1px solid #bbf7d0;border-radius:18px;background:#fff;text-align:left;padding:16px;cursor:pointer;transition:.16s}.linked-step b,.linked-step span{display:block}.linked-step span{color:#64748b;margin-top:8px;line-height:1.5}.ops-stack{display:grid;gap:16px}.mini-action-card{min-height:0}.action-grid{display:flex;flex-wrap:wrap;gap:8px}
.flywheel-layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(320px,.65fr);gap:18px;align-items:stretch}.flywheel-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.flywheel-card{min-height:150px;border:1px solid #bbf7d0;border-radius:18px;padding:16px;background:#fff;text-align:left;cursor:pointer;transition:.16s}.flywheel-card b,.flywheel-card strong,.flywheel-card p{display:block}.flywheel-card strong{margin:10px 0;font-size:26px;color:#0f172a}.flywheel-card p{color:#64748b;min-height:42px;line-height:1.55}.sample-audit-card{display:flex;flex-direction:column;justify-content:center;gap:10px}.sample-audit-card p{color:#475569;line-height:1.7}.empty{padding:22px;border:1px dashed #bfdbfe;border-radius:16px;background:#f8fbff;color:#64748b}
.new-entry-form{border:1px solid #bbf7d0;background:#f0fdf4;border-radius:18px;padding:14px;margin:14px 0}.new-entry-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.new-entry-grid label{font-weight:900;color:#334155;font-size:13px}.new-entry-grid .wide{grid-column:1/-1}.new-entry-form textarea{min-height:92px;resize:vertical}.brief-actions .btn{white-space:nowrap}
.image-preview-overlay{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:32px;background:rgba(2,6,23,.82);backdrop-filter:blur(10px)}.image-preview-dialog{width:min(1180px,94vw);max-height:92vh;overflow:auto;border-radius:22px;background:#fff;box-shadow:0 30px 90px rgba(0,0,0,.42)}.image-preview-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 18px;border-bottom:1px solid #e2e8f0}.image-preview-head div{min-width:0}.image-preview-head b,.image-preview-head span{display:block}.image-preview-head b{font-size:20px}.image-preview-head span{margin-top:4px;color:#64748b;font-size:13px}.image-preview-head button{border:0;border-radius:999px;padding:9px 14px;background:#eaf2ff;color:#2563eb;font-weight:900;cursor:pointer}.image-preview-dialog>img{display:block;width:100%;max-height:72vh;object-fit:contain;background:#0f172a}.image-preview-meta{padding:14px 18px}
@media (max-width: 1440px){.knowledge-command{grid-template-columns:minmax(280px,.8fr) minmax(0,1.2fr)}.active-brief{grid-column:1/-1}.knowledge-detail-grid{grid-template-columns:minmax(0,1fr) minmax(430px,.82fr)}.knowledge-link-grid,.flywheel-layout{grid-template-columns:1fr}.flywheel-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width: 1120px){.knowledge-detail-grid{grid-template-columns:1fr}.detail-panel{position:static}.entry-row{grid-template-columns:250px minmax(0,1fr)}.list-panel,.detail-panel{min-height:unset}}
@media (max-width: 760px){.knowledge-command,.top-list,.filter-grid,.basis-list,.flywheel-grid,.new-entry-grid{grid-template-columns:1fr}.entry-row{grid-template-columns:1fr}.entry-image-button,.entry-thumb{min-height:210px}.entry-footer{align-items:flex-start;flex-direction:column}.entry-footer .btn{width:100%}.brief-media,.case-detail{grid-template-columns:1fr}.brief-media>img,.case-detail img{width:100%;height:210px}.detail-hero{height:260px}.detail-hero figcaption{right:18px;bottom:62px}.hero-preview-button{left:16px;right:auto}.image-preview-overlay{padding:12px}}
</style>