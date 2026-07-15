<template>
  <PageHeader
    title="巡检任务工作台"
    desc="任务可创建、可选择、可删除草稿，并作为航线、素材、复核、工单、模型、资产、规则、告警的全链路总控入口。"
  >
    <LiveStatus />
  </PageHeader>

  <div class="split task-hero">
    <section class="card ok current-task-card">
      <div class="card-head">
        <div>
          <span class="eyebrow">当前任务 · 全链路总控入口</span>
          <h3>{{ store.currentTask.id }}</h3>
        </div>
        <div class="status-cluster">
          <span class="pill blue">{{ statusForTask(store.currentTask) }}</span>
          <button class="pill red link-pill" @click="jumpToModule('alerts', '风险与SLA告警')">
            {{ store.currentTask.risk }}
          </button>
          <button class="pill yellow link-pill" @click="jumpToModule('alerts', 'SLA倒计时')">
            {{ slaCountdown }}
          </button>
        </div>
      </div>

      <div class="task-progress">
        <button
          v-for="(step, index) in store.workflow"
          :key="step.name"
          class="progress-node"
          :class="{
            done: index < store.workflowStep,
            current: index === store.workflowStep,
            locked: index > store.workflowStep
          }"
          :disabled="index > store.workflowStep"
          @click="openWorkflowNode(step.page, index)"
        >
          <i>{{ index + 1 }}</i>
          <b>{{ step.name }}</b>
          <span>{{ index > store.workflowStep ? '等待解锁' : step.status }}</span>
        </button>
      </div>

      <div class="core-grid">
        <button class="info-tile" @click="openDetail(store.currentTask.id)">
          <span>任务编号</span>
          <b>{{ store.currentTask.id }}</b>
        </button>
        <button class="info-tile" @click="jumpToModule('assets', '线路资产台账')">
          <span>线路 / 杆塔</span>
          <b>{{ store.currentTask.line }} {{ store.currentTask.range }}</b>
        </button>
        <div class="info-tile readonly">
          <span>机型 / 班组</span>
          <b>{{ store.currentTask.drone }}｜{{ store.currentTask.team }}</b>
        </div>
        <button class="info-tile rule" @click="jumpToModule('rules', 'SLA规则配置')">
          <span>规则来源</span>
          <b>{{ taskRuleSource(store.currentTask) }}</b>
        </button>
      </div>

      <div class="isolation-box">
        <div class="isolation-title">
          <b>任务数据隔离</b>
          <span>主链路联动 · 数据独立</span>
        </div>
        <div class="jump-grid">
          <button v-for="item in dataJumpItems" :key="item.key" class="jump-card" @click="jumpToModule(item.page, item.label)">
            <span>{{ item.label }}</span>
            <b>{{ item.value }}</b>
            <em>{{ item.target }}</em>
          </button>
        </div>
        <p class="architecture-note">
          任务级数据隔离：每个任务拥有独立的航线包、素材队列、复核结论、工单状态、样本池，任务间数据互不干扰；删除草稿仅清除当前任务数据，不影响全局与其他任务。
        </p>
      </div>

      <div class="action-row">
        <button class="btn dark" :class="{ loading: store.loadingAction }" @click="store.handleCurrentStep">
          处理当前节点
        </button>
        <button class="btn" @click="openDetail(store.currentTask.id)">查看任务详情</button>
        <button
          class="btn yellow"
          :disabled="store.workflowStep === 0"
          @click="store.requestRollbackWorkflow(Math.max(0, store.workflowStep - 1))"
        >
          回退上游节点
        </button>
      </div>
    </section>

    <section class="card create-panel">
      <div class="card-head">
        <div>
          <span class="eyebrow">资产 + 规则 + 权限联动</span>
          <h3>创建巡检任务</h3>
        </div>
        <span class="pill gray">{{ store.role }}</span>
      </div>

      <label class="form-field wide">
        <span>任务模板</span>
        <select v-model="form.template" @change="applyTemplate(form.template)">
          <option value="">不使用模板</option>
          <option v-for="tpl in taskTemplates" :key="tpl.name" :value="tpl.name">{{ tpl.name }}</option>
        </select>
      </label>

      <div class="template-list">
        <button v-for="tpl in taskTemplates" :key="tpl.name" class="template-chip" @click="applyTemplate(tpl.name)">
          <b>{{ tpl.name }}</b>
          <span>{{ tpl.mode }}</span>
        </button>
      </div>

      <div class="form-grid compact-form">
        <label class="form-field">
          <span>线路</span>
          <select v-model="form.line">
            <option v-for="line in assetProfiles" :key="line.line" :value="line.line">{{ line.line }}</option>
          </select>
        </label>
        <label class="form-field">
          <span>起始杆塔</span>
          <input v-model="form.startTower" readonly />
        </label>
        <label class="form-field">
          <span>结束杆塔</span>
          <input v-model="form.endTower" readonly />
        </label>
        <label class="form-field">
          <span>班组</span>
          <select v-model="form.team">
            <option v-for="team in teamOptions" :key="team" :value="team" :disabled="!canUseTeam(team)">
              {{ team }}{{ canUseTeam(team) ? '' : '（无权限）' }}
            </option>
          </select>
        </label>
        <label class="form-field">
          <span>优先级 / SLA</span>
          <select v-model="form.priority">
            <option
              v-for="rule in priorityRules"
              :key="rule.priority"
              :value="rule.priority"
              :disabled="!canCreatePriority(rule.priority)"
            >
              {{ rule.priority }}｜{{ rule.sla }}{{ canCreatePriority(rule.priority) ? '' : '（无权限）' }}
            </option>
          </select>
        </label>
        <label class="form-field">
          <span>无人机</span>
          <select v-model="form.drone">
            <option v-for="drone in store.droneFleet" :key="drone.id" :value="drone.id">
              {{ drone.model }}
            </option>
          </select>
        </label>
      </div>

      <div class="asset-summary">
        <p>
          <b>资产自动带入：</b>{{ currentAssetProfile.voltage }}｜杆塔 {{ currentAssetProfile.startTower }}-{{ currentAssetProfile.endTower }}｜风险杆塔 {{ currentAssetProfile.riskTowers.join('、') || '无' }}
        </p>
        <p><b>历史高发部位：</b>{{ currentAssetProfile.history }}</p>
        <p><b>匹配规则：</b>{{ selectedPriorityRule.rule }}，{{ selectedPriorityRule.sla }}</p>
        <p class="permission-tip" :class="{ deny: !canSubmitTask }">{{ permissionHint }}</p>
      </div>

      <button class="btn green" :disabled="!canSubmitTask" @click="submitTask">生成巡检任务</button>
      <p class="small">
        生成后自动选中新任务，并回到任务创建节点；新任务会获得独立航线包、素材队列、复核结论、工单状态与样本池。
      </p>
    </section>
  </div>

  <section class="card section-gap state-machine">
    <div class="card-head">
      <div>
        <span class="eyebrow">任务全生命周期状态机</span>
        <h3>状态驱动操作，一处变更全链路同步</h3>
      </div>
      <span class="pill blue">当前：{{ statusForTask(store.currentTask) }}</span>
    </div>
    <div class="state-grid">
      <article
        v-for="item in stateOperations"
        :key="item.state"
        :class="['state-card', { active: item.active, disabled: !item.active }]"
      >
        <b>{{ item.state }}</b>
        <p>{{ item.desc }}</p>
        <button class="btn" :disabled="!item.active" @click="jumpToModule(item.page, item.action)">
          {{ item.action }}
        </button>
      </article>
    </div>
    <div class="state-note">
      <span>非当前状态操作自动置灰；复核发现素材问题可回退到素材上传节点，原因由二次确认弹窗写入审计日志。</span>
      <button class="btn yellow" :disabled="store.workflowStep <= 2" @click="store.requestRollbackWorkflow(2)">
        回退至素材上传
      </button>
    </div>
  </section>

  <section class="card section-gap queue-card">
    <div class="card-head">
      <div>
        <span class="eyebrow">任务队列治理</span>
        <h3>任务队列</h3>
      </div>
      <span class="pill gray">默认排序：风险等级降序 + 创建时间倒序</span>
    </div>

    <div class="filter-grid">
      <input v-model="filters.keyword" class="search" placeholder="搜索任务、线路、机型、班组" />
      <select v-model="filters.status" class="search slim">
        <option value="">全部状态</option>
        <option v-for="status in statusOptions" :key="status" :value="status">{{ status }}</option>
      </select>
      <select v-model="filters.risk" class="search slim">
        <option value="">全部风险</option>
        <option v-for="risk in riskOptions" :key="risk" :value="risk">{{ risk }}</option>
      </select>
      <select v-model="filters.team" class="search slim">
        <option value="">全部班组</option>
        <option v-for="team in teamOptions" :key="team" :value="team">{{ team }}</option>
      </select>
      <select v-model="filters.time" class="search slim">
        <option value="">全部时间</option>
        <option value="今日">今日</option>
        <option value="近7天">近7天</option>
        <option value="超时/临期">超时/临期</option>
      </select>
    </div>

    <div class="batch-bar">
      <span class="small">已选 {{ selectedRows.length }} 条 / 当前筛选 {{ queueRows.length }} 条</span>
      <button class="btn" :disabled="!queueRows.length" @click="toggleAllVisible">
        {{ allVisibleSelected ? '取消本页' : '选择本页' }}
      </button>
      <button class="btn" :disabled="!selectedRows.length" @click="batchExportTasks">批量导出任务清单</button>
      <select v-model="batchTeam" class="search slim" :disabled="!canBatchDispatch">
        <option value="">选择转派班组</option>
        <option v-for="team in teamOptions" :key="team" :value="team">{{ team }}</option>
      </select>
      <button class="btn yellow" :disabled="!canBatchDispatch || !batchTeam" @click="requestBatchTransfer">
        批量调整责任班组
      </button>
      <button class="btn red" :disabled="!selectedDraftRows.length" @click="requestBatchVoidDrafts">
        批量作废过期草稿
      </button>
    </div>

    <div v-if="!queueRows.length" class="empty">暂无数据，可调整筛选或新增记录</div>
    <table v-else class="table task-table">
      <thead>
        <tr>
          <th class="select-col"><input type="checkbox" :checked="allVisibleSelected" @change="toggleAllVisible" /></th>
          <th>任务</th>
          <th>线路</th>
          <th>机型</th>
          <th>状态</th>
          <th>风险</th>
          <th>SLA / 规则</th>
          <th>班组</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in queueRows" :key="row.id" :class="{ 'row-active': row.id === store.currentTask.id }">
          <td class="select-col">
            <input type="checkbox" :checked="selectedIds.includes(row.id)" @change="toggleRow(row.id)" />
          </td>
          <td><b>{{ row.id }}</b><br /><span class="small">{{ row.createdAt }}</span></td>
          <td>{{ row.line }} {{ row.range }}</td>
          <td>{{ row.drone }}</td>
          <td><span class="pill blue">{{ row.displayStatus }}</span></td>
          <td><span :class="['pill', riskClass(row.risk)]">{{ row.risk }}</span></td>
          <td>{{ row.sla }}<br /><span class="small">{{ taskRuleSource(row) }}</span></td>
          <td>{{ row.team }}</td>
          <td class="actions-cell">
            <button class="btn" @click="store.selectTask(row.id)">选中</button>
            <button class="btn" @click="openDetail(row.id)">查看详情</button>
            <button
              class="btn red"
              :disabled="row.step > 0 || row.status === '已作废'"
              @click="requestDeleteDraft(row)"
            >
              删除草稿
            </button>
            <button class="btn yellow" :disabled="row.step === 0 || row.status === '已作废'" @click="requestVoidTask(row)">
              作废留痕
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </section>

  <section class="grid g3 section-gap scheduler-grid">
    <article class="card ai">
      <span class="eyebrow">智能排程推荐</span>
      <h3>{{ scheduleAdvice.window }}</h3>
      <p>{{ scheduleAdvice.reason }}</p>
      <button class="btn" @click="applyScheduleAdvice">应用排程建议</button>
    </article>
    <article class="card warn">
      <span class="eyebrow">任务归档与合规留存</span>
      <h3>{{ archiveSummary.title }}</h3>
      <p>{{ archiveSummary.desc }}</p>
      <button class="btn yellow" :disabled="store.workflowStep < 7" @click="archiveCurrentTask">闭环归档并锁定</button>
    </article>
    <article class="card ok">
      <span class="eyebrow">任务绩效自动核算</span>
      <h3>{{ performanceSummary.closeRate }} 一次闭环率</h3>
      <p>{{ performanceSummary.desc }}</p>
      <button class="btn green" @click="syncPerformance">同步至报表中心</button>
    </article>
  </section>

  <transition name="drawer-fade">
    <div v-if="detailOpen" class="drawer-mask" @click.self="detailOpen = false">
      <aside class="detail-drawer">
        <div class="drawer-head">
          <div>
            <span class="eyebrow">任务详情抽屉</span>
            <h2>{{ detailTask?.id }}</h2>
          </div>
          <button class="btn" @click="detailOpen = false">关闭</button>
        </div>

        <section class="drawer-section">
          <h3>基础信息</h3>
          <div class="kv"><b>线路杆塔</b><span>{{ detailTask?.line }} {{ detailTask?.range }}</span></div>
          <div class="kv"><b>机型班组</b><span>{{ detailTask?.drone }}｜{{ detailTask?.team }}</span></div>
          <div class="kv"><b>优先级</b><span>{{ detailTask?.priority }} / {{ detailTask?.risk }}</span></div>
          <div class="kv"><b>SLA</b><span>{{ detailTask?.sla }}</span></div>
          <div class="kv"><b>规则来源</b><span>{{ detailTask ? taskRuleSource(detailTask) : '-' }}</span></div>
        </section>

        <section class="drawer-section">
          <h3>全链路进度</h3>
          <div class="drawer-timeline">
            <article v-for="node in lifecycleForDetail" :key="node.name" :class="['timeline-row', node.state]">
              <i></i>
              <div>
                <b>{{ node.name }}</b>
                <span>{{ node.label }}｜{{ node.time }}｜{{ node.operator }}</span>
              </div>
              <button class="btn" :disabled="node.index > (detailTask?.step || 0)" @click="openDetailNode(node)">
                快捷入口
              </button>
            </article>
          </div>
        </section>

        <section class="drawer-section">
          <h3>缺陷汇总</h3>
          <div class="defect-grid">
            <div v-for="item in defectSummary" :key="item.level" class="defect-card">
              <span>{{ item.level }}</span>
              <b>{{ item.count }}</b>
            </div>
          </div>
        </section>

        <section class="drawer-section">
          <h3>操作日志</h3>
          <div v-if="!detailLogs.length" class="empty mini">暂无当前任务日志</div>
          <article v-for="log in detailLogs" :key="`${log.time}-${log.action}-${log.after}`" class="log-row">
            <b>{{ log.action || log.status }}</b>
            <p>{{ log.time }}｜{{ log.operator }}｜{{ log.reason || log.content }}</p>
            <button class="btn" @click="jumpToModule('audit', '审计详情')">审计详情</button>
          </article>
        </section>
      </aside>
    </div>
  </transition>

  <transition name="drawer-fade">
    <div v-if="pendingOperation" class="drawer-mask confirm-mask" @click.self="cancelPendingOperation">
      <section class="operation-dialog">
        <h3>{{ pendingOperation.title }}</h3>
        <p>{{ pendingOperation.desc }}</p>
        <label>操作原因</label>
        <textarea v-model="operationReason" rows="4" placeholder="请输入作废、转派或批量操作原因，自动写入安全审计日志" />
        <div class="action-row end">
          <button class="btn" @click="cancelPendingOperation">取消</button>
          <button class="btn red" :disabled="!operationReason.trim()" @click="confirmPendingOperation">
            确认执行并留痕
          </button>
        </div>
      </section>
    </div>
  </transition>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { useTaskStore } from '../stores/taskStore.js'

const router = useRouter()
const store = useTaskStore()

const teamOptions = ['班组A', '班组B', '班组C', '抢修班组']
const statusLabels = ['待规划', '航线规划中', '待复核', '复核中', '待发布', '待派单', '执行中', '已归档']
const riskRank = { 危急: 4, 严重: 3, 一般: 2, 普通: 1 }
const priorityRules = [
  { priority: '普通', risk: '一般', sla: '7日内处理', rule: 'R-SLA-001 一般缺陷 7日内处理' },
  { priority: '严重', risk: '严重', sla: '24小时闭环', rule: 'R-SLA-004 严重缺陷 24小时闭环' },
  { priority: '危急', risk: '危急', sla: '4小时派单 / 8小时闭环', rule: 'R-SLA-005 危急缺陷 4小时派单' }
]
const taskTemplates = [
  { name: '月度常规巡检', line: '青云线', mode: '周期覆盖', priority: '普通', team: '班组A', drone: 'M350-H30T-01' },
  { name: '季度精细化特巡', line: '青云线', mode: '杆塔精细化', priority: '严重', team: '班组A', drone: 'M300-H20T-02' },
  { name: '覆冰期专项巡检', line: '东岭线', mode: '气象风险', priority: '严重', team: '班组B', drone: 'M30T-03' },
  { name: '树障专项巡检', line: '云栖线', mode: '通道树障', priority: '普通', team: '班组C', drone: 'M4T-05' }
]
const fallbackProfiles = [
  {
    line: '云栖线',
    startTower: '#18',
    endTower: '#24',
    voltage: '220kV',
    risk: '一般',
    riskTowers: ['#21', '#23'],
    history: '树障、通道异物、雨后绝缘子表面污染高发',
    health: 82
  }
]

const form = reactive({
  template: '',
  line: '云栖线',
  startTower: '#18',
  endTower: '#24',
  team: '班组A',
  priority: '普通',
  drone: store.droneFleet[0].id
})
const filters = reactive({ keyword: '', status: '', risk: '', team: '', time: '' })
const selectedIds = ref([])
const batchTeam = ref('')
const detailOpen = ref(false)
const detailTaskId = ref('')
const pendingOperation = ref(null)
const operationReason = ref('')

const towerNumber = (tower = '') => Number(String(tower).replace(/[^0-9]/g, '') || 0)
const pickRule = (priorityOrRisk = '普通') =>
  priorityRules.find((rule) => rule.priority === priorityOrRisk || rule.risk === priorityOrRisk) || priorityRules[0]

const assetProfiles = computed(() => {
  const grouped = store.assets.reduce((acc, asset) => {
    acc[asset.line] = acc[asset.line] || []
    acc[asset.line].push(asset)
    return acc
  }, {})
  const profiles = Object.entries(grouped).map(([line, rows]) => {
    const sorted = [...rows].sort((a, b) => towerNumber(a.tower) - towerNumber(b.tower))
    const riskRows = rows.filter((row) => ['风险', '关注'].includes(row.status) || row.defects >= 4)
    const maxDefects = Math.max(...rows.map((row) => row.defects || 0))
    const risk = maxDefects >= 6 ? '严重' : maxDefects >= 3 ? '一般' : '普通'
    return {
      line,
      startTower: sorted[0]?.tower || '#1',
      endTower: sorted[sorted.length - 1]?.tower || '#1',
      voltage: sorted[0]?.voltage || '220kV',
      risk,
      riskTowers: riskRows.map((row) => row.tower),
      history: riskRows.map((row) => row.history).filter(Boolean).join('；') || sorted[0]?.history || '暂无高发缺陷',
      health: Math.round(rows.reduce((sum, row) => sum + (row.health || 80), 0) / Math.max(1, rows.length))
    }
  })
  fallbackProfiles.forEach((profile) => {
    if (!profiles.some((item) => item.line === profile.line)) profiles.push(profile)
  })
  return profiles
})

const currentAssetProfile = computed(() => assetProfiles.value.find((item) => item.line === form.line) || assetProfiles.value[0])
const selectedPriorityRule = computed(() => pickRule(form.priority))
const statusOptions = computed(() => [...statusLabels, '已作废'])
const riskOptions = computed(() => ['危急', '严重', '一般', '普通'])
const permission = computed(() => {
  if (store.role === '一线巡检员') return { create: true, priorities: ['普通'], teams: ['班组A'], scope: '仅本人负责普通任务' }
  if (store.role === '班组长') return { create: true, priorities: ['普通', '严重'], teams: ['班组A'], scope: '本班组严重及以下任务' }
  if (store.role === '运维主管') return { create: true, priorities: ['普通', '严重', '危急'], teams: teamOptions, scope: '全范围、全优先级任务' }
  return { create: false, priorities: [], teams: [], scope: '当前角色仅可查看或治理，不允许创建业务任务' }
})
const canSubmitTask = computed(() => permission.value.create && canCreatePriority(form.priority) && canUseTeam(form.team))
const permissionHint = computed(() => {
  if (!permission.value.create) return `${store.role} 无创建巡检任务权限，请切换运维主管或班组角色。`
  if (!canCreatePriority(form.priority)) return `${store.role} 不可创建${form.priority}优先级任务，选项已按角色矩阵置灰。`
  if (!canUseTeam(form.team)) return `${store.role} 不可为 ${form.team} 创建任务，需运维主管调度。`
  return `权限通过：${store.role} 可创建${permission.value.scope}。`
})
const canBatchDispatch = computed(() => store.role === '运维主管' && selectedRows.value.length > 0)

const statusForTask = (task = {}) => {
  if (task.status === '已作废') return '已作废'
  return statusLabels[Math.min(Math.max(Number(task.step || 0), 0), 7)] || task.status || '待规划'
}
const riskClass = (risk) => (risk === '危急' || risk === '严重' ? 'red' : risk === '一般' ? 'yellow' : 'green')
const taskRuleSource = (task = {}) => {
  const matched = priorityRules.find((rule) => rule.priority === task.priority || rule.risk === task.risk)
  return task.ruleSource || matched?.rule || priorityRules[0].rule
}
const canCreatePriority = (priority) => permission.value.priorities.includes(priority)
const canUseTeam = (team) => permission.value.teams.includes(team)

const dataJumpItems = computed(() => [
  { key: 'route', label: '航点', value: `${store.taskDataSnapshot.route} 个`, target: '航线规划页', page: 'route' },
  { key: 'materials', label: '素材', value: `${store.taskDataSnapshot.materials} 条`, target: '素材管理页', page: 'material' },
  { key: 'review', label: '复核', value: store.taskDataSnapshot.review, target: 'AI复核工作台', page: 'review' },
  { key: 'workorder', label: '工单', value: store.taskDataSnapshot.workorder, target: '移动工单页', page: 'mobile' },
  { key: 'samples', label: '样本', value: `${store.taskDataSnapshot.samples} 条`, target: '模型治理样本库', page: 'governance' }
])
const slaCountdown = computed(() => {
  const risk = store.currentTask?.risk || '一般'
  const base = risk === '危急' ? 4 * 60 : risk === '严重' ? 24 * 60 : 7 * 24 * 60
  const remaining = Math.max(12, base - store.liveTick * 3)
  if (remaining >= 24 * 60) return `${Math.floor(remaining / 1440)}天${Math.floor((remaining % 1440) / 60)}小时`
  return `${Math.floor(remaining / 60)}小时${remaining % 60}分`
})

const queueRows = computed(() => {
  const keyword = filters.keyword.trim().toLowerCase()
  return store.tasks
    .map((task, index) => ({ ...task, displayStatus: statusForTask(task), __index: index }))
    .filter((row) => {
      const text = `${row.id} ${row.line} ${row.range} ${row.drone} ${row.team} ${row.status} ${row.displayStatus}`.toLowerCase()
      if (keyword && !text.includes(keyword)) return false
      if (filters.status && row.displayStatus !== filters.status) return false
      if (filters.risk && row.risk !== filters.risk) return false
      if (filters.team && row.team !== filters.team) return false
      if (filters.time === '超时/临期' && !['危急', '严重'].includes(row.risk)) return false
      return true
    })
    .sort((a, b) => (riskRank[b.risk] || 0) - (riskRank[a.risk] || 0) || a.__index - b.__index)
})
const selectedRows = computed(() => store.tasks.filter((task) => selectedIds.value.includes(task.id)))
const selectedDraftRows = computed(() => selectedRows.value.filter((task) => task.step === 0 && task.status !== '已作废'))
const allVisibleSelected = computed(() => queueRows.value.length > 0 && queueRows.value.every((row) => selectedIds.value.includes(row.id)))

const stateOperations = computed(() =>
  statusLabels.map((state, index) => ({
    state,
    page: store.workflow[index]?.page || 'tasks',
    active: index === store.workflowStep,
    action: ['生成航线', '规划航点', '上传素材', 'AI复核', '发布报告', '派发工单', '现场处理', '归档审计'][index],
    desc: [
      '仅可编辑资产范围、模板和班组；高危操作置灰。',
      '允许航线规划与禁飞校验，素材上传暂不可用。',
      '允许上传与质检素材，可退回移动端重拍。',
      '允许人工框定、定级、确认缺陷，可回退素材。',
      '允许补齐报告门禁并发布正式报告。',
      '允许按SLA派单，生成移动工单。',
      '允许接单、到场、整改、验收与驳回。',
      '全量数据锁定，审计日志永久不可删。'
    ][index]
  }))
)

const scheduleAdvice = computed(() => {
  const risk = store.currentTask?.risk || '一般'
  const load = store.tasks.filter((task) => task.team === store.currentTask?.team && task.step < 7).length
  const urgency = risk === '危急' ? '立即窗口' : risk === '严重' ? '明日 08:30-11:00' : '本周低风窗口'
  return {
    window: urgency,
    reason: `结合天气：${store.weather.warning}；班组当前待办 ${load} 个；线路风险 ${risk}，建议优先排入${store.currentTask?.team}可用窗口。`
  }
})
const archiveSummary = computed(() => ({
  title: store.workflowStep >= 7 ? '已满足归档锁定条件' : '闭环后自动归档',
  desc: store.workflowStep >= 7 ? '任务证据链、工单、审计日志将锁定不可修改，按数据分类分级策略留存。' : '待现场整改与验收完成后自动进入审计归档，归档后全量数据只读。'
}))
const performanceSummary = computed(() => {
  const closed = store.tasks.filter((task) => task.step >= 7).length
  const closeRate = `${Math.round((closed / Math.max(1, store.tasks.length)) * 100)}%`
  return {
    closeRate,
    desc: `自动统计完成时长、缺陷发现率、一次闭环率和超时情况；当前任务缺陷发现率约 ${Math.max(6, store.taskDataSnapshot.samples * 3)}%，同步后进入报表中心与班组绩效排行。`
  }
})
const detailTask = computed(() => store.tasks.find((task) => task.id === detailTaskId.value) || store.currentTask)
const lifecycleForDetail = computed(() => {
  const task = detailTask.value
  if (!task) return []
  return store.workflow.map((step, index) => ({
    ...step,
    index,
    state: index < task.step ? 'done' : index === task.step ? 'current' : 'pending',
    label: index < task.step ? '完成' : index === task.step ? '进行中' : '待处理',
    time: index <= task.step ? task.createdAt || '09:00' : '--',
    operator: index === 0 ? task.team : index >= 6 ? task.workorderAssignee || task.team : store.role
  }))
})
const defectSummary = computed(() => {
  const task = detailTask.value || {}
  return ['危急', '严重', '一般'].map((level) => ({ level, count: task.risk === level ? 1 : 0 }))
})
const detailLogs = computed(() => {
  const task = detailTask.value
  if (!task) return []
  const workorder = (task.workorderLogs || []).slice(0, 4).map((log) => ({ ...log, action: log.status, reason: log.content }))
  const audits = store.audit
    .filter((log) => `${log.before} ${log.after} ${log.reason}`.includes(task.id) || `${log.before} ${log.after} ${log.reason}`.includes(task.line))
    .slice(0, 6)
  return [...workorder, ...audits].slice(0, 8)
})

watch(
  () => form.line,
  () => syncFormWithAsset(),
  { immediate: true }
)
watch(
  () => [store.role, form.priority, form.team],
  () => {
    if (!canCreatePriority(form.priority)) form.priority = permission.value.priorities[permission.value.priorities.length - 1] || '普通'
    if (!canUseTeam(form.team)) form.team = permission.value.teams[0] || '班组A'
  },
  { immediate: true }
)
watch(filters, () => {
  selectedIds.value = []
})

function syncFormWithAsset() {
  const profile = currentAssetProfile.value
  if (!profile) return
  form.startTower = profile.startTower
  form.endTower = profile.endTower
  const recommended = profile.risk === '危急' ? '危急' : profile.risk === '严重' ? '严重' : '普通'
  if (canCreatePriority(recommended)) form.priority = recommended
}

function applyTemplate(name) {
  const tpl = taskTemplates.find((item) => item.name === name)
  if (!tpl) return
  form.template = tpl.name
  form.line = tpl.line
  form.team = canUseTeam(tpl.team) ? tpl.team : permission.value.teams[0] || form.team
  form.priority = canCreatePriority(tpl.priority) ? tpl.priority : permission.value.priorities[permission.value.priorities.length - 1] || '普通'
  form.drone = tpl.drone
  syncFormWithAsset()
  store.auditLog('套用任务模板', '任务工作台', '-', tpl.name, '模板化创建，保证作业标准统一')
}

function submitTask() {
  if (!canSubmitTask.value) return
  const rule = selectedPriorityRule.value
  store.createTask({
    ...form,
    priority: form.priority === '普通' ? '普通' : '紧急'
  })
  Object.assign(store.currentTask, {
    priority: form.priority,
    risk: rule.risk,
    sla: rule.sla,
    defectSla: rule.sla,
    ruleSource: rule.rule,
    status: '待规划',
    template: form.template || '手工创建',
    assetProfile: {
      voltage: currentAssetProfile.value.voltage,
      riskTowers: currentAssetProfile.value.riskTowers,
      history: currentAssetProfile.value.history
    }
  })
  store.auditLog('资产规则联动创建', '任务工作台', '-', store.currentTask.id, `${form.line}${form.startTower}-${form.endTower}｜${rule.rule}`)
  store.notify(`已创建 ${store.currentTask.id}，资产、规则、权限已联动校验`)
}

function openDetailNode(node) {
  if (detailTask.value?.id && detailTask.value.id !== store.currentTask?.id) store.selectTask(detailTask.value.id)
  detailOpen.value = false
  openWorkflowNode(node.page, node.index)
}

function openWorkflowNode(page, index) {
  if (index > store.workflowStep) {
    store.notify('该节点尚未解锁，需按状态机顺序推进', 'warn')
    return
  }
  store.openWorkflowStep(index)
  router.push({ path: `/${page}`, query: { task: store.currentTask.id, from: 'tasks' } })
}

function jumpToModule(page, label) {
  store.auditLog('任务总控入口跳转', '任务工作台', store.currentTask.id, label, '从当前任务卡片直达业务模块')
  router.push({ path: `/${page}`, query: { task: store.currentTask.id, from: 'tasks' } })
}

function openDetail(id) {
  detailTaskId.value = id
  detailOpen.value = true
}

function toggleRow(id) {
  selectedIds.value = selectedIds.value.includes(id) ? selectedIds.value.filter((item) => item !== id) : [...selectedIds.value, id]
}

function toggleAllVisible() {
  const ids = queueRows.value.map((row) => row.id)
  selectedIds.value = allVisibleSelected.value ? selectedIds.value.filter((id) => !ids.includes(id)) : [...new Set([...selectedIds.value, ...ids])]
}

function requestDeleteDraft(row) {
  pendingOperation.value = {
    type: 'deleteDraft',
    ids: [row.id],
    title: '删除草稿任务',
    desc: `${row.id} 尚未进入业务链路；删除只清除当前任务隔离数据，不影响全局与其他任务。`
  }
  operationReason.value = '草稿录入错误或任务取消，确认删除当前任务隔离数据。'
}

function requestVoidTask(row) {
  pendingOperation.value = {
    type: 'void',
    ids: [row.id],
    title: '作废已启动任务',
    desc: `${row.id} 已进入业务链路，不允许删除；只能作废并写入安全审计日志。`
  }
  operationReason.value = '任务已启动，按合规要求作废留痕，不物理删除数据。'
}

function requestBatchTransfer() {
  pendingOperation.value = {
    type: 'transfer',
    ids: selectedRows.value.map((row) => row.id),
    title: '批量调整责任班组',
    desc: `将 ${selectedRows.value.length} 个任务转派至 ${batchTeam.value}，每条任务都会写入审计记录。`
  }
  operationReason.value = '运维主管批量调度，按班组负载重新分配。'
}

function requestBatchVoidDrafts() {
  pendingOperation.value = {
    type: 'voidDrafts',
    ids: selectedDraftRows.value.map((row) => row.id),
    title: '批量作废过期草稿',
    desc: `仅处理 ${selectedDraftRows.value.length} 个未启动草稿，高危批量删除仍被禁止。`
  }
  operationReason.value = '过期草稿不再执行，批量作废并保留审计记录。'
}

function confirmPendingOperation() {
  if (!pendingOperation.value || !operationReason.value.trim()) return
  const { type, ids } = pendingOperation.value
  ids.forEach((id) => {
    const task = store.tasks.find((row) => row.id === id)
    if (!task) return
    if (type === 'deleteDraft') {
      store.auditLog('删除草稿任务确认', '任务工作台', task.id, '待删除', operationReason.value)
      store.deleteDraftTask(task.id)
      return
    }
    if (type === 'transfer') {
      const before = task.team
      task.team = batchTeam.value
      store.auditLog('批量调整责任班组', '任务工作台', before, `${task.id}→${batchTeam.value}`, operationReason.value)
    }
    if (type === 'void' || type === 'voidDrafts') {
      task.status = '已作废'
      task.voidReason = operationReason.value
      store.auditLog(type === 'void' ? '作废已启动任务' : '批量作废过期草稿', '任务工作台', task.id, '已作废', operationReason.value)
    }
  })
  store.notify('操作已执行并写入安全审计日志')
  selectedIds.value = []
  batchTeam.value = ''
  cancelPendingOperation()
}

function cancelPendingOperation() {
  pendingOperation.value = null
  operationReason.value = ''
}

function batchExportTasks() {
  const label = selectedRows.value.map((row) => row.id).join('、')
  store.exportData(`任务清单：${label}`)
}

function applyScheduleAdvice() {
  store.auditLog('应用智能排程推荐', '任务工作台', '-', scheduleAdvice.value.window, scheduleAdvice.value.reason)
  store.notify('已将智能排程建议同步到运营驾驶舱与班组排班')
}

function archiveCurrentTask() {
  store.auditLog('任务归档与合规留存', '任务工作台', store.currentTask.id, '已锁定', '闭环后自动归档，留存周期按数据级别与处理活动配置')
  store.notify('当前任务已归档锁定，数据进入只读留存')
}

function syncPerformance() {
  store.auditLog('同步任务绩效', '任务工作台', store.currentTask.id, '报表中心', performanceSummary.value.desc)
  store.exportData('任务绩效核算')
}
</script>

<style scoped>
.section-gap {
  margin-top: 16px;
}
.task-hero {
  align-items: stretch;
}
.current-task-card,
.create-panel,
.queue-card,
.state-machine {
  position: relative;
  overflow: hidden;
}
.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  margin-bottom: 14px;
}
.card-head h3,
.drawer-head h2 {
  margin: 4px 0 0;
}
.eyebrow {
  display: inline-flex;
  font-size: 12px;
  color: #047857;
  font-weight: 900;
  letter-spacing: 0.02em;
}
.status-cluster {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
.link-pill {
  border: 0;
  cursor: pointer;
}
.task-progress {
  display: grid;
  grid-template-columns: repeat(8, minmax(92px, 1fr));
  gap: 8px;
  margin: 14px 0;
  overflow-x: auto;
  padding-bottom: 4px;
}
.progress-node {
  min-width: 92px;
  border: 1px solid #dbe4f0;
  background: #fff;
  border-radius: 16px;
  padding: 10px;
  text-align: left;
  cursor: pointer;
}
.progress-node i {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: #eef4ff;
  color: #175cd3;
  font-style: normal;
  font-weight: 900;
  margin-bottom: 8px;
}
.progress-node b,
.progress-node span {
  display: block;
}
.progress-node b {
  font-size: 13px;
}
.progress-node span {
  color: #64748b;
  font-size: 12px;
  margin-top: 3px;
}
.progress-node.done {
  border-color: #22c55e;
  background: #f0fdf4;
}
.progress-node.current {
  border-color: #2563eb;
  box-shadow: 0 0 0 3px #dbeafe;
}
.progress-node.locked {
  opacity: 0.52;
  cursor: not-allowed;
}
.core-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin: 12px 0;
}
.info-tile {
  border: 1px solid #dbe4f0;
  background: rgba(255, 255, 255, 0.86);
  border-radius: 16px;
  padding: 12px;
  text-align: left;
  cursor: pointer;
}
.info-tile.readonly {
  cursor: default;
}
.info-tile.rule {
  border-color: #fed7aa;
  background: #fff7ed;
}
.info-tile span,
.jump-card span {
  display: block;
  color: #64748b;
  font-size: 12px;
  font-weight: 800;
  margin-bottom: 5px;
}
.info-tile b,
.jump-card b {
  color: #0f172a;
  line-height: 1.35;
}
.isolation-box {
  margin: 14px 0;
  padding: 14px;
  border-radius: 18px;
  background: #fff;
  border: 1px solid #bbf7d0;
}
.isolation-title {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}
.isolation-title span {
  color: #047857;
  font-size: 12px;
  font-weight: 900;
}
.jump-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}
.jump-card {
  border: 1px solid #d1fae5;
  border-radius: 14px;
  background: #ecfdf3;
  padding: 10px;
  text-align: left;
  cursor: pointer;
}
.jump-card em {
  display: block;
  color: #047857;
  font-style: normal;
  font-size: 11px;
  margin-top: 6px;
}
.architecture-note,
.asset-summary p {
  margin: 10px 0 0;
  color: #047857;
  line-height: 1.65;
}
.action-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.action-row.end {
  justify-content: flex-end;
}
.form-field {
  display: block;
}
.form-field.wide {
  margin-bottom: 10px;
}
.form-field span {
  display: block;
  color: #475569;
  font-size: 13px;
  font-weight: 900;
  margin-bottom: 6px;
}
.form-field select,
.form-field input,
.operation-dialog textarea {
  width: 100%;
  border: 1px solid #dbe4f0;
  border-radius: 12px;
  padding: 11px 12px;
  background: #fff;
  color: #0f172a;
}
.template-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 12px;
}
.template-chip {
  border: 1px solid #dbeafe;
  border-radius: 14px;
  background: #f8fbff;
  padding: 10px;
  text-align: left;
  cursor: pointer;
}
.template-chip b,
.template-chip span {
  display: block;
}
.template-chip span {
  color: #64748b;
  font-size: 12px;
  margin-top: 3px;
}
.compact-form {
  gap: 10px;
}
.asset-summary {
  border: 1px solid #e2e8f0;
  background: #f8fafc;
  border-radius: 16px;
  padding: 12px;
  margin: 12px 0;
}
.asset-summary p {
  color: #475569;
  font-size: 13px;
}
.permission-tip {
  color: #047857 !important;
  font-weight: 900;
}
.permission-tip.deny {
  color: #b42318 !important;
}
.state-grid {
  display: grid;
  grid-template-columns: repeat(8, minmax(132px, 1fr));
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
}
.state-card {
  border: 1px solid #dbe4f0;
  border-radius: 16px;
  background: #fff;
  padding: 12px;
}
.state-card.active {
  border-color: #2563eb;
  background: #eff6ff;
}
.state-card.disabled {
  opacity: 0.62;
}
.state-card p {
  min-height: 82px;
  margin: 8px 0;
  font-size: 12px;
}
.state-note,
.batch-bar,
.filter-grid {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}
.state-note {
  justify-content: space-between;
  color: #64748b;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  padding: 12px;
}
.filter-grid {
  display: grid;
  grid-template-columns: minmax(240px, 1.4fr) repeat(4, minmax(130px, 0.7fr));
  margin-bottom: 12px;
}
.search.slim {
  min-width: 130px;
}
.select-col {
  width: 42px;
  text-align: center;
}
.task-table th,
.task-table td {
  vertical-align: middle;
}
.actions-cell {
  min-width: 260px;
}
.scheduler-grid .card {
  min-height: 188px;
}
.drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  justify-content: flex-end;
  background: rgba(15, 23, 42, 0.42);
}
.detail-drawer {
  width: min(680px, 100vw);
  height: 100vh;
  overflow: auto;
  background: #fff;
  box-shadow: -24px 0 80px rgba(15, 23, 42, 0.28);
  padding: 22px;
}
.drawer-head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
  margin-bottom: 14px;
}
.drawer-section {
  border: 1px solid #e2e8f0;
  border-radius: 18px;
  padding: 16px;
  margin-bottom: 14px;
}
.drawer-section h3 {
  margin: 0 0 10px;
}
.drawer-timeline {
  display: grid;
  gap: 8px;
}
.timeline-row {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: center;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
  padding: 10px;
}
.timeline-row i {
  width: 12px;
  height: 12px;
  border-radius: 999px;
  background: #cbd5e1;
}
.timeline-row.done i {
  background: #22c55e;
}
.timeline-row.current {
  background: #eff6ff;
  border-color: #bfdbfe;
}
.timeline-row.current i {
  background: #2563eb;
}
.timeline-row b,
.timeline-row span {
  display: block;
}
.timeline-row span {
  color: #64748b;
  font-size: 12px;
  margin-top: 3px;
}
.defect-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.defect-card {
  border: 1px solid #e2e8f0;
  border-radius: 16px;
  padding: 12px;
  background: #f8fafc;
}
.defect-card span,
.defect-card b {
  display: block;
}
.defect-card b {
  font-size: 28px;
  margin-top: 4px;
}
.log-row {
  border-top: 1px solid #e2e8f0;
  padding: 10px 0;
}
.log-row:first-of-type {
  border-top: 0;
}
.log-row p {
  margin: 4px 0;
}
.empty.mini {
  min-height: 80px;
}
.confirm-mask {
  justify-content: center;
  align-items: center;
}
.operation-dialog {
  width: min(520px, calc(100vw - 36px));
  background: #fff;
  border-radius: 22px;
  box-shadow: 0 24px 80px rgba(15, 23, 42, 0.32);
  padding: 22px;
}
.operation-dialog h3 {
  margin: 0 0 8px;
}
.operation-dialog label {
  display: block;
  color: #475569;
  font-weight: 900;
  margin: 12px 0 6px;
}
.drawer-fade-enter-active,
.drawer-fade-leave-active {
  transition: 0.18s ease;
}
.drawer-fade-enter-from,
.drawer-fade-leave-to {
  opacity: 0;
}
@media (max-width: 1280px) {
  .core-grid,
  .jump-grid,
  .filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .state-grid {
    grid-template-columns: repeat(4, minmax(160px, 1fr));
  }
}
@media (max-width: 760px) {
  .core-grid,
  .jump-grid,
  .filter-grid,
  .template-list,
  .defect-grid {
    grid-template-columns: 1fr;
  }
  .task-progress {
    grid-template-columns: repeat(4, minmax(112px, 1fr));
  }
  .timeline-row {
    grid-template-columns: 18px 1fr;
  }
  .timeline-row .btn {
    grid-column: 2;
  }
}
</style>
