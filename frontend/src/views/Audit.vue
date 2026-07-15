<template>
  <PageHeader
    title="权限与安全审计"
    desc="角色权限、数据范围、高危操作、导出删除和不可篡改审计记录统一管控。"
  >
    <LiveStatus />
  </PageHeader>

  <div class="audit-tabs card compact">
    <button :class="['tab-btn', activeTab === 'roles' && 'active']" @click="activeTab = 'roles'">角色权限矩阵</button>
    <button :class="['tab-btn', activeTab === 'security' && 'active']" @click="activeTab = 'security'">安全合规</button>
    <button :class="['tab-btn', activeTab === 'logs' && 'active']" @click="activeTab = 'logs'">审计日志</button>
  </div>

  <section v-if="activeTab === 'roles'" class="audit-section">
    <div class="principle-bar">
      <b>权责分离核心原则</b>
      <span>业务与 AI 分离：AI 管理员不可干预业务闭环，业务人员不可发布模型。</span>
      <span>操作与审计分离：安全审计员只读审计，不修改业务数据。</span>
      <span>高危必二次确认：影响正式结果的动作必须填写原因并留痕。</span>
    </div>

    <div class="grid g2 role-layout">
      <div class="card matrix-card">
        <div class="section-title">
          <div>
            <h3>五级角色权限矩阵</h3>
            <p class="small">按菜单、按钮、数据、字段和高危权限拆分，覆盖安全审计员角色。</p>
          </div>
          <span class="pill blue">三权分立</span>
        </div>
        <div class="table-wrap">
          <table class="table permission-table">
            <thead>
              <tr>
                <th>角色</th>
                <th>菜单权限</th>
                <th>按钮权限</th>
                <th>数据权限</th>
                <th>字段权限</th>
                <th>高危权限</th>
                <th>核心红线</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in permissionRows"
                :key="row.role"
                :class="{ current: row.role === store.role }"
                @click="store.role = row.role"
              >
                <td><b>{{ row.role }}</b><span v-if="row.role === store.role" class="pill blue tiny">当前</span></td>
                <td>{{ row.menu }}</td>
                <td>{{ row.buttons }}</td>
                <td>{{ row.data }}</td>
                <td>{{ row.fields }}</td>
                <td><span :class="['pill', row.dangerClass]">{{ row.danger }}</span></td>
                <td><span class="redline">{{ row.redline }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card role-panel">
        <div class="section-title">
          <div>
            <h3>实时权限面板</h3>
            <p class="small">与左侧角色切换实时联动，可直接验证当前角色的可见范围与禁止项。</p>
          </div>
          <span class="pill green">实时校验</span>
        </div>
        <div class="role-current">
          <b>{{ currentPermission.role }}</b>
          <span>{{ currentPermission.data }}</span>
        </div>
        <div class="permission-metrics">
          <div><b>{{ currentPermission.pageCount }}</b><span>可用页面</span></div>
          <div><b>{{ currentPermission.actionCount }}</b><span>可执行操作</span></div>
          <div><b>{{ currentPermission.highRiskCount }}</b><span>高危权限</span></div>
        </div>
        <div class="constraint-box">
          <b>核心约束</b>
          <p>{{ currentPermission.redline }}</p>
        </div>
        <div class="inline-actions">
          <button class="btn" @click="router.push('/tasks')">回任务页验证按钮权限</button>
          <button class="btn green" @click="requestPermission">申请临时权限</button>
          <button class="btn" @click="store.exportData('权限矩阵快照')">导出权限矩阵</button>
        </div>
        <div class="permission-requests">
          <div class="section-title thin">
            <h4>临时权限申请与审批</h4>
            <span class="small">到期自动回收，审批动作进入审计日志。</span>
          </div>
          <div class="request-form">
            <select v-model="permissionForm.target">
              <option>报告发布权限</option>
              <option>危急缺陷关闭权限</option>
              <option>模型回滚查看权限</option>
              <option>审计日志导出权限</option>
            </select>
            <select v-model="permissionForm.duration">
              <option>2小时</option>
              <option>1天</option>
              <option>7天</option>
            </select>
            <input v-model="permissionForm.reason" placeholder="申请原因，例：紧急抢修复核" />
          </div>
          <div v-for="item in permissionRequests" :key="item.id" class="request-row">
            <span><b>{{ item.target }}</b>｜{{ item.applicant }}｜{{ item.duration }}</span>
            <span :class="['pill', item.status === '已审批' ? 'green' : 'yellow']">{{ item.status }}</span>
            <button class="btn" :disabled="item.status === '已审批'" @click="approvePermission(item)">审批通过</button>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section v-if="activeTab === 'security'" class="audit-section">
    <div class="grid g4 security-cards">
      <div v-for="item in securityRules" :key="item.domain" class="security-card">
        <span class="pill yellow">{{ item.badge }}</span>
        <h3>{{ item.domain }}</h3>
        <p>{{ item.control }}</p>
        <ul>
          <li v-for="rule in item.rules" :key="rule">{{ rule }}</li>
        </ul>
      </div>
    </div>

    <div class="grid g2 section-gap">
      <div class="card">
        <div class="section-title">
          <div>
            <h3>异常操作自动告警规则</h3>
            <p class="small">从事后追溯升级为事中预警，命中后同步统一告警中心。</p>
          </div>
          <span class="pill red">安全告警</span>
        </div>
        <div v-for="rule in abnormalRules" :key="rule.name" class="rule-row">
          <div>
            <b>{{ rule.name }}</b>
            <p>{{ rule.desc }}</p>
          </div>
          <button class="btn yellow" @click="simulateAbnormal(rule)">触发测试</button>
        </div>
      </div>

      <div class="card">
        <div class="section-title">
          <div>
            <h3>定期审计报告</h3>
            <p class="small">按周/月生成审计报告，推送安全审计员与运维主管。</p>
          </div>
          <span class="pill blue">自动推送</span>
        </div>
        <div class="audit-report-tools">
          <select v-model="reportForm.period">
            <option>周报</option>
            <option>月报</option>
          </select>
          <select v-model="reportForm.receiver">
            <option>安全审计员</option>
            <option>运维主管</option>
            <option>安全审计员 + 运维主管</option>
          </select>
          <button class="btn green" @click="generateAuditReport">生成审计报告</button>
        </div>
        <div v-for="report in auditReports" :key="report.id" class="report-row">
          <b>{{ report.name }}</b>
          <span>{{ report.range }}</span>
          <span>{{ report.summary }}</span>
          <button class="btn" @click="store.exportData(report.name)">导出</button>
        </div>
      </div>
    </div>
  </section>

  <section v-if="activeTab === 'logs'" class="audit-section">
    <div class="grid g4 risk-stats">
      <div class="card stat-card danger-soft"><span>本月高危操作总数</span><b>{{ highRiskLogs.length }}</b><p>缺陷定级、报告发布、模型回滚、规则修改等</p></div>
      <div class="card stat-card"><span>缺陷定级操作</span><b>{{ highRiskStats.grade }}</b><p>人工正式定级必须留痕</p></div>
      <div class="card stat-card"><span>报告 / 工单发布</span><b>{{ highRiskStats.release }}</b><p>发布与派单均需二次确认</p></div>
      <div class="card stat-card"><span>模型 / 规则变更</span><b>{{ highRiskStats.model }}</b><p>AI变更只允许AI管理员操作</p></div>
    </div>

    <div class="grid g2 section-gap">
      <div class="card review-card">
        <div class="section-title">
          <div>
            <h3>高危操作待复核</h3>
            <p class="small">安全审计员重点关注高危动作，复核结果同步审计日志。</p>
          </div>
          <span class="pill red">{{ pendingReviewLogs.length }} 条待复核</span>
        </div>
        <div v-for="row in pendingReviewLogs.slice(0, 5)" :key="row.id" class="review-row" @click="openLog(row)">
          <div>
            <b>{{ row.action }}</b>
            <p>{{ row.module }}｜{{ row.reason }}</p>
          </div>
          <button class="btn green" @click.stop="markReviewed(row)">标记已复核</button>
        </div>
      </div>

      <div class="card immutability-card">
        <h3>不可篡改审计链</h3>
        <p>所有审计日志采用追加写机制，仅新增、不修改、不删除；关键记录同步生成哈希校验。留存周期按数据级别与处理活动分层配置，而非所有日志统一三年。</p>
        <div class="chain-grid">
          <div><b>{{ auditRows.length }}</b><span>累计日志</span></div>
          <div><b>{{ lockedCount }}</b><span>已锁定</span></div>
          <div><b>{{ hashCoverage }}%</b><span>哈希覆盖</span></div>
        </div>
      </div>
    </div>

    <div class="card section-gap">
      <div class="section-title">
        <div>
          <h3>审计日志</h3>
          <p class="small">支持时间、角色、操作等级、锁定状态筛选；点击日志可查看完整证据链。</p>
        </div>
        <div class="inline-actions">
          <button class="btn" @click="selectAllVisible">选择本页</button>
          <button class="btn green" @click="store.exportData('审计日志加密包')">导出审计日志</button>
        </div>
      </div>

      <div class="audit-filters">
        <input v-model="filters.keyword" placeholder="搜索关键字 / 任务 / 原因" />
        <select v-model="filters.module"><option value="">全部模块</option><option v-for="item in moduleOptions" :key="item">{{ item }}</option></select>
        <select v-model="filters.time"><option>今日</option><option>近7天</option><option>近30天</option><option>自定义</option></select>
        <select v-model="filters.role"><option value="">全部角色</option><option v-for="item in roleOptions" :key="item">{{ item }}</option></select>
        <select v-model="filters.risk"><option value="">全部等级</option><option>高危操作</option><option>普通操作</option></select>
        <select v-model="filters.status"><option value="">全部状态</option><option>已锁定</option><option>普通</option></select>
      </div>

      <div class="table-wrap audit-table-wrap">
        <table class="table audit-table">
          <thead>
            <tr>
              <th><input type="checkbox" :checked="allVisibleSelected" @change="selectAllVisible" /></th>
              <th>时间</th>
              <th>操作人</th>
              <th>角色</th>
              <th>模块</th>
              <th>动作</th>
              <th>修改前</th>
              <th>修改后</th>
              <th>原因</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in pagedLogs" :key="row.id" :class="{ 'high-risk-row': row.risk === '高危操作', selected: selectedIds.includes(row.id) }" @click="openLog(row)">
              <td><input type="checkbox" :checked="selectedIds.includes(row.id)" @click.stop @change="toggleSelected(row.id)" /></td>
              <td>{{ row.time }}</td>
              <td>{{ row.operator }}</td>
              <td>{{ row.role }}</td>
              <td>{{ row.module }}</td>
              <td><b>{{ row.action }}</b><span v-if="row.risk === '高危操作'" class="pill red tiny">高危</span></td>
              <td>{{ row.before }}</td>
              <td>{{ row.after }}</td>
              <td class="reason-cell">{{ row.reason }}</td>
              <td><span :class="['pill', row.locked ? 'red' : 'gray']">{{ row.locked ? '已锁定 / 永久不可删' : '普通' }}</span></td>
              <td><button class="btn" @click.stop="openLog(row)">详情</button></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="pager">
        <button class="btn" :disabled="page === 1" @click="page -= 1">上一页</button>
        <span class="small">第 {{ page }} / {{ totalPage }} 页，共 {{ filteredLogs.length }} 条</span>
        <button class="btn" :disabled="page === totalPage" @click="page += 1">下一页</button>
      </div>
    </div>

    <aside v-if="selectedLog" class="drawer">
      <div class="drawer-head">
        <div>
          <h3>审计详情</h3>
          <p class="small">完整证据链与业务溯源</p>
        </div>
        <button class="btn" @click="selectedLog = null">关闭</button>
      </div>
      <div class="detail-block">
        <b>基础信息</b>
        <p>时间：{{ selectedLog.time }}</p>
        <p>操作人：{{ selectedLog.operator }}｜{{ selectedLog.role }}</p>
        <p>IP 地址：{{ selectedLog.ip }}｜客户端：Web 控制台 / Chrome</p>
      </div>
      <div class="detail-block">
        <b>操作快照</b>
        <p>修改前：{{ selectedLog.before }}</p>
        <p>修改后：{{ selectedLog.after }}</p>
        <p>操作原因：{{ selectedLog.reason }}</p>
      </div>
      <div class="detail-block">
        <b>关联业务</b>
        <p>关联任务：{{ selectedLog.taskId }}｜关联缺陷：绝缘子破损｜关联工单：WO-PI-001</p>
        <div class="inline-actions">
          <button class="btn" @click="router.push('/tasks')">跳转任务</button>
          <button class="btn" @click="router.push('/review')">跳转复核</button>
          <button class="btn" @click="router.push('/mobile')">跳转工单</button>
        </div>
      </div>
      <div class="detail-block hash-block">
        <b>存证信息</b>
        <p>日志哈希：{{ selectedLog.hash }}</p>
        <p>锁定状态：{{ selectedLog.locked ? '已锁定，仅追加不可删除' : '普通记录' }}</p>
        <p>留存策略：安全事件处置/溯源日志不少于1年；重要数据对外提供、委托或共同处理日志不少于3年；其他记录按企业制度配置。</p>
      </div>
    </aside>
  </section>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { useTaskStore } from '../stores/taskStore.js'
import { nowText } from '../utils/format.js'

const store = useTaskStore()
const router = useRouter()
const activeTab = ref('roles')
const page = ref(1)
const pageSize = 8
const selectedIds = ref([])
const selectedLog = ref(null)
const reviewedMap = reactive({})
const permissionForm = reactive({ target: '报告发布权限', duration: '2小时', reason: '' })
const permissionRequests = ref([
  { id: 'PR-001', applicant: '班组长', target: '危急缺陷关闭权限', duration: '2小时', status: '待审批' }
])
const reportForm = reactive({ period: '周报', receiver: '安全审计员 + 运维主管' })
const auditReports = ref([
  { id: 'AR-001', name: '第26周安全审计报告', range: '2026年第26周', summary: '高危操作 12 次，异常导出 1 次，均已复核' }
])
const filters = reactive({ keyword: '', module: '', time: '今日', role: '', risk: '', status: '' })

const permissionRows = [
  { role: '一线巡检员', menu: '任务、航线、素材、移动工单', buttons: '上传素材、提交整改、查看本人任务', data: '仅本人任务', fields: 'GPS杆塔级精度，IP与账号脱敏', danger: '无高危权限', dangerClass: 'gray', highRiskCount: 0, pageCount: 6, actionCount: 12, redline: '不可发布报告、不可修改模型规则' },
  { role: '班组长', menu: '任务、复核、报告、普通工单、知识库', buttons: '复核AI结果、确认缺陷、派发普通工单', data: '本班组任务', fields: '可见完整杆塔位置，人员账号部分脱敏', danger: '有限高危权限', dangerClass: 'yellow', highRiskCount: 2, pageCount: 10, actionCount: 26, redline: '严重/危急缺陷需主管确认' },
  { role: '运维主管', menu: '全部业务运营、告警、资产、报表', buttons: '审批严重缺陷、紧急工单、规则启停、验收驳回', data: '区域任务', fields: '可见完整坐标、设备和人员信息', danger: '业务高危权限', dangerClass: 'red', highRiskCount: 6, pageCount: 17, actionCount: 48, redline: '模型发布仅可查看，不能越权发布模型' },
  { role: 'AI管理员', menu: 'AI规则、模型治理、边缘节点、样本库', buttons: '模型灰度、回滚、样本入库、规则版本', data: '全量AI资产', fields: '业务敏感字段按需脱敏', danger: 'AI高危权限', dangerClass: 'red', highRiskCount: 5, pageCount: 8, actionCount: 38, redline: '不可替代人工执行业务闭环' },
  { role: '安全审计员', menu: '审计与权限全量视图、操作日志', buttons: '查看日志、导出审计、追踪高危操作、标记复核', data: '全量审计数据，只读', fields: '可见审计证据链，外发默认脱敏', danger: '只读高危审计', dangerClass: 'blue', highRiskCount: 1, pageCount: 5, actionCount: 16, redline: '仅查看、不可修改任何业务数据' }
]

const currentPermission = computed(() => permissionRows.find((row) => row.role === store.role) || permissionRows[0])

const securityRules = [
  { domain: '等保控制方向（未测评）', badge: '设计映射', control: '展示身份鉴别、访问控制、安全审计、通信保密、数据恢复控制点，不代表通过测评。', rules: ['关键业务操作二次确认', '权限变更与模型回滚进入审计', '生产数据按角色分级授权'] },
  { domain: '传输与存储', badge: '加密水印', control: '素材、报告、工单、日志全程加密传输与存储，导出文件自动叠加水印。', rules: ['导出文件记录操作人、时间、筛选范围', '素材与审计日志加密保存', '外发文件可追溯泄露源头'] },
  { domain: '敏感信息脱敏', badge: '分级展示', control: '地理坐标、设备铭牌、人员账号、IP地址按角色展示不同精度。', rules: ['巡检员仅看杆塔级GPS', '运维主管可看完整设备信息', '外发报表默认脱敏敏感字段'] },
  { domain: '导出与删除审计', badge: '主动告警', control: '所有导出、删除、查询高危日志动作自动进入安全审计员待办。', rules: ['日志不可删除，仅可追加状态', '批量导出自动生成安全告警', '样本删除必须填写原因'] }
]

const abnormalRules = [
  { name: '非工作时间高危操作', desc: '22:00-06:00 执行缺陷定级、报告发布、模型回滚自动告警', module: '权限与安全审计' },
  { name: '越权尝试', desc: '当前角色点击无权限按钮或修改越权字段时自动告警', module: '权限与安全审计' },
  { name: '批量导出数据', desc: '超过 1000 条数据导出或包含敏感字段时生成安全告警', module: '报表与导出' }
]

const highRiskActions = ['缺陷正式定级', '发布报告', '派发工单', '模型回滚', '规则修改', '导出数据', '关闭/标记告警', '验收驳回', '版本回滚']
const isHighRisk = (row) => highRiskActions.some((key) => String(row.action).includes(key)) || /危急|严重|回滚|导出|删除|关闭|定级|发布|派发/.test(`${row.action}${row.reason}`)
const hashOf = (row, index) => `HASH-${String(Math.abs(JSON.stringify(row).split('').reduce((acc, ch) => acc + ch.charCodeAt(0), index))).padStart(8, '0')}`

const auditRows = computed(() => store.audit.map((row, index) => {
  const risk = isHighRisk(row) ? '高危操作' : '普通操作'
  return {
    ...row,
    id: `${row.time}-${index}`,
    risk,
    hash: hashOf(row, index),
    taskId: String(row.reason || '').match(/PI-\d{8}-\d{3}/)?.[0] || store.selectedTask,
    reviewed: Boolean(reviewedMap[`${row.time}-${index}`]),
    locked: row.locked !== false
  }
}))
const highRiskLogs = computed(() => auditRows.value.filter((row) => row.risk === '高危操作'))
const pendingReviewLogs = computed(() => highRiskLogs.value.filter((row) => !row.reviewed))
const highRiskStats = computed(() => ({
  grade: highRiskLogs.value.filter((row) => /定级|缺陷/.test(row.action)).length,
  release: highRiskLogs.value.filter((row) => /报告|工单|派发|发布/.test(row.action)).length,
  model: highRiskLogs.value.filter((row) => /模型|规则|回滚/.test(row.action)).length
}))
const lockedCount = computed(() => auditRows.value.filter((row) => row.locked).length)
const hashCoverage = computed(() => auditRows.value.length ? Math.round(lockedCount.value / auditRows.value.length * 100) : 0)
const moduleOptions = computed(() => [...new Set(auditRows.value.map((row) => row.module).filter(Boolean))])
const roleOptions = computed(() => [...new Set([...permissionRows.map((row) => row.role), ...auditRows.value.map((row) => row.role).filter(Boolean)])])
const filteredLogs = computed(() => {
  const kw = filters.keyword.trim().toLowerCase()
  return auditRows.value.filter((row) => {
    const keywordOk = !kw || Object.values(row).some((value) => String(value).toLowerCase().includes(kw))
    const moduleOk = !filters.module || row.module === filters.module
    const roleOk = !filters.role || row.role === filters.role
    const riskOk = !filters.risk || row.risk === filters.risk
    const statusOk = !filters.status || (filters.status === '已锁定' ? row.locked : !row.locked)
    return keywordOk && moduleOk && roleOk && riskOk && statusOk
  })
})
const totalPage = computed(() => Math.max(1, Math.ceil(filteredLogs.value.length / pageSize)))
const pagedLogs = computed(() => filteredLogs.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const allVisibleSelected = computed(() => pagedLogs.value.length > 0 && pagedLogs.value.every((row) => selectedIds.value.includes(row.id)))

watch(filters, () => { page.value = 1; selectedIds.value = [] })
watch(() => store.role, () => { if (!permissionRows.some((row) => row.role === store.role)) store.role = '班组长' })

const toggleSelected = (id) => {
  selectedIds.value = selectedIds.value.includes(id) ? selectedIds.value.filter((item) => item !== id) : [...selectedIds.value, id]
}
const selectAllVisible = () => {
  const ids = pagedLogs.value.map((row) => row.id)
  selectedIds.value = allVisibleSelected.value ? selectedIds.value.filter((id) => !ids.includes(id)) : [...new Set([...selectedIds.value, ...ids])]
}
const openLog = (row) => { selectedLog.value = row }
const markReviewed = (row) => {
  reviewedMap[row.id] = true
  store.auditLog('复核高危审计记录', '权限与安全审计', '待复核', '已复核', `${row.action}｜${row.reason}`)
  store.notify('高危操作已标记复核')
}
const requestPermission = () => {
  if (!permissionForm.reason.trim()) { store.notify('请填写临时权限申请原因', 'warn'); return }
  const item = { id: `PR-${Date.now()}`, applicant: store.role, target: permissionForm.target, duration: permissionForm.duration, status: '待审批' }
  permissionRequests.value.unshift(item)
  store.auditLog('申请临时权限', '权限与安全审计', '-', item.target, permissionForm.reason)
  store.notify('临时权限申请已提交')
}
const approvePermission = (item) => {
  item.status = '已审批'
  store.auditLog('审批临时权限', '权限与安全审计', '待审批', '已审批', `${item.applicant}｜${item.target}｜${item.duration}`)
  store.notify('临时权限已审批，系统将到期自动回收')
}
const simulateAbnormal = (rule) => {
  const alert = { id: `SEC-${Date.now()}`, level: '严重', source: '权限审计', title: rule.name, status: '待确认', owner: '安全审计员', response: '0m', timeout: false }
  store.alerts.unshift(alert)
  store.auditLog('触发安全告警', rule.module, '-', rule.name, rule.desc)
  store.notify(`${rule.name} 已同步统一告警中心`, 'warn')
}
const generateAuditReport = () => {
  const report = { id: `AR-${Date.now()}`, name: `${reportForm.period}安全审计报告`, range: nowText(), summary: `高危操作 ${highRiskLogs.value.length} 次，待复核 ${pendingReviewLogs.value.length} 次，接收人：${reportForm.receiver}` }
  auditReports.value.unshift(report)
  store.auditLog('生成审计报告', '权限与安全审计', '-', report.name, report.summary)
  store.notify('审计报告已生成并加入推送队列')
}
</script>

<style scoped>
.audit-tabs { display: flex; gap: 10px; margin-bottom: 16px; position: sticky; top: 0; z-index: 6; }
.tab-btn { border: 0; border-radius: 999px; padding: 11px 18px; font-weight: 900; color: #175cd3; background: #eef4ff; cursor: pointer; }
.tab-btn.active { color: #fff; background: #2563eb; box-shadow: 0 8px 20px rgba(37,99,235,.25); }
.audit-section { display: grid; gap: 16px; }
.principle-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; padding: 14px 16px; border-radius: 18px; border: 1px solid #bfdbfe; background: #eff6ff; color: #1e3a8a; }
.principle-bar b { color: #0f172a; margin-right: 6px; }
.principle-bar span { padding: 6px 10px; border-radius: 999px; background: #fff; font-size: 12px; font-weight: 800; }
.section-title { display: flex; justify-content: space-between; gap: 14px; align-items: flex-start; margin-bottom: 12px; }
.section-title h3, .section-title h4 { margin: 0; }
.section-title.thin { margin-top: 16px; align-items: center; }
.table-wrap { width: 100%; overflow: auto; }
.permission-table { min-width: 1040px; }
.permission-table tr { cursor: pointer; }
.permission-table tr.current { background: #eff6ff; }
.permission-table td:first-child { font-weight: 800; }
.tiny { margin-left: 6px; font-size: 11px; }
.redline { color: #b42318; font-weight: 900; }
.role-panel { display: grid; align-content: start; }
.role-current { padding: 16px; border-radius: 18px; background: linear-gradient(135deg, #eff6ff, #ecfdf3); border: 1px solid #bfdbfe; display: grid; gap: 4px; }
.role-current b { font-size: 28px; }
.role-current span { color: #475467; }
.permission-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 12px 0; }
.permission-metrics div, .chain-grid div { border: 1px solid var(--line); background: #f9fafb; border-radius: 16px; padding: 14px; }
.permission-metrics b, .chain-grid b { display: block; font-size: 26px; }
.permission-metrics span, .chain-grid span { color: #64748b; font-size: 12px; }
.constraint-box { border: 1px solid #fecaca; background: #fff1f0; border-radius: 18px; padding: 14px; }
.constraint-box p { margin-bottom: 0; color: #b42318; font-weight: 800; }
.request-form, .audit-report-tools, .audit-filters { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.request-form input, .request-form select, .audit-report-tools select, .audit-filters input, .audit-filters select { min-width: 180px; }
.request-row, .report-row, .rule-row, .review-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-top: 1px solid var(--line); }
.rule-row p, .review-row p { margin: 4px 0 0; color: #64748b; }
.security-cards { align-items: stretch; }
.security-card { border: 1px solid #fed7aa; background: #fff7ed; border-radius: 22px; padding: 18px; box-shadow: var(--shadow); }
.security-card h3 { margin: 12px 0 8px; }
.security-card p, .security-card li { color: #64748b; line-height: 1.7; }
.security-card ul { padding-left: 18px; margin: 10px 0 0; }
.risk-stats .stat-card { min-height: 150px; }
.stat-card span { color: #64748b; font-size: 13px; font-weight: 800; }
.stat-card b { display: block; margin-top: 10px; font-size: 34px; }
.stat-card p { margin: 8px 0 0; }
.danger-soft { border-color: #fecaca; background: #fff1f0; }
.review-card { min-height: 320px; }
.immutability-card { border-left: 4px solid #2563eb; background: #eff6ff; }
.chain-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 16px; }
.audit-table-wrap { max-height: 620px; }
.audit-table { min-width: 1260px; }
.audit-table tbody tr { cursor: pointer; }
.audit-table tbody tr:hover { background: #f8fafc; }
.audit-table tr.high-risk-row { background: #fff1f0; }
.audit-table tr.selected { outline: 2px solid #bfdbfe; }
.reason-cell { max-width: 330px; }
.pager { display: flex; justify-content: flex-end; align-items: center; gap: 8px; margin-top: 12px; }
.drawer { position: fixed; right: 26px; top: 88px; bottom: 88px; width: min(460px, calc(100vw - 48px)); z-index: 20; overflow: auto; padding: 18px; background: #fff; border: 1px solid var(--line); border-radius: 24px; box-shadow: 0 24px 70px rgba(15,23,42,.22); }
.drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.drawer h3 { margin: 0; }
.detail-block { border: 1px solid var(--line); border-radius: 18px; padding: 14px; margin-top: 12px; }
.detail-block p { margin: 6px 0; color: #475467; }
.hash-block { background: #f8fafc; }
@media (max-width: 1200px) { .role-layout, .g2, .g4 { grid-template-columns: 1fr; } .drawer { left: 20px; right: 20px; width: auto; } }
</style>
