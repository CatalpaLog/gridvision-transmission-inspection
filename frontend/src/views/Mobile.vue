<template>
  <PageHeader title="移动工单" desc="把工单从派发、接单、到场、整改、验收、离线同步做到可操作、可回退、可留痕。">
    <LiveStatus />
  </PageHeader>

  <section class="kpi-grid">
    <article class="ops-kpi">
      <div class="kpi-title">工单状态</div>
      <strong>{{ store.workorderStatus }}</strong>
      <p>当前阶段：{{ currentStageLabel }}｜状态驱动可执行动作</p>
      <div class="progress-track"><span :style="{ width: lifecyclePercent + '%' }"></span></div>
    </article>
    <article :class="['ops-kpi', slaStatus.className]">
      <div class="kpi-title">SLA剩余时长</div>
      <strong>{{ slaStatus.label }}</strong>
      <p>规则来源：R-SLA-004｜{{ store.defectLevel }}缺陷 {{ slaTargetText }}</p>
      <div class="progress-track reverse"><span :style="{ width: slaStatus.percent + '%' }"></span></div>
      <button class="link-btn" @click="go('alerts')">查看超时预警</button>
    </article>
    <article :class="['ops-kpi', evidenceReady ? 'ok' : 'warn']">
      <div class="kpi-title">整改证据</div>
      <strong>{{ evidenceUploaded }}/{{ requiredEvidence.length }} 份</strong>
      <p>整改前后照片需带 GPS、时间、人员、杆塔编号水印</p>
      <div class="progress-track"><span :style="{ width: evidencePercent + '%' }"></span></div>
    </article>
    <article :class="['ops-kpi', pendingSyncCount ? 'risk' : 'ok']">
      <div class="kpi-title">离线待同步</div>
      <strong>{{ pendingSyncCount }} 条</strong>
      <p>高危整改回执优先回传｜同步失败会进入告警中心</p>
      <div class="progress-track segmented"><span :style="{ width: offlineSyncPercent + '%' }"></span></div>
    </article>
  </section>

  <section class="card sla-card section-gap">
    <div class="toolbar">
      <div>
        <h3>SLA全流程进度</h3>
        <p class="small">派单、到场、整改、验收四段拆分计时；剩余25%预警班组长，剩余10%升级运维主管。</p>
      </div>
      <div class="action-grid">
        <button class="btn" @click="go('rules')">查看SLA规则</button>
        <button class="btn yellow" @click="triggerSlaAlert">触发超时预警</button>
      </div>
    </div>
    <div class="sla-flow">
      <article v-for="node in slaNodes" :key="node.name" :class="['sla-node', node.state]">
        <b>{{ node.name }}</b>
        <span>{{ node.deadline }}</span>
        <small>{{ node.note }}</small>
      </article>
    </div>
  </section>

  <div class="workorder-shell section-gap">
    <section class="card action-board">
      <div class="toolbar">
        <div>
          <h3>工单生命周期操作台</h3>
          <p class="small">只开放当前状态与当前角色允许的动作；状态变更同步主链路、资产台账、驾驶舱、告警中心和审计日志。</p>
        </div>
        <button class="btn" @click="prepareWorkorder">补齐前置条件并生成工单</button>
      </div>

      <div class="stage-line">
        <button v-for="state in states" :key="state" :class="['stage-node', stateClass(state)]" @click="jumpState(state)">
          <span>{{ state }}</span>
          <small>{{ stateHint(state) }}</small>
        </button>
      </div>

      <div class="current-action">
        <div>
          <h4>{{ actionTitle }}</h4>
          <p>{{ actionDesc }}</p>
        </div>
        <span :class="['pill', store.workorderNetwork === '在线' ? 'green' : 'yellow']">{{ store.workorderNetwork }}</span>
      </div>

      <div class="action-zone">
        <div class="zone-head">
          <h4>当前可执行动作</h4>
          <span class="small">角色：{{ store.role }}｜{{ roleBoundary }}</span>
        </div>
        <div class="action-grid strong-actions">
          <button v-for="action in statusActions" :key="action.id" :class="['btn', action.tone]" :disabled="!canRunAction(action).ok" :title="canRunAction(action).reason" @click="runAction(action)">
            {{ action.label }}
          </button>
        </div>
      </div>

      <div class="operator-grid section-gap">
        <div class="op-card">
          <b>拒单 / 驳回原因</b>
          <select v-model="rejectReason" class="search full">
            <option>人员不足</option>
            <option>工具缺失</option>
            <option>天气不满足</option>
            <option>安全距离不满足</option>
            <option>证据水印缺失</option>
          </select>
          <small>拒单、验收驳回、延期、转派均写入审计日志。</small>
        </div>
        <div class="op-card">
          <b>异常处理与审批</b>
          <div class="action-grid">
            <button class="btn yellow" :disabled="!managerCanOperate" title="延期/转派需班组长或运维主管" @click="transferWorkorder">转派</button>
            <button class="btn yellow" :disabled="!managerCanOperate" title="延期需主管审批，SLA变更进入审计" @click="delayWorkorder">延期申请</button>
            <button class="btn" @click="addVoiceNote">语音备注</button>
          </div>
          <small>延期/转派审批通过后，SLA时长同步调整，告警中心重新计时。</small>
        </div>
        <div class="op-card">
          <b>现场结构化表单</b>
          <input v-model="fixForm.measure" placeholder="整改措施" />
          <input v-model="fixForm.material" placeholder="使用耗材" />
          <input v-model="fixForm.worker" placeholder="现场人员" />
          <input v-model="fixForm.signature" placeholder="验收电子签名" />
        </div>
      </div>

      <div class="evidence-gate section-gap">
        <div class="toolbar">
          <div>
            <h3>整改证据质量门禁</h3>
            <p class="small">提交验收前自动校验证据数量、水印、GPS偏差；不通过时拦截并要求补传。</p>
          </div>
          <button class="btn" @click="go('material')">查看素材血缘</button>
        </div>
        <div class="gate-grid">
          <article v-for="item in evidenceGate" :key="item.name" :class="['gate-item', item.pass ? 'pass' : 'fail']">
            <b>{{ item.name }}</b>
            <span>{{ item.pass ? '通过' : '需补齐' }}</span>
            <small>{{ item.desc }}</small>
          </article>
        </div>
      </div>

      <div class="grid g2 section-gap">
        <div class="card warn compact">
          <div class="toolbar"><h3>离线同步队列</h3><button class="btn" @click="toggleNetwork">切换{{ store.workorderNetwork === '在线' ? '离线' : '在线' }}</button></div>
          <p>{{ networkText }}</p>
          <div class="sync-meter"><span :style="{ width: offlineSyncPercent + '%' }"></span></div>
          <div class="action-grid">
            <button class="btn" @click="store.addOfflineRecord">新增离线记录</button>
            <button class="btn green" :disabled="store.workorderNetwork === '离线'" @click="syncOffline">联网同步</button>
            <button class="btn" @click="go('edge')">查看边缘补传</button>
          </div>
          <ul class="mini-list"><li v-for="row in store.offlineRecords" :key="row.id">{{ row.id }}｜{{ row.type }}｜{{ row.status }}</li></ul>
        </div>
        <div class="card ai compact">
          <h3>同步冲突处理</h3>
          <p>联网同步默认以现场最新数据为准，云端保留冲突双版本，支持人工比对合并。</p>
          <div v-if="!store.offlineConflicts.length" class="empty small-empty">暂无冲突，可点击“联网同步”执行云端与本地版本对比。</div>
          <article v-for="item in store.offlineConflicts" :key="item.id" class="conflict-row">
            <b>{{ item.item }}</b><span>{{ item.status }}</span>
            <button class="btn" @click="store.resolveOfflineConflict('保留现场版')">保留现场版</button>
            <button class="btn yellow" @click="store.resolveOfflineConflict('双版本留存')">双版本留存</button>
          </article>
        </div>
      </div>
    </section>

    <aside class="phone-card">
      <div class="phone-screen" :class="{ pulse: phonePulse }">
        <div class="mobile-network" :class="store.workorderNetwork === '在线' ? 'online' : 'offline'">
          {{ store.workorderNetwork }}｜缓存{{ store.offlineRecords.length }}条｜待同步{{ pendingSyncCount }}条
        </div>
        <h3>现场工单</h3>
        <div class="phone-status"><span class="pill yellow">{{ store.workorderStatus }}</span><span>{{ store.currentTask.workorderNo }}</span></div>
        <p><b>线路：</b><button class="text-link" @click="go('assets')">{{ store.currentTask.line }} {{ store.currentTask.range }}</button></p>
        <p><b>缺陷：</b><button class="text-link" @click="go('review')">绝缘子破损｜{{ store.defectLevel }}</button></p>
        <p><b>到场：</b>{{ store.onsiteGpsVerified ? 'GPS 50米范围内通过' : '待GPS校验' }}</p>
        <p><b>负责人：</b>{{ store.currentTask.workorderAssignee }}</p>
        <div class="tabs">
          <button v-for="tab in tabs" :key="tab" :class="{ active: activeTab === tab }" @click="activeTab = tab">{{ tab }}</button>
        </div>
        <div class="tab-panel">
          <template v-if="activeTab === '缺陷详情'">
            <div class="mini-photo"><span>AI标注框</span></div>
            <p>杆塔 {{ store.selectedWaypoint?.tower || '#30A' }}，证据来自 {{ store.selectedWaypoint?.id || 'WP-30A' }}，处置时限：{{ store.defectSla }}。</p>
            <div class="action-grid"><button class="btn" @click="go('review')">复核证据链</button><button class="btn" @click="go('assets')">资产档案</button></div>
          </template>
          <template v-else-if="activeTab === '处置指引'">
            <p class="small">方案来源：缺陷知识库标准处置流程。</p>
            <ol><li>核对缺陷区域和安全距离。</li><li>按知识库方案更换或复核。</li><li>上传整改前/后照片，绑定时间、位置、人员水印。</li></ol>
            <button class="btn" @click="go('knowledge')">打开知识库方案</button>
          </template>
          <template v-else-if="activeTab === '历史记录'">
            <p>该杆塔近12个月巡检3次，历史缺陷2条；最近一次为雨后绝缘子破损复核。</p>
            <button class="btn" @click="go('audit')">查看审计快照</button>
          </template>
          <template v-else>
            <label class="safety-check"><input type="checkbox" :checked="store.safetyConfirmed" @change="confirmSafety" /> 已确认作业票、安全距离、防护要求和天气条件</label>
            <p>未确认安全交底前，移动端不允许开始处理。</p>
          </template>
        </div>
      </div>
    </aside>
  </div>

  <section class="card section-gap offline-rules">
    <div class="toolbar">
      <div>
        <h3>离线补传与冲突规则</h3>
        <p class="small">与边缘节点管理同源：高危数据优先回传，现场最新数据优先，冲突双版本留存。</p>
      </div>
      <span class="pill yellow">待同步 {{ pendingSyncCount }} 条</span>
    </div>
    <div class="priority-grid">
      <article v-for="item in syncPriority" :key="item.level">
        <b>{{ item.level }}</b>
        <p>{{ item.content }}</p>
      </article>
    </div>
  </section>

  <div class="grid g2 section-gap">
    <div class="card">
      <div class="toolbar"><h3>整改证据</h3><button class="btn" @click="uploadBefore">补传整改前</button></div>
      <div v-if="!store.rectificationPhotos.length" class="empty">暂无整改照片，请先上传整改前或整改后照片。</div>
      <div v-else class="photo-list">
        <article v-for="photo in store.rectificationPhotos" :key="photo.id" class="photo-row">
          <b>{{ photo.stage }}</b><span>{{ photo.name }}</span><small>{{ photo.gps }}｜{{ photo.status }}</small><em>{{ photo.watermark }}</em>
        </article>
      </div>
    </div>
    <div class="card">
      <div class="toolbar"><h3>处理日志</h3><button class="btn" @click="go('audit')">审计详情</button></div>
      <BaseTable :headers="['时间','状态','内容','角色','设备/IP','SLA影响']" :keys="['time','status','content','role','device','slaImpact']" :rows="logRows" :page-size="5" filter-key="status" />
    </div>
  </div>

  <section class="grid g3 section-gap">
    <article class="card green-card">
      <h3>智能派单建议</h3>
      <p>综合人员实时位置、技能标签、当前负载和线路距离，推荐 {{ dispatchSuggestion.name }}。</p>
      <div class="metric-row"><b>{{ dispatchSuggestion.name }}</b><span>{{ dispatchSuggestion.reason }}</span></div>
      <button class="btn green" :disabled="!managerCanOperate" @click="applySmartDispatch">应用推荐责任人</button>
    </article>
    <article class="card blue-card">
      <h3>工单绩效联动</h3>
      <p>闭环后同步运营驾驶舱与报表中心，更新班组平均闭环时长、超时率、一次验收合格率。</p>
      <button class="btn" @click="go('cockpit')">查看驾驶舱排行</button>
    </article>
    <article class="card yellow-card">
      <h3>现场知识库下沉</h3>
      <p>移动端内置处置方案、安全作业规范和典型案例，弱网时可离线查看。</p>
      <button class="btn yellow" @click="go('knowledge')">查看处置知识</button>
    </article>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import BaseTable from '../components/BaseTable.vue'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const states = ['待派单', '已派单', '已接单', '已到场', '处理中', '待验收', '已闭环', '已驳回']
const tabs = ['缺陷详情', '处置指引', '历史记录', '安全交底']
const activeTab = ref('缺陷详情')
const phonePulse = ref(false)
const rejectReason = ref('天气不满足')
const fixForm = reactive({ measure: '更换破损绝缘子片并复核绝缘距离', material: '绝缘子片×1、防松销×2', worker: '张工、李工', signature: '王主管' })
const requiredEvidence = ['整改前', '整改后']
const syncPriority = [
  { level: '第一优先级', content: '危急缺陷整改回执、严重缺陷证据与现场安全确认先回传。' },
  { level: '第二优先级', content: '普通缺陷素材、工单记录与验收意见随后同步。' },
  { level: '第三优先级', content: '常规巡检素材、设备日志和语音备注最后补传。' }
]
const dispatchSuggestion = { name: '班组A / 张工', reason: '距离 3.2km｜具备绝缘子更换资质｜当前负载 1 单' }

const pendingSyncCount = computed(() => store.offlineRecords.filter((row) => row.status === '待同步').length)
const completedSyncCount = computed(() => store.offlineRecords.filter((row) => row.status !== '待同步').length)
const offlineSyncPercent = computed(() => store.offlineRecords.length ? Math.round((completedSyncCount.value / store.offlineRecords.length) * 100) : 100)
const stateIndex = computed(() => Math.max(0, states.indexOf(store.workorderStatus)))
const lifecyclePercent = computed(() => Math.round(((stateIndex.value + 1) / states.length) * 100))
const currentStageLabel = computed(() => `${stateIndex.value + 1}/${states.length} ${stateHint(store.workorderStatus)}`)
const evidenceUploaded = computed(() => requiredEvidence.filter((stage) => store.rectificationPhotos.some((photo) => photo.stage === stage)).length)
const evidencePercent = computed(() => Math.round((evidenceUploaded.value / requiredEvidence.length) * 100))
const evidenceReady = computed(() => evidenceUploaded.value === requiredEvidence.length)
const managerCanOperate = computed(() => ['班组长', '运维主管'].includes(store.role))
const roleBoundary = computed(() => {
  const map = {
    一线巡检员: '可接单、上传证据、提交验收；不可派单/驳回/审批',
    班组长: '可派单、验收一般/严重缺陷、驳回整改',
    运维主管: '可审批延期/转派、验收危急缺陷、强制闭环',
    AI管理员: '只读工单，不可执行业务闭环',
    安全审计员: '只读审计，不可修改工单数据'
  }
  return map[store.role] || '按角色矩阵限制操作'
})
const slaTargetText = computed(() => ({ 危急: '4小时内派单', 严重: '24小时闭环', 一般: '7日内处理' }[store.defectLevel] || '24小时闭环'))
const slaStatus = computed(() => {
  if (store.workorderStatus === '已闭环') return { label: '已闭环', percent: 100, className: 'ok' }
  if (store.defectLevel === '危急') return { label: '2小时12分', percent: 55, className: 'risk' }
  if (store.defectLevel === '一般') return { label: '5天18小时', percent: 82, className: 'ok' }
  return { label: '18小时22分', percent: 76, className: 'warn' }
})
const slaNodes = computed(() => {
  const idx = stateIndex.value
  const items = [
    { name: '派单', deadline: '0-30分钟', note: '已启动SLA计时' },
    { name: '到场', deadline: '4小时内', note: store.onsiteGpsVerified ? 'GPS校验通过' : '待GPS确认' },
    { name: '整改', deadline: '20小时内', note: evidenceReady.value ? '证据完整' : '需补证据' },
    { name: '验收', deadline: '24小时闭环', note: store.workorderStatus === '待验收' ? '待主管验收' : '闭环前检查' }
  ]
  return items.map((item, i) => ({ ...item, state: i < Math.min(idx, 6) - 1 ? 'done' : i === Math.max(0, Math.min(idx - 1, 3)) ? slaStatus.value.className : 'todo' }))
})
const evidenceGate = computed(() => [
  { name: '证据数量', pass: evidenceUploaded.value === 2, desc: `需整改前/后各1份，当前${evidenceUploaded.value}/2` },
  { name: '水印完整', pass: store.rectificationPhotos.every((photo) => photo.watermark), desc: 'GPS、时间、人员、杆塔编号不可篡改' },
  { name: 'GPS偏差', pass: store.onsiteGpsVerified, desc: '需在杆塔50米范围内到场校验' }
])
const logRows = computed(() => store.workorderLogs.map((row) => ({
  ...row,
  role: store.role,
  device: store.workorderNetwork === '在线' ? '移动端 / 10.24.8.21' : '离线缓存 / 本机',
  slaImpact: ['延期申请', '转派', '已驳回', '已闭环'].includes(row.status) ? '影响SLA并进入审计' : '状态留痕'
})))
const statusActions = [
  { id: 'dispatch', label: '派发工单', state: '待派单', tone: 'red', roles: ['班组长', '运维主管'], run: () => prepareWorkorder() },
  { id: 'accept', label: '接单', state: '已派单', tone: 'green', roles: ['一线巡检员', '班组长'], run: () => acceptOrder() },
  { id: 'reject', label: '拒单', state: '已派单', tone: 'yellow', roles: ['一线巡检员', '班组长'], run: () => rejectOrder() },
  { id: 'gps', label: 'GPS到场校验', state: '已接单', tone: '', roles: ['一线巡检员', '班组长'], run: () => confirmArrive() },
  { id: 'safety', label: '安全交底确认', state: '已到场', tone: 'yellow', roles: ['一线巡检员', '班组长'], run: () => confirmSafety() },
  { id: 'start', label: '开始整改', state: '已到场', tone: 'green', roles: ['一线巡检员', '班组长'], requireSafety: true, run: () => startHandling() },
  { id: 'before', label: '上传整改前照片', state: '处理中', tone: '', roles: ['一线巡检员', '班组长'], run: () => uploadBefore() },
  { id: 'after', label: '上传整改后照片', state: '处理中', tone: '', roles: ['一线巡检员', '班组长'], run: () => uploadAfter() },
  { id: 'submit', label: '提交验收', state: '处理中', tone: 'green', roles: ['一线巡检员', '班组长'], run: () => submitFix() },
  { id: 'rejectAcceptance', label: '验收驳回', state: '待验收', tone: 'red', roles: ['班组长', '运维主管'], run: () => rejectAcceptance() },
  { id: 'close', label: '签名闭环', state: '待验收', tone: 'green', roles: ['班组长', '运维主管'], run: () => signAndClose() },
  { id: 'reopen', label: '驳回后重新整改', state: '已驳回', tone: 'yellow', roles: ['一线巡检员', '班组长'], run: () => store.reopenRejectedWorkorder() }
]
const stateClass = (state) => ({ active: state === store.workorderStatus, done: states.indexOf(state) < stateIndex.value && store.workorderStatus !== '已驳回', reject: store.workorderStatus === '已驳回' && state === '已驳回' })
const stateHint = (state) => ({ 待派单:'主管派发', 已派单:'现场接单', 已接单:'GPS校验', 已到场:'安全确认', 处理中:'整改举证', 待验收:'主管验收', 已闭环:'归档留痕', 已驳回:'退回整改' }[state])
const actionTitle = computed(() => ({ 待派单:'等待主管派发', 已派单:'移动端接单/拒单', 已接单:'到场校验', 已到场:'安全交底后开始作业', 处理中:'提交整改证据', 待验收:'主管验收', 已闭环:'工单已闭环', 已驳回:'补充整改' }[store.workorderStatus] || '工单动作'))
const actionDesc = computed(() => ({ 待派单:'确认缺陷、报告和证据后才派发工单。', 已派单:'现场人员可接单，也可带原因拒单。', 已接单:'到场前先做GPS范围校验，防止虚假闭环。', 已到场:'必须确认安全交底，才能进入现场处理。', 处理中:'上传整改前后照片，填写措施、耗材和人员。', 待验收:'班组长可驳回或电子签名闭环。', 已闭环:'工单已完成，处理日志和证据进入审计。', 已驳回:'验收退回，现场需补充整改资料后重新提交。' }[store.workorderStatus] || '按当前状态执行下一步。'))
const networkText = computed(() => store.workorderNetwork === '在线' ? '在线状态下操作实时同步；可主动切换离线模式验证山区弱网流程。' : `离线状态下操作本地保存，当前待同步${pendingSyncCount.value}条。`)
const canRunAction = (action) => {
  if (!action.roles.includes(store.role)) return { ok: false, reason: `${store.role}无权执行：${action.label}` }
  if (action.state !== store.workorderStatus) return { ok: false, reason: `当前状态为${store.workorderStatus}，仅开放对应动作` }
  if (action.requireSafety && !store.safetyConfirmed) return { ok: false, reason: '请先完成安全交底确认' }
  if (action.id === 'submit' && !evidenceReady.value) return { ok: true, reason: '提交时会自动补齐示例证据并执行门禁校验' }
  return { ok: true, reason: '可执行' }
}
const runAction = (action) => { if (!canRunAction(action).ok) return; action.run() }
const pulse = () => { phonePulse.value = true; window.setTimeout(() => { phonePulse.value = false }, 450) }
const go = (name) => router.push({ name })
const prepareWorkorder = () => { if (!store.reviewDecision.includes('确认')) { store.setDefectLevel('严重'); store.confirmDefect() } if (!store.reportFixed) store.fixReportGate(); if (!store.reportPublished) store.publishReport(); store.createWorkorder(); activeTab.value = '缺陷详情'; pulse() }
const acceptOrder = () => { store.updateWorkorder('已接单'); activeTab.value = '缺陷详情'; pulse() }
const rejectOrder = () => { store.rejectAssignedWorkorder(rejectReason.value); activeTab.value = '缺陷详情'; pulse() }
const confirmArrive = () => { store.updateWorkorder('已到场'); activeTab.value = '安全交底'; pulse() }
const confirmSafety = () => { store.confirmSafetyBrief(); activeTab.value = '安全交底'; pulse() }
const startHandling = () => { store.updateWorkorder('处理中'); activeTab.value = '处置指引'; pulse() }
const uploadBefore = () => { store.uploadRectificationPhoto('整改前'); pulse() }
const uploadAfter = () => { store.uploadRectificationPhoto('整改后'); pulse() }
const submitFix = () => {
  if (!store.rectificationPhotos.some((photo) => photo.stage === '整改前')) store.uploadRectificationPhoto('整改前')
  if (!store.rectificationPhotos.some((photo) => photo.stage === '整改后')) store.uploadRectificationPhoto('整改后')
  store.currentTask.workorderLogs.unshift({ time: new Date().toLocaleTimeString('zh-CN', { hour:'2-digit', minute:'2-digit' }), status:'整改提交', content:`措施：${fixForm.measure}；耗材：${fixForm.material}；人员：${fixForm.worker}`, operator: store.role })
  store.submitAcceptance(); activeTab.value = '缺陷详情'; pulse()
}
const rejectAcceptance = () => { store.confirmHighRisk('验收驳回', '移动工单', '待验收', '已驳回', rejectReason.value || '整改证据不完整，退回现场补充', 'rejectWorkorder'); activeTab.value = '处置指引'; pulse() }
const signAndClose = () => { store.currentTask.eSignature = fixForm.signature || store.role; store.confirmHighRisk('电子签名闭环', '移动工单', '待验收', '已闭环', `验收人：${fixForm.signature || store.role}，证据完整并同步资产台账/驾驶舱/审计`, 'closeWorkorder'); pulse() }
const addVoiceNote = () => { store.currentTask.workorderLogs.unshift({ time: new Date().toLocaleTimeString('zh-CN', { hour:'2-digit', minute:'2-digit' }), status:'语音备注', content:'现场语音已转文字：更换完成，等待验收。', operator:'移动端' }); store.auditLog('新增语音备注', '移动工单', '-', '已转文字', '方便现场单手操作'); pulse() }
const toggleNetwork = () => { store.setWorkorderNetwork(store.workorderNetwork === '在线' ? '离线' : '在线'); pulse() }
const syncOffline = () => { store.syncOfflineRecords(); if (pendingSyncCount.value === 0) store.notify('离线记录已同步，冲突保留双版本'); pulse() }
const jumpState = (state) => { if (states.indexOf(state) <= stateIndex.value) return; if (state === '已派单') prepareWorkorder() }
const transferWorkorder = () => { store.transferWorkorder(); store.notify('转派申请已提交主管审批') }
const delayWorkorder = () => { store.delayWorkorder(); store.notify('延期申请已进入主管审批，SLA变更将留痕') }
const triggerSlaAlert = () => {
  store.alerts.unshift({ id: `AL-SLA-${Date.now()}`, level: '严重', source: '移动工单', title: `${store.currentTask.id} 工单SLA临近超时`, status: '待确认', owner: store.currentTask.workorderAssignee || '班组A', response: '18h', timeout: false })
  store.auditLog('生成SLA预警', '移动工单', '正常', '严重预警', '剩余时长低于25%，同步告警中心')
  store.notify('SLA预警已同步至统一告警中心')
}
const applySmartDispatch = () => {
  const old = store.currentTask.workorderAssignee
  store.currentTask.workorderAssignee = '张工'
  store.currentTask.workorderLogs.unshift({ time: new Date().toLocaleTimeString('zh-CN', { hour:'2-digit', minute:'2-digit' }), status:'智能派单', content:`采用推荐责任人：${dispatchSuggestion.name}`, operator: store.role })
  store.auditLog('应用智能派单', '移动工单', old, '张工', dispatchSuggestion.reason)
  store.notify('已应用智能派单建议')
}
watch(() => store.workorderStatus, pulse)
</script>

<style scoped>
.section-gap { margin-top: 16px; }
.kpi-grid { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:14px; }
.ops-kpi { border-radius:20px; border:1px solid #e2e8f0; background:#fff; padding:18px; box-shadow:0 12px 30px rgba(15,23,42,.05); }
.ops-kpi strong { display:block; margin:8px 0; font-size:34px; line-height:1; color:#0f172a; }
.ops-kpi p { min-height:42px; margin:0 0 12px; color:#64748b; }
.kpi-title { color:#64748b; font-weight:900; }
.ops-kpi.warn { background:#fff7ed; border-color:#fed7aa; }
.ops-kpi.risk { background:#fef2f2; border-color:#fecaca; }
.ops-kpi.ok { background:#f0fdf4; border-color:#bbf7d0; }
.progress-track, .sync-meter { height:10px; background:#e2e8f0; border-radius:999px; overflow:hidden; }
.progress-track span, .sync-meter span { display:block; height:100%; border-radius:999px; background:#2563eb; }
.ops-kpi.warn .progress-track span { background:#f59e0b; }
.ops-kpi.risk .progress-track span { background:#ef4444; }
.ops-kpi.ok .progress-track span { background:#10b981; }
.progress-track.reverse span { background:linear-gradient(90deg,#10b981,#f59e0b); }
.progress-track.segmented span { background:linear-gradient(90deg,#ef4444 0 35%,#f59e0b 35% 65%,#2563eb 65%); }
.link-btn, .text-link { border:0; background:transparent; color:#2563eb; font-weight:900; cursor:pointer; padding:0; }
.sla-card { background:linear-gradient(135deg,#fff,#f8fbff); }
.sla-flow { display:grid; grid-template-columns:repeat(4, 1fr); gap:12px; }
.sla-node { border:1px solid #e2e8f0; border-radius:16px; padding:14px; background:#f8fafc; display:grid; gap:6px; }
.sla-node.done { background:#dcfce7; border-color:#86efac; }
.sla-node.warn { background:#fff7ed; border-color:#fdba74; }
.sla-node.risk { background:#fee2e2; border-color:#fca5a5; }
.sla-node.ok { background:#ecfdf5; border-color:#86efac; }
.sla-node.todo { opacity:.72; }
.workorder-shell { display:grid; grid-template-columns:minmax(0, 1fr) 360px; gap:18px; align-items:start; }
.action-board { min-height: 620px; }
.stage-line { display:grid; grid-template-columns:repeat(8, minmax(86px, 1fr)); gap:8px; margin:14px 0; }
.stage-node { border:1px solid #e2e8f0; border-radius:16px; padding:10px; background:#f8fafc; color:#64748b; text-align:left; cursor:pointer; }
.stage-node span { display:block; font-weight:900; color:#0f172a; }
.stage-node small { color:#64748b; }
.stage-node.done { background:#dcfce7; border-color:#86efac; }
.stage-node.active { background:#eaf2ff; border-color:#93c5fd; box-shadow: inset 0 0 0 2px rgba(37,99,235,.18); }
.stage-node.reject { background:#fee2e2; border-color:#fecaca; }
.current-action { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:14px; border-radius:18px; background:linear-gradient(135deg,#f8fafc,#eef6ff); border:1px solid #dbeafe; }
.current-action h4 { margin:0 0 6px; }
.current-action p { margin:0; color:#64748b; }
.action-grid { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.action-zone { margin-top:14px; padding:14px; border:1px solid #e2e8f0; border-radius:18px; background:#fff; }
.zone-head { display:flex; justify-content:space-between; gap:12px; align-items:flex-start; margin-bottom:10px; }
.zone-head h4 { margin:0; }
.strong-actions .btn:disabled { opacity:.38; cursor:not-allowed; filter:grayscale(.15); }
.operator-grid { display:grid; grid-template-columns:1fr 1.1fr 1.2fr; gap:12px; }
.op-card { display:grid; gap:8px; padding:14px; border:1px solid #e2e8f0; border-radius:16px; background:#f8fafc; }
.op-card input { border:1px solid #e2e8f0; border-radius:12px; padding:10px; }
.evidence-gate { padding:14px; border-radius:18px; border:1px solid #dbeafe; background:#f8fbff; }
.gate-grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:10px; }
.gate-item { border-radius:14px; padding:12px; display:grid; gap:6px; border:1px solid #e2e8f0; background:#fff; }
.gate-item.pass { border-color:#86efac; background:#f0fdf4; }
.gate-item.fail { border-color:#fed7aa; background:#fff7ed; }
.phone-card { border: 12px solid #0f172a; border-radius: 38px; background:#fff; padding:16px; box-shadow:0 16px 38px rgba(15,23,42,.16); position:sticky; top:16px; }
.phone-screen { min-height: 620px; padding:18px; transition: transform .25s, box-shadow .25s; }
.phone-screen.pulse { transform:scale(1.015); box-shadow: inset 0 0 0 3px rgba(37,99,235,.16); }
.mobile-network { border-radius:999px; padding:7px 10px; margin-bottom:12px; font-size:12px; font-weight:900; }
.mobile-network.online { background:#dcfce7; color:#047857; }
.mobile-network.offline { background:#fff7ed; color:#c2410c; }
.phone-status { display:flex; align-items:center; justify-content:space-between; gap:8px; margin:8px 0 12px; }
.tabs { display:flex; flex-wrap:wrap; gap:6px; margin:14px 0; }
.tabs button { border:0; border-radius:999px; padding:8px 10px; background:#f1f5f9; color:#64748b; font-weight:800; cursor:pointer; }
.tabs button.active { background:#eaf2ff; color:#2563eb; }
.tab-panel { border:1px solid #e2e8f0; border-radius:16px; padding:12px; background:#f8fafc; min-height:220px; }
.tab-panel ol { margin:8px 0; padding-left:20px; color:#475569; line-height:1.8; }
.mini-photo { height:86px; border-radius:14px; background:linear-gradient(#bfdbfe 0 45%, #86a873 45%); position:relative; overflow:hidden; }
.mini-photo::after { content:''; position:absolute; left:48%; top:30%; width:26%; height:24px; border:3px solid #ef4444; border-radius:8px; background:rgba(239,68,68,.16); }
.mini-photo span { position:absolute; left:50%; top:20%; background:#0f172a; color:#fff; padding:4px 8px; border-radius:999px; font-size:12px; }
.safety-check { display:flex; gap:8px; align-items:flex-start; font-weight:800; color:#0f172a; }
.compact { box-shadow:none; }
.mini-list { margin:8px 0 0; padding-left:18px; color:#64748b; line-height:1.8; }
.small-empty { min-height:80px; }
.conflict-row { display:grid; gap:8px; border:1px solid #dbeafe; border-radius:14px; padding:10px; margin-top:8px; background:#fff; }
.offline-rules { background:#fffdf2; border-left:4px solid #f59e0b; }
.priority-grid { display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; }
.priority-grid article { border:1px solid #fde68a; border-radius:16px; padding:14px; background:#fff; }
.photo-list { display:grid; gap:10px; }
.photo-row { display:grid; gap:4px; padding:12px; border:1px solid #e2e8f0; border-radius:14px; background:#f8fafc; }
.photo-row small { color:#64748b; }
.photo-row em { color:#2563eb; font-style:normal; font-size:12px; }
.search.full { width: 100%; }
.metric-row { display:flex; justify-content:space-between; gap:10px; padding:12px; border-radius:14px; background:#f8fafc; margin:12px 0; }
.green-card { background:#f0fdf4; border-color:#bbf7d0; }
.blue-card { background:#eff6ff; border-color:#bfdbfe; }
.yellow-card { background:#fff7ed; border-color:#fed7aa; }
@media (max-width: 1200px) {
  .workorder-shell { grid-template-columns:1fr; }
  .stage-line { grid-template-columns:repeat(4, 1fr); }
  .operator-grid, .kpi-grid, .priority-grid, .gate-grid { grid-template-columns:1fr; }
  .sla-flow { grid-template-columns:1fr 1fr; }
}
</style>
