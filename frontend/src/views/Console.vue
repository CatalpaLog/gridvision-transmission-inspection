<template>
  <PageHeader
    title="平台控制台"
    desc="一屏贯通任务、素材、告警、成本、规则、场景和开放能力，作为运行调度总入口。"
  >
    <LiveStatus />
  </PageHeader>

  <section class="quick-zone card ai">
    <div>
      <p class="eyebrow">角色化首页</p>
      <h3>{{ store.role }} 首页视图</h3>
      <p>
        当前按四级角色矩阵展示优先模块：{{ roleHome.focus }}。无权限动作置灰，关键动作全部进入安全审计。
      </p>
      <div class="role-tabs">
        <button
          v-for="role in roles"
          :key="role"
          class="chip"
          :class="{ active: store.role === role }"
          @click="changeRole(role)"
        >
          {{ role }}
        </button>
      </div>
    </div>
    <div class="quick-actions">
      <button v-for="action in quickActions" :key="action.name" class="quick-btn" @click="go(action.page, action.audit)">
        <b>{{ action.name }}</b>
        <span>{{ action.desc }}</span>
      </button>
    </div>
  </section>

  <section class="grid g4 section-gap">
    <button
      v-for="metric in metrics"
      :key="metric.key"
      class="metric-card"
      :class="metric.tone"
      @click="go(metric.page, metric.audit)"
    >
      <span class="metric-domain">{{ metric.domain }}</span>
      <span class="metric-title">{{ metric.title }}</span>
      <strong>{{ metric.value }}</strong>
      <em>{{ metric.note }}</em>
      <div class="metric-detail">
        <span v-for="item in metric.details" :key="item">{{ item }}</span>
      </div>
      <div class="metric-bar" :class="metric.barType">
        <i v-if="metric.barType !== 'risk'" :style="{ width: metric.progress }"></i>
        <template v-else>
          <i class="critical" :style="{ width: metric.segments.critical }"></i>
          <i class="serious" :style="{ width: metric.segments.serious }"></i>
          <i class="normal" :style="{ width: metric.segments.normal }"></i>
        </template>
      </div>
      <span class="metric-link">点击直达 {{ metric.target }}</span>
    </button>
  </section>

  <section class="grid g2 section-gap">
    <div class="card task-console ok">
      <div class="card-head">
        <div>
          <p class="eyebrow">当前任务迷你总控台</p>
          <button class="link-title" @click="go('tasks', '从控制台查看当前任务详情')">{{ store.currentTask.id }}</button>
          <p>{{ store.currentTask.line }} {{ store.currentTask.range }}｜{{ store.currentTask.team }}｜{{ store.currentTask.drone }}</p>
        </div>
        <div class="task-badges">
          <span class="pill" :class="riskClass(store.currentTask.risk)">{{ store.currentTask.risk }}</span>
          <span class="pill" :class="slaOverdue ? 'red' : 'yellow'">SLA {{ slaCountdown }}</span>
          <span class="pill gray">当前节点：{{ currentWorkflow.name }}</span>
        </div>
      </div>

      <div class="mini-flow">
        <button
          v-for="(step, index) in store.workflow"
          :key="step.name"
          class="flow-step"
          :class="stepClass(index)"
          :disabled="index > store.workflowStep"
          @click="jumpWorkflow(step, index)"
        >
          <span>{{ index + 1 }}</span>
          <b>{{ step.name }}</b>
          <em>{{ index < store.workflowStep ? '已完成' : index === store.workflowStep ? '处理中' : '未解锁' }}</em>
        </button>
      </div>

      <div class="mini-task-data">
        <button @click="go('route', '从控制台查看当前任务航线包')">航点 {{ store.taskDataSnapshot.route }} 个</button>
        <button @click="go('material', '从控制台进入素材质检队列')">素材 {{ store.taskDataSnapshot.materials }} 份</button>
        <button @click="go('review', '从控制台进入AI复核工作台')">复核 {{ store.taskDataSnapshot.review }}</button>
        <button @click="go('mobile', '从控制台查看移动工单状态')">工单 {{ store.taskDataSnapshot.workorder }}</button>
        <button @click="go('knowledge', '从控制台查看模型样本回流')">样本 {{ store.taskDataSnapshot.samples }} 条</button>
      </div>

      <div class="task-actions">
        <button class="btn dark" @click="goCurrentNode">处理当前节点</button>
        <button class="btn" @click="go('tasks', '查看当前任务详情抽屉')">查看任务详情</button>
        <button class="btn yellow" @click="go('alerts', '查看当前任务关联告警与SLA')">关联告警 / SLA规则</button>
      </div>
      <p class="small">
        与巡检任务工作台、主链路和告警中心同源：状态、风险、SLA、航线包、素材队列、复核结论和工单状态同步展示。
      </p>
    </div>

    <div class="card risk-panel warn">
      <div class="card-head compact">
        <div>
          <p class="eyebrow">运行风险与规则提示</p>
          <h3>今日规则与实时待办</h3>
        </div>
        <div class="risk-actions">
          <span class="pill green">实时同步 {{ riskRefreshAt }}</span>
          <button class="btn" @click="go('rules', '查看安全红线规则来源')">规则来源</button>
          <button class="btn" @click="refreshTodayRisks">立即刷新</button>
          <button class="btn green" @click="syncResolvedRiskStates">同步已处理状态</button>
        </div>
      </div>

      <div class="rule-section-title">
        <b>安全红线规则状态</b>
        <span>红线是固定约束，不等于待办；只有命中当前业务状态时才转为“待处置”并进入实时风险池。</span>
      </div>
      <div class="redline-list live-rules">
        <button v-for="rule in redlineRuleStates" :key="rule.name" :class="{ triggered: rule.triggered }" @click="go(rule.page, rule.audit)">
          <span class="pill" :class="rule.triggered ? 'red' : 'gray'">{{ rule.triggered ? '待处置' : '规则' }}</span>
          <b>{{ rule.name }}</b>
          <em>{{ rule.desc }}</em>
          <small>{{ rule.statusText }}</small>
        </button>
      </div>

      <div class="risk-section-title">
        <b>实时风险待办</b>
        <span>来源：告警中心 / 巡检任务 / 素材质检 / 边缘节点 / 模型治理 / 红线规则；只有真实触发项进入待办，规则约束单独展示。</span>
      </div>
      <div v-if="todayRisks.length" class="risk-list">
        <button v-for="risk in todayRisks" :key="risk.id" @click="handleRiskClick(risk)">
          <span class="risk-level" :class="risk.tone">{{ risk.level }}</span>
          <div>
            <b>{{ risk.title }}</b>
            <p>{{ risk.desc }}</p>
            <em>{{ risk.source }}｜{{ risk.updatedText }}</em>
          </div>
          <strong>{{ risk.status }}</strong>
        </button>
      </div>
      <div v-else class="empty-risk">
        当前无未闭环风险：告警、任务SLA、素材质检、边缘节点和模型状态均未触发待办。
      </div>

      <div class="role-boundary">
        <b>当前角色操作边界</b>
        <p>{{ roleHome.boundary }}</p>
      </div>
    </div>
  </section>

  <section class="grid g2 section-gap">
    <div class="card ai scenario-card">
      <div class="card-head compact">
        <div>
          <p class="eyebrow">作业域 / 线路管理</p>
          <h3>统一业务底座，贯通输电巡检作业域</h3>
        </div>
        <span class="pill green">当前作业域：{{ store.selectedScenario || '输电线路无人机巡检' }}</span>
      </div>
      <p>
        围绕输电线路无人机巡检统一管理任务、航线、素材、模型、规则、报告、工单和资产；作业域切换后，关联数据按线路与区域隔离并写入审计。
      </p>
      <div class="scenario-list">
        <article v-for="app in scenarioApps" :key="app.name" class="scenario-item">
          <div>
            <b>{{ app.name }}</b>
            <span class="pill" :class="scenarioTone(app.status)">{{ app.status }}</span>
          </div>
          <p>{{ scenePermission(app.status) }}</p>
          <div class="module-tags">
            <button v-for="module in sceneModules(app.reused)" :key="module.name" @click="go(module.page, `从${app.name}进入${module.name}`)">
              {{ module.name }}
            </button>
          </div>
          <div class="scenario-bottom">
            <span>责任域：{{ app.owner }}</span>
            <button class="btn" :disabled="!canEnterScene(app.status)" @click="enterScenario(app)">
              {{ canEnterScene(app.status) ? '进入并全链路同步' : '无权限进入' }}
            </button>
          </div>
        </article>
      </div>
    </div>

    <div class="card capability-card">
      <div class="card-head compact">
        <div>
          <p class="eyebrow">能力开放</p>
          <h3>内外逻辑同源，治理规则统一</h3>
        </div>
        <span class="pill gray">鉴权 / 审计 / 限流</span>
      </div>
      <p>开放能力与前端页面共用同一套业务逻辑与数据规则，接口调用、页面操作和审计留痕执行一致口径。</p>
      <div class="capability-list">
        <button
          v-for="cap in capabilityDetails"
          :key="cap.name"
          class="capability-row"
          :class="{ active: activeCapability.name === cap.name }"
          @click="openCapability(cap)"
        >
          <span>
            <b>{{ cap.name }}</b>
            <em>{{ cap.mapping }}</em>
          </span>
          <strong>{{ cap.endpoint }}</strong>
        </button>
      </div>
      <div class="api-panel">
        <div class="card-head compact">
          <h4>{{ activeCapability.name }} 接口说明</h4>
          <span class="pill green">{{ activeCapability.method }}</span>
        </div>
        <div class="api-grid">
          <p><b>请求参数：</b>{{ activeCapability.params }}</p>
          <p><b>返回示例：</b>{{ activeCapability.response }}</p>
          <p><b>调用限制：</b>{{ activeCapability.limit }}</p>
          <p><b>审计规则：</b>{{ activeCapability.audit }}</p>
        </div>
      </div>
    </div>
  </section>

  <section class="grid g2 section-gap">
    <div class="card stability-card ok">
      <div class="card-head compact">
        <div>
          <p class="eyebrow">运行稳定性</p>
          <h3>业务 + 技术双视角</h3>
        </div>
        <button class="btn" @click="go('fallback', '查看异常降级中心预案')">异常降级中心</button>
      </div>
      <div class="service-grid">
        <button v-for="item in serviceHealth" :key="item.name" :class="item.tone" @click="go(item.page, item.audit)">
          <b>{{ item.name }}</b>
          <span>{{ item.value }}</span>
          <em>{{ item.desc }}</em>
        </button>
      </div>
      <div class="local-data">
        <h4>本地数据状态</h4>
        <p><b>本地草稿：</b>{{ store.persistenceSummary.status }}</p>
        <p><b>最近保存：</b>{{ store.persistenceSummary.lastSaved }}</p>
        <p><b>持久化范围：</b>{{ store.persistenceSummary.persistedFields }}</p>
        <p><b>不持久化：</b>{{ store.persistenceSummary.skippedFields }}</p>
        <button class="btn red" @click="confirmClearDraft">清除本地草稿</button>
        <span class="small">高危操作需二次确认，避免误清除当前任务草稿。</span>
      </div>
    </div>

    <div class="card boundary-card ai">
      <div class="card-head compact">
        <div>
          <p class="eyebrow">任务数据边界</p>
          <h3>任务级三层数据隔离架构</h3>
        </div>
        <div class="boundary-actions">
          <button class="btn dark" @click="verifyIsolation">一键校验任务隔离</button>
          <button class="btn" @click="openSerialFixCenter">处理串单</button>
          <button class="btn yellow" @click="injectCrossTaskIncident">故障注入：跨任务数据污染</button>
        </div>
      </div>
      <p>
        业务数据与 UI 状态分离，切换任务零污染，保障多任务并行准确；数据隔离机制参考等级保护访问控制方向设计；访问控制与审计由服务端裁决；上线前需完成安全测评与配置核验。
      </p>
      <table class="table compact-table">
        <thead>
          <tr><th>任务</th><th>线路</th><th>航点</th><th>素材</th><th>复核</th><th>工单</th><th>样本</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in store.dataBoundaryRows" :key="row.id">
            <td>{{ row.id }}</td>
            <td>{{ row.line }}</td>
            <td>{{ row.route }}</td>
            <td>{{ row.materials }}</td>
            <td>{{ row.review }}</td>
            <td>{{ row.workorder }}</td>
            <td>{{ row.samples }}</td>
          </tr>
        </tbody>
      </table>
      <div class="verify-result" :class="verifyResultClass">
        <div class="verify-main">
          <span v-if="serialIncident" class="pill red">严重｜数据异常</span>
          <span v-else-if="isolationChecked" class="pill green">通过｜数据独立</span>
          <span v-else class="pill gray">待校验</span>
          <b>{{ isolationMessage }}</b>
        </div>
        <div v-if="serialIncident" class="incident-inline">
          <button class="btn" @click="openSerialDetail">查看串单详情</button>
          <button
            class="btn red"
            :disabled="!canRequestDisposition"
            :title="dispositionBlockedReason"
            @click="openDispositionPanel"
          >
            申请处置
          </button>
          <button class="btn dark" @click="openSerialFixCenter">处理串单</button>
          <button
            class="btn green"
            :disabled="!canRequestDisposition"
            :title="dispositionBlockedReason"
            @click="oneClickResolveSerialIncident"
          >
            一键处理并复检
          </button>
          <span v-if="!canRequestDisposition" class="small red-text">{{ dispositionBlockedReason }}</span>
        </div>
        <p v-if="serialIncident" class="small incident-sync">
          已同步控制台风险待办、统一告警中心 AL-DATA-001、异常降级中心「数据异常」预案和安全审计日志；SLA 按 R-SLA-004 24 小时闭环计时。
        </p>
        <p v-if="disposalState.status === '已闭环' && !serialIncident" class="small incident-resolved">
          最近串单已处理：{{ disposalState.lastAction }} 控制台风险、告警中心待办和异常降级预案均已同步闭环。
        </p>
      </div>
      <p class="small">删除草稿仅清除当前任务数据，不影响全局数据与其他任务；归档任务全量锁定，留存周期按数据分类分级策略执行。</p>
    </div>
  </section>

  <section class="grid g2 section-gap">
    <div class="card role-card">
      <div class="card-head compact">
        <div>
          <p class="eyebrow">角色首页模块优先级</p>
          <h3>{{ store.role }} 的今日工作台</h3>
        </div>
        <span class="pill green">千人千面</span>
      </div>
      <div class="role-module-grid">
        <button v-for="module in roleHome.modules" :key="module.name" @click="go(module.page, `角色首页进入${module.name}`)">
          <b>{{ module.name }}</b>
          <span>{{ module.value }}</span>
          <em>{{ module.desc }}</em>
        </button>
      </div>
    </div>

    <div class="card announcement-card warn">
      <div class="card-head compact">
        <div>
          <p class="eyebrow">运行公告与风险通知</p>
          <h3>状态可追溯</h3>
        </div>
        <button class="btn" @click="go('audit', '查看运行公告审计')">查看审计</button>
      </div>
      <div class="notice-list">
        <button v-for="notice in notices" :key="notice.title" @click="go(notice.page, notice.audit)">
          <span class="pill" :class="notice.tone">{{ notice.type }}</span>
          <b>{{ notice.title }}</b>
          <p>{{ notice.desc }}</p>
        </button>
      </div>
    </div>
  </section>

  <Teleport to="body">
    <div v-if="incidentDrawerOpen && serialIncident" class="modal-mask" @click.self="closeSerialPanels">
      <aside class="serial-drawer card">
        <div class="drawer-head">
          <div>
            <p class="eyebrow">串单详情溯源</p>
            <h3>{{ serialIncident.title }}</h3>
            <p>{{ serialIncident.summary }}</p>
          </div>
          <button class="drawer-close" @click="closeSerialPanels">×</button>
        </div>

        <div class="serial-kpis">
          <span class="pill red">{{ serialIncident.level }}｜{{ serialIncident.type }}</span>
          <span class="pill yellow">SLA：{{ serialIncident.sla }}</span>
          <span class="pill gray">影响等级：{{ serialIncident.severity }}</span>
          <span class="pill blue">状态：{{ serialIncident.status }}</span>
        </div>

        <section class="drawer-section">          
          <h4>影响范围可视化</h4>
          <div class="impact-grid">
            <article v-for="item in serialIncident.impact" :key="item.dimension" :class="{ hit: item.count > 0 }">
              <b>{{ item.dimension }}</b>
              <strong>{{ item.result }}</strong>
              <p>{{ item.desc }}</p>
              <div class="trace-buttons">
                <button v-for="trace in item.traces" :key="trace.label" @click="go(trace.page, trace.audit)">{{ trace.label }}</button>
              </div>
            </article>
          </div>
        </section>

        <section class="drawer-section">
          <h4>操作溯源定位</h4>
          <div class="audit-trace-list">
            <button v-for="log in serialIncident.auditTrail" :key="log.time + log.action" @click="go('audit', `查看串单审计：${log.action}`)">
              <span>{{ log.time }}</span>
              <b>{{ log.operator }}｜{{ log.action }}</b>
              <em>{{ log.reason }}</em>
            </button>
          </div>
        </section>

        <section class="drawer-section">
          <h4>影响等级判定</h4>
          <div class="severity-grid">
            <article v-for="level in severityMatrix" :key="level.name" :class="{ active: level.name === serialIncident.severity }">
              <b>{{ level.name }}</b>
              <p>{{ level.desc }}</p>
            </article>
          </div>
        </section>

        <div class="drawer-actions">
          <button class="btn" @click="go('alerts', '查看数据异常-任务串单告警')">查看告警中心</button>
          <button class="btn yellow" @click="go('fallback', '查看数据异常兜底预案')">异常降级预案</button>
          <button class="btn red" :disabled="!canRequestDisposition" :title="dispositionBlockedReason" @click="openDispositionPanel">申请处置</button>
          <button class="btn dark" @click="openSerialFixCenter">处理串单</button>
        </div>
      </aside>
    </div>

    <div v-if="quickFixDrawerOpen && serialIncident" class="modal-mask" @click.self="closeQuickFixPanel">
      <aside class="serial-drawer card fix-drawer">
        <div class="drawer-head">
          <div>
            <p class="eyebrow">串单快速定位与处理</p>
            <h3>从“发现”直接到“消除”的一站式处置台</h3>
            <p>先冻结污染态，再定位任务对、污染维度和触发操作，最后按权限执行重置 / 拆分 / 回退，并自动重跑校验闭环。</p>
          </div>
          <button class="drawer-close" @click="closeQuickFixPanel">×</button>
        </div>

        <div class="fix-status-strip">
          <span class="pill red">{{ serialIncident.level }}｜{{ serialIncident.type }}</span>
          <span class="pill yellow">推荐处置：{{ recommendedPlan.name }}</span>
          <span class="pill gray">当前角色：{{ store.role }}</span>
          <span class="pill blue">处置状态：{{ disposalState.status }}</span>
        </div>

        <div class="fix-card-grid">
          <article v-for="item in serialFixCards" :key="item.title">
            <b>{{ item.title }}</b>
            <strong>{{ item.value }}</strong>
            <p>{{ item.desc }}</p>
            <button v-if="item.page" @click="go(item.page, item.audit)">{{ item.action }}</button>
          </article>
        </div>

        <section class="drawer-section">
          <h4>快速处置动作</h4>
          <div class="quick-dispose-grid">
            <button class="quick-dispose green" :disabled="!canApplyPlan(dispositionPlans[0])" :title="planBlockedReason(dispositionPlans[0])" @click="applyQuickPlan('light')">
              <b>轻度：重置临时态</b>
              <span>清理选中态、展开态、临时编辑项，自动复检。</span>
            </button>
            <button class="quick-dispose yellow" :disabled="!canApplyPlan(dispositionPlans[1])" :title="planBlockedReason(dispositionPlans[1])" @click="applyQuickPlan('medium')">
              <b>中度：拆分归位并闭环</b>
              <span>按航点、GPS、水印、任务编号血缘归位，生成快照。</span>
            </button>
            <button class="quick-dispose red" :disabled="!canApplyPlan(dispositionPlans[2])" :title="planBlockedReason(dispositionPlans[2])" @click="applyQuickPlan('heavy')">
              <b>重度：双审回退</b>
              <span>冻结证据链，由AI管理员与运维主管完成双人复核，安全审计员只读追踪。</span>
            </button>
          </div>
        </section>

        <section class="drawer-section">
          <h4>四步闭环进度</h4>
          <div class="fix-runbook">
            <article v-for="step in serialFixRunbook" :key="step.name" :class="step.tone">
              <span>{{ step.no }}</span>
              <div>
                <b>{{ step.name }}</b>
                <p>{{ step.desc }}</p>
              </div>
            </article>
          </div>
        </section>

        <div class="drawer-actions">
          <button class="btn green" :disabled="!canRequestDisposition" :title="dispositionBlockedReason" @click="oneClickResolveSerialIncident">一键真实修复并复检</button>
          <button class="btn" @click="openSerialDetail">打开详情溯源</button>
          <button class="btn yellow" @click="go('audit', '查看串单处理审计链路')">查看审计链路</button>
          <button class="btn dark" @click="verifyIsolation">重跑隔离校验</button>
        </div>
      </aside>
    </div>

    <div v-if="dispositionDrawerOpen && serialIncident" class="modal-mask" @click.self="closeDispositionPanel">
      <aside class="serial-drawer card dispose-drawer">
        <div class="drawer-head">
          <div>
            <p class="eyebrow">分级处置方案</p>
            <h3>权限矩阵 + 审计留痕 + 任务回退</h3>
            <p>根据串单影响等级自动推荐处置方案；无权限操作置灰，所有动作写入不可删除审计日志。</p>
          </div>
          <button class="drawer-close" @click="closeDispositionPanel">×</button>
        </div>

        <div class="dispose-list">
          <article v-for="plan in dispositionPlans" :key="plan.key" :class="{ recommended: plan.level === serialIncident.severity }">
            <div>
              <span class="pill" :class="plan.tone">{{ plan.level }}</span>
              <b>{{ plan.name }}</b>
              <p>{{ plan.desc }}</p>
              <em>{{ plan.audit }}</em>
            </div>
            <button class="btn dark" :disabled="!canApplyPlan(plan)" :title="planBlockedReason(plan)" @click="applyDisposition(plan)">
              {{ canApplyPlan(plan) ? plan.action : planBlockedReason(plan) }}
            </button>
          </article>
        </div>

        <div class="closure-box">
          <b>闭环预防</b>
          <p>处置完成后自动重跑隔离校验，告警闭环结果写入任务日志与安全审计；串单原因沉淀到异常降级预案库，并同步更新规则配置中心「任务数据隔离规则」。</p>
          <p v-if="disposalState.lastAction"><b>最近处置：</b>{{ disposalState.lastAction }}</p>
        </div>
      </aside>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { openCapabilities, scenarioApps } from '../utils/constants.js'
import { useTaskStore } from '../stores/taskStore.js'
import { useTaskPersistence } from '../composables/useTaskPersistence.js'

const router = useRouter()
const store = useTaskStore()
const { clearDraft } = useTaskPersistence(store)

const roles = ['一线巡检员', '班组长', '运维主管', 'AI管理员']
const budget = 6200
const isolationChecked = ref(false)
const activeCapability = ref(null)
const serialIncident = ref(null)
const incidentDrawerOpen = ref(false)
const dispositionDrawerOpen = ref(false)
const quickFixDrawerOpen = ref(false)
const disposalState = ref({ status: '待处置', lastAction: '' })
const TASK_DRAFT_STORAGE_KEY = 'transmission-inspection-platform:console-draft:v1'

const routeMap = {
  巡检任务API: 'tasks',
  AI复核SDK: 'review',
  低代码规则: 'rules',
  报表导出: 'reports'
}

const currentWorkflow = computed(() => store.workflow[store.workflowStep] || store.workflow[0])
const terminalRiskStatuses = ['已闭环', '已关闭', '误报', '已派单', '已指派', '已作废', '已归档', '已验收', '已完成', '已处置', '已恢复', '已确认']
const activeRiskStatuses = ['待确认', '待处理', '处理中', '待处置', '待派单', '待复核', '复核中', '执行中', '降级中']

function statusText(value = '') {
  return String(value || '').trim()
}

function isTerminalRiskStatus(status) {
  const text = statusText(status)
  return terminalRiskStatuses.some((item) => text.includes(item))
}

function isActiveRiskStatus(status) {
  const text = statusText(status)
  if (!text) return true
  if (isTerminalRiskStatus(text)) return false
  return activeRiskStatuses.some((item) => text.includes(item)) || /待|中|超时|异常|升级|离线|降级/.test(text)
}

function isActionableAlert(alert = {}) {
  if (!isActiveRiskStatus(alert.status)) return false
  const text = `${alert.title || ''}${alert.source || ''}${alert.closeReason || ''}`
  if (/已切换稳定版|已恢复|已完成|已派单|已指派/.test(text) && isTerminalRiskStatus(alert.status)) return false
  return true
}

function isActionableTask(task = {}) {
  if (!['危急', '严重'].includes(task.risk)) return false
  if (Number(task.step || 0) >= 7) return false
  if (isTerminalRiskStatus(task.status) || isTerminalRiskStatus(task.workorderStatus)) return false
  return isActiveRiskStatus(task.status || task.workorderStatus || '待处理')
}

const actionableAlerts = computed(() => store.alerts.filter(isActionableAlert))
const criticalAlertCount = computed(() => actionableAlerts.value.filter((item) => ['危急', '严重'].includes(item.level)).length)
const hasActiveSerialIncident = computed(() => Boolean(serialIncident.value && serialIncident.value.status !== '已闭环'))

const rolesHome = {
  一线巡检员: {
    focus: '我的任务、我的工单、待处理事项',
    boundary: '仅可处理本人任务和本人待办工单，不可关闭危急告警、修改规则或发布模型。',
    modules: [
      { name: '我的任务', value: store.currentTask.id, desc: '继续处理当前节点', page: 'tasks' },
      { name: '我的工单', value: store.workorderStatus, desc: '查看移动端处理要求', page: 'mobile' },
      { name: '待重拍素材', value: `${store.dashboard.invalid} 份`, desc: '优先补拍低质素材', page: 'material' }
    ]
  },
  班组长: {
    focus: '班组任务概览、待审批事项、班组告警',
    boundary: '可复核 AI 结果、确认普通/严重缺陷并派发普通工单；危急关闭和规则变更需主管。',
    modules: [
      { name: '班组任务', value: `${store.tasks.filter((task) => task.team === store.currentTask.team).length} 个`, desc: '按风险优先调度', page: 'tasks' },
      { name: '待审批事项', value: '2 项', desc: '严重缺陷定级与延期申请', page: 'review' },
      { name: '班组告警', value: `${actionableAlerts.value.length} 条`, desc: '仅展示未交办/未闭环高危', page: 'alerts' }
    ]
  },
  运维主管: {
    focus: '全局指标、风险预警、运营数据',
    boundary: '可创建全范围全优先级任务，审批严重/危急动作，验收驳回和规则启停均需审计留痕。',
    modules: [
      { name: '全局指标', value: `${store.dashboard.sorties} 架次`, desc: '查看巡检量与成本 ROI', page: 'cockpit' },
      { name: '风险预警', value: `${criticalAlertCount.value} 高危`, desc: '按优先级处置告警', page: 'alerts' },
      { name: '运营报表', value: '日报已生成', desc: '导出绩效与成本报表', page: 'reports' }
    ]
  },
  AI管理员: {
    focus: '模型状态、样本回流、规则版本、系统稳定性',
    boundary: '可管理模型灰度、样本入库和规则版本；不可代替业务角色完成缺陷闭环。',
    modules: [
      { name: '模型状态', value: '准入阻断', desc: '当前候选模型未达到发布门槛', page: 'governance' },
      { name: '样本回流', value: `${store.taskDataSnapshot.samples} 条`, desc: '查看候选样本池', page: 'knowledge' },
      { name: '系统稳定性', value: '98.6%', desc: '边缘与推理服务状态', page: 'fallback' }
    ]
  }
}

const quickActions = [
  { name: '创建巡检任务', desc: '进入任务工作台创建', page: 'tasks', audit: '控制台快捷创建巡检任务' },
  { name: '查看告警中心', desc: '高危优先处置', page: 'alerts', audit: '控制台快捷查看告警中心' },
  { name: '导出运营报表', desc: '日报 / 周报 / 月报', page: 'reports', audit: '控制台快捷导出运营报表' },
  { name: '进入规则配置', desc: 'SLA / 门禁 / 阈值', page: 'rules', audit: '控制台快捷进入规则配置' }
]

const slaOverdue = computed(() => store.currentTask.risk === '危急' && store.workflowStep < 5)
const slaCountdown = computed(() => {
  if (slaOverdue.value) return '已超时 12m'
  if (store.currentTask.risk === '严重') return '剩余 18h42m'
  return '剩余 6d08h'
})

const metrics = computed(() => [
  {
    key: 'sorties',
    domain: '任务域',
    title: '今日架次',
    value: `${store.dashboard.sorties} 架次`,
    note: '含补飞 1 架次',
    details: ['待规划 1', '执行中 2', '已归档 5'],
    progress: `${Math.min(100, Math.round((store.dashboard.sorties / 10) * 100))}%`,
    barType: 'positive',
    tone: 'blue',
    page: 'tasks',
    target: '巡检任务工作台',
    audit: '点击今日架次进入巡检任务工作台'
  },
  {
    key: 'materials',
    domain: '素材域',
    title: '素材队列',
    value: `${store.dashboard.materialCount} 份`,
    note: `待处理 ${store.dashboard.invalid} 份｜异常/待重拍 4 份`,
    details: ['质检队列', '待重拍', '可用率同步驾驶舱'],
    progress: `${Math.max(12, Math.round(((store.dashboard.materialCount - store.dashboard.invalid) / Math.max(1, store.dashboard.materialCount)) * 100))}%`,
    barType: 'positive',
    tone: 'green',
    page: 'material',
    target: '素材管理',
    audit: '点击素材队列进入素材质检队列'
  },
  {
    key: 'alerts',
    domain: '风险域',
    title: '未处理告警',
    value: `${actionableAlerts.value.length} 条`,
    note: `危急 ${actionableAlerts.value.filter((item) => item.level === '危急').length} / 严重 ${actionableAlerts.value.filter((item) => item.level === '严重').length}`,
    details: ['高危自动标红', 'SLA同源', '优先级降序'],
    segments: { critical: '35%', serious: '35%', normal: '30%' },
    barType: 'risk',
    tone: 'red',
    page: 'alerts',
    target: '统一告警中心',
    audit: '点击未处理告警进入统一告警中心'
  },
  {
    key: 'cost',
    domain: '成本域',
    title: '预估作业成本',
    value: `¥${store.dashboard.cost}`,
    note: `预算占比 ${Math.round((store.dashboard.cost / budget) * 100)}%`,
    details: ['单架次成本', '单位杆塔成本', 'ROI拆解'],
    progress: `${Math.min(100, Math.round((store.dashboard.cost / budget) * 100))}%`,
    barType: 'budget',
    tone: 'yellow',
    page: 'cockpit',
    target: '运营数据驾驶舱',
    audit: '点击预估成本进入运营驾驶舱'
  }
])

const roleHome = computed(() => rolesHome[store.role] || rolesHome.班组长)

const redlineRuleStates = computed(() => {
  const materialRisk = buildMaterialRisks()[0]
  const criticalNeedsFlow = ['危急', '严重'].includes(store.defectLevel) && !store.workorderCreated && store.workflowStep >= 3
  const reportGateBlocked = Boolean(materialRisk && store.workflowStep >= 4 && !store.reportPublished)
  const modelFallbackActive = Boolean(store.modelPaused || actionableAlerts.value.some((alert) => /模型|熔断|回滚/.test(`${alert.source || ''}${alert.title || ''}`)))
  return [
    {
      name: '危急/严重缺陷不得直接关闭',
      desc: '需主管确认、工单派发和审计留痕',
      statusText: criticalNeedsFlow ? `${store.currentTask.id} ${store.defectLevel}缺陷尚未派发工单，已转为实时待办` : '当前未命中：缺陷未到危急/严重待派单状态，作为规则约束保留',
      triggered: criticalNeedsFlow,
      page: criticalNeedsFlow ? 'review' : 'rules',
      audit: criticalNeedsFlow ? '处置缺陷红线实时待办' : '查看危急缺陷关闭红线'
    },
    {
      name: '素材质检未通过不得发布报告',
      desc: '报告门禁必须等待低质素材补拍或说明',
      statusText: reportGateBlocked ? `${materialRisk.title}，报告发布被门禁拦截` : '当前未命中：素材风险未阻断报告发布，作为规则约束保留',
      triggered: reportGateBlocked,
      page: reportGateBlocked ? 'material' : 'rules',
      audit: reportGateBlocked ? '处置素材质检红线实时待办' : '查看素材质检红线'
    },
    {
      name: '模型熔断不得绕过人工复核',
      desc: '灰度异常自动回滚并进入异常降级预案',
      statusText: modelFallbackActive ? '模型处于降级/回滚链路，需AI管理员复核策略并沉淀样本' : '当前未命中：模型服务正常，作为规则约束保留',
      triggered: modelFallbackActive,
      page: modelFallbackActive ? 'fallback' : 'rules',
      audit: modelFallbackActive ? '处置模型熔断红线实时待办' : '查看模型熔断红线'
    }
  ]
})

const riskRefreshAt = computed(() => store.liveAt || '实时同步中')

function parseMinute(value) {
  const hit = String(value || '').match(/(\d+)/)
  return hit ? Number(hit[1]) : 0
}

function rollingMinutes(base = 0, speed = 1) {
  return Math.max(0, base + Math.floor(store.liveTick / Math.max(1, speed)))
}

function riskTone(level) {
  if (['危急', '严重'].includes(level)) return 'danger'
  if (['离线', '模型', '素材', '超时', '异常'].includes(level)) return 'warning'
  return 'normal'
}

function riskWeight(level) {
  const map = { 危急: 500, 严重: 420, 离线: 360, 模型: 320, 素材: 280, 超时: 260, 一般: 120 }
  return map[level] || 100
}

function alertPage(alert) {
  if (alert.id === 'AL-DATA-001') return 'console'
  if (/边缘/.test(alert.source || alert.title)) return 'edge'
  if (/素材/.test(alert.source || alert.title)) return 'material'
  if (/AI复核|缺陷/.test(alert.source || alert.title)) return 'review'
  return 'alerts'
}

function alertToRisk(alert) {
  const minutes = rollingMinutes(parseMinute(alert.response), alert.timeout ? 1 : 6)
  const level = alert.level || '一般'
  return {
    id: `alert:${alert.id}`,
    level,
    title: alert.title,
    desc: `${alert.id} ${alert.status}｜负责人 ${alert.owner || '未分配'}｜响应 ${minutes} 分钟${alert.timeout ? '｜SLA已触发升级' : ''}`,
    page: alertPage(alert),
    action: alert.id === 'AL-DATA-001' ? 'serial-detail' : 'open-page',
    audit: `处理实时风险待办：${alert.id}`,
    tone: riskTone(level),
    status: alert.status || '待处理',
    source: `统一告警中心 / ${alert.source || '告警'}`,
    updatedText: `随告警状态实时更新 ${riskRefreshAt.value}`,
    weight: riskWeight(level) + (alert.timeout ? 40 : 0) + minutes / 10
  }
}

function buildTaskSlaRisks() {
  return store.tasks
    .filter((task) => isActionableTask(task))
    .map((task) => {
      const minutes = rollingMinutes(task.risk === '危急' ? 12 : 78, task.risk === '危急' ? 1 : 4)
      const level = task.risk === '危急' ? '危急' : '严重'
      return {
        id: `task-sla:${task.id}`,
        level,
        title: `${task.id} ${task.status || '处理中'} SLA待跟进`,
        desc: `${task.line}${task.range}｜${task.team}｜${task.sla || '按规则闭环'}｜已等待 ${minutes} 分钟`,
        page: 'tasks',
        audit: `查看${task.id}任务SLA待办`,
        tone: riskTone(level),
        status: task.status || '处理中',
        source: '巡检任务工作台 / SLA规则',
        updatedText: `随任务状态实时更新 ${riskRefreshAt.value}`,
        weight: riskWeight(level) + minutes / 12
      }
    })
}

function buildMaterialRisks() {
  if (isTerminalRiskStatus(store.currentTask?.workorderStatus) || isTerminalRiskStatus(store.currentTask?.status)) return []
  const invalidItems = store.materialQueue.filter((item) => {
    const text = `${item.qc || ''}${item.action || ''}${item.status || ''}${item.handlingStatus || ''}`
    return !/通过/.test(item.qc || '') && !/已处理|已闭环|已派单|已生成工单|已归档|已恢复/.test(text)
  })
  if (!invalidItems.length) return []
  const retake = invalidItems.filter((item) => /重拍|曝光|异常|待质检|抽帧/.test(`${item.qc || ''}${item.action || ''}`)).length
  return [{
    id: 'material:qc-queue',
    level: retake >= 3 ? '严重' : '素材',
    title: `素材质检队列 ${invalidItems.length} 份待处理`,
    desc: `异常/待重拍 ${retake} 份｜当前任务 ${store.currentTask.id}｜低质素材处理后该待办自动减少`,
    page: 'material',
    audit: '处理实时素材质检待办',
    tone: retake >= 3 ? 'danger' : 'warning',
    status: '待处理',
    source: '素材管理 / 质检队列',
    updatedText: `随上传、质检、删除实时更新 ${riskRefreshAt.value}`,
    weight: 260 + retake * 20 + invalidItems.length
  }]
}

function buildModelRisks() {
  const risks = []
  if (store.modelPaused) {
    risks.push({
      id: 'model:fallback',
      level: '模型',
      title: '模型推理服务已进入降级',
      desc: '灰度模型已暂停，当前切回稳定版；需 AI 管理员确认回滚与样本回流。',
      page: 'fallback',
      audit: '查看模型降级实时待办',
      tone: 'warning',
      status: '降级中',
      source: '模型治理 / 异常降级中心',
      updatedText: `随模型灰度状态实时更新 ${riskRefreshAt.value}`,
      weight: 330
    })
  }
  const pendingSamples = store.currentTask.samples?.filter((item) => ['待审核', '待标注', '已标注'].includes(item.status)).length || 0
  if (pendingSamples >= 2) {
    risks.push({
      id: 'model:samples',
      level: '模型',
      title: `样本回流 ${pendingSamples} 条待治理`,
      desc: `${store.currentTask.id} 复核样本待审核/入训练集，影响模型迭代闭环。`,
      page: 'knowledge',
      audit: '处理实时样本回流待办',
      tone: 'warning',
      status: '待治理',
      source: '缺陷知识库 / 模型治理',
      updatedText: `随样本状态实时更新 ${riskRefreshAt.value}`,
      weight: 210 + pendingSamples * 8
    })
  }
  return risks
}

function buildEdgeRisks() {
  const edgeAlerts = store.alerts.filter((alert) => /边缘/.test(`${alert.source || ''}${alert.title || ''}`))
  if (edgeAlerts.some(isActionableAlert)) return []
  if (edgeAlerts.some((alert) => isTerminalRiskStatus(alert.status))) return []
  if (!store.edgeFallback) return []
  return [{
    id: 'edge:fallback',
    level: '离线',
    title: '边缘节点已启用补传预案',
    desc: `E-03 离线补传中｜已持续 ${rollingMinutes(36, 1)} 分钟｜素材回传后自动关闭。`,
    page: 'edge',
    audit: '处理实时边缘节点待办',
    tone: 'warning',
    status: '处理中',
    source: '边缘节点管理 / 异常降级中心',
    updatedText: `随节点在线率实时更新 ${riskRefreshAt.value}`,
    weight: 350
  }]
}

function buildRedlineRisks() {
  return redlineRuleStates.value
    .filter((rule) => rule.triggered)
    .map((rule) => ({
      id: `redline:${rule.name}`,
      level: '红线',
      title: rule.name,
      desc: rule.statusText,
      page: rule.page,
      audit: rule.audit,
      tone: 'danger',
      status: '待处置',
      source: 'AI规则配置中心 / 安全红线',
      updatedText: `随任务、素材、模型状态实时更新 ${riskRefreshAt.value}`,
      weight: 510
    }))
}

const todayRisks = computed(() => {
  const pool = [
    ...actionableAlerts.value.map(alertToRisk),
    ...buildTaskSlaRisks(),
    ...buildMaterialRisks(),
    ...buildRedlineRisks(),
    ...buildEdgeRisks(),
    ...buildModelRisks()
  ]

  if (hasActiveSerialIncident.value) {
    pool.unshift({
      id: `serial:${serialIncident.value.id}`,
      level: serialIncident.value.level,
      title: serialIncident.value.title,
      desc: `${serialIncident.value.pair}｜${serialIncident.value.summary}`,
      page: 'console',
      action: 'serial-detail',
      audit: '从今日运行重点查看任务串单详情',
      tone: 'danger',
      status: serialIncident.value.status,
      source: '任务数据边界 / 数据隔离校验',
      updatedText: `随隔离校验实时更新 ${riskRefreshAt.value}`,
      weight: 520
    })
  }

  const deduped = new Map()
  pool.forEach((risk) => {
    const previous = deduped.get(risk.id)
    if (!previous || previous.weight < risk.weight) deduped.set(risk.id, risk)
  })
  return Array.from(deduped.values())
    .filter((risk) => isActiveRiskStatus(risk.status))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 6)
})

const serviceHealth = computed(() => [
  { name: '核心服务状态', value: '正常', desc: '任务、告警、工单接口健康检查通过', tone: 'healthy', page: 'fallback', audit: '查看核心服务健康状态' },
  { name: '模型推理服务', value: store.modelPaused ? '降级中' : '正常', desc: store.modelPaused ? '候选模型暂停，保持稳定版本' : '候选模型未通过准入，未进入灰度', tone: store.modelPaused ? 'danger' : 'healthy', page: 'governance', audit: '查看模型推理服务状态' },
  { name: '边缘节点在线率', value: '87.5%', desc: 'E-03 离线，触发补传预案', tone: 'warning', page: 'edge', audit: '查看边缘节点在线率' }
])

const capabilityDetails = computed(() => openCapabilities.map((cap) => ({
  ...cap,
  method: cap.name === 'AI复核SDK' ? 'SDK / POST' : 'POST / GET',
  mapping: `${cap.desc}｜对应内部模块：${moduleName(routeMap[cap.name])}`,
  params: cap.name === '巡检任务API' ? 'taskId、line、towerRange、priority、rollbackReason、archiveFlag' : cap.name === 'AI复核SDK' ? 'materialId、bbox、modelVersion、confidence、defectLevel' : cap.name === '低代码规则' ? 'ruleId、scene、threshold、slaLevel、effectiveRange' : 'reportType、timeRange、team、dimension、watermark',
  response: cap.name === '报表导出' ? '{ exportId, status, downloadUrl, auditId }' : '{ code, data, auditId, ruleVersion }',
  limit: cap.name === 'AI复核SDK' ? '100 QPS，模型降级时自动返回fallbackReason' : '按账号角色限流，关键操作需二次确认或审批',
  audit: '任务创建、缺陷定级、规则修改、导出下载均自动写入安全审计日志。'
})))
activeCapability.value = activeCapability.value || capabilityDetails.value[0]

const notices = [
  { type: '运行', title: '模型准入门禁运行正常', desc: '数据版本、实验Run、模型Hash与部署环境执行统一校验。', page: 'aicenter', audit: '查看模型准入状态', tone: 'green' },
  { type: '规则', title: 'R-SLA-004 严重缺陷 24 小时闭环', desc: '规则配置中心已同步告警中心、任务工作台和移动工单。', page: 'rules', audit: '查看SLA规则变更', tone: 'yellow' },
  { type: '安全', title: '导出与清除草稿纳入高危操作治理', desc: '所有导出、删除、清除动作必须二次确认并保留审计日志。', page: 'audit', audit: '查看安全通知', tone: 'red' }
]

const isolationMessage = computed(() => {
  if (serialIncident.value) return `${serialIncident.value.pair} 触发串单预警：${serialIncident.value.summary}`
  if (isolationChecked.value) return '已校验航线、素材、复核、工单、样本 5 类数据，任务间完全独立，无交叉污染。'
  return '待校验：点击后对比任务级航线包、素材队列、复核结论、工单状态与样本池。'
})

const verifyResultClass = computed(() => ({
  pass: isolationChecked.value && !serialIncident.value,
  danger: Boolean(serialIncident.value),
  pending: !isolationChecked.value && !serialIncident.value
}))

const severityMatrix = [
  { name: '轻度', desc: '仅 uiState 临时状态混淆，不影响任务业务核心数据。' },
  { name: '中度', desc: '航线/素材等业务数据混淆，但任务未归档、未进入正式证据链。' },
  { name: '重度', desc: '归档数据污染，涉及正式报告、工单或监管留存。' }
]

const dispositionPlans = [
  { key: 'light', level: '轻度', name: '一键重置临时状态', desc: '仅清除选中态、展开态、临时编辑项，不触碰 business 核心业务数据；修复后自动重跑校验并闭环告警。', audit: '普通操作审计，班组长及以上可执行。', action: '重置 uiState', tone: 'green' },
  { key: 'medium', level: '中度', name: '自动拆分数据归位', desc: '按航点绑定、素材 GPS、任务编号标记拆分数据，执行前生成当前数据快照备份。', audit: '高危操作审计，运维主管二次确认并填写原因。', action: '拆分归位', tone: 'yellow' },
  { key: 'heavy', level: '重度', name: '回退至持久化稳定版本', desc: '从本地持久化白名单最近备份点恢复到串单前稳定状态，回滚记录同步异常降级中心。', audit: 'AI管理员提交 + 运维主管确认，安全审计员只读追踪。', action: '发起双审回退', tone: 'red' }
]

const recommendedPlan = computed(() => dispositionPlans.find((plan) => plan.level === serialIncident.value?.severity) || dispositionPlans[1])

const serialFixCards = computed(() => {
  if (!serialIncident.value) return []
  const routeImpact = serialIncident.value.impact.find((item) => item.dimension === '航点数据')
  const materialImpact = serialIncident.value.impact.find((item) => item.dimension === '素材数据')
  const workorderImpact = serialIncident.value.impact.find((item) => item.dimension === '工单数据')
  return [
    { title: '定位任务对', value: serialIncident.value.pair, desc: '已冻结当前串单事件，避免继续扩散到报告、工单和样本池。', page: 'tasks', action: '查看任务工作台', audit: '快速定位串单任务对' },
    { title: '定位污染维度', value: `${routeImpact?.result || '航点无异常'} / ${materialImpact?.result || '素材无异常'}`, desc: `${routeImpact?.desc || '-'}；${materialImpact?.desc || '-'}`, page: 'material', action: '素材血缘对比', audit: '快速定位串单素材血缘' },
    { title: '定位触发动作', value: serialIncident.value.auditTrail[1]?.action || '批量操作跨任务污染', desc: serialIncident.value.auditTrail[1]?.reason || '批量操作命中跨任务数据，触发隔离规则。', page: 'audit', action: '查看审计', audit: '快速定位串单触发动作' },
    { title: '推荐修复方案', value: recommendedPlan.value.name, desc: workorderImpact?.count ? '涉及工单或证据链，建议走双审回退。' : '未进入正式证据链，建议由运维主管执行拆分归位并自动复检闭环。', page: 'fallback', action: '查看预案', audit: '快速查看串单推荐预案' }
  ]
})

const serialFixRunbook = computed(() => [
  { no: '01', name: '冻结污染态', desc: hasActiveSerialIncident.value ? '已冻结当前串单事件，禁止继续批量扩散。' : '暂无活跃串单事件。', tone: hasActiveSerialIncident.value ? 'done' : 'muted' },
  { no: '02', name: '定位任务对与血缘', desc: serialIncident.value ? `${serialIncident.value.pair} 已完成航点、素材、复核、工单四维定位。` : '等待校验结果。', tone: serialIncident.value ? 'done' : 'muted' },
  { no: '03', name: '按权限执行处置', desc: `推荐 ${recommendedPlan.value.name}；${canRequestDisposition.value ? '当前角色可执行。' : dispositionBlockedReason.value}`, tone: canRequestDisposition.value ? 'current' : 'blocked' },
  { no: '04', name: '复检与告警闭环', desc: disposalState.value.status === '已闭环' ? disposalState.value.lastAction : '处置后自动重跑校验，关闭 AL-DATA-001 并沉淀规则。', tone: disposalState.value.status === '已闭环' ? 'done' : 'muted' }
])

const canRequestDisposition = computed(() => {
  if (!hasActiveSerialIncident.value) return false
  if (serialIncident.value.severity === '轻度') return ['班组长', '运维主管', 'AI管理员'].includes(store.role)
  return store.role === '运维主管'
})

const dispositionBlockedReason = computed(() => {
  if (!serialIncident.value) return '暂无串单预警'
  if (serialIncident.value.severity === '轻度') return '需班组长及以上权限'
  return '需运维主管权限'
})

function go(page, reason = '控制台联动跳转') {
  store.auditLog('控制台联动跳转', '平台控制台', '-', moduleName(page), reason)
  router.push({ name: page })
}

function goCurrentNode() {
  go(currentWorkflow.value.page || 'tasks', `处理当前节点：${currentWorkflow.value.name}`)
}

function jumpWorkflow(step, index) {
  if (index > store.workflowStep) return
  go(step.page || 'tasks', `从控制台主链路跳转到${step.name}`)
}

function refreshTodayRisks() {
  store.tick()
  syncResolvedRiskStates({ silent: true })
  store.auditLog('刷新实时风险待办', '平台控制台', '-', `${todayRisks.value.length}项`, '从告警、任务、素材、边缘、模型共享状态重新聚合今日待办，并自动剔除已派单、已作废、已闭环项')
  store.notify(`已刷新实时风险待办：${todayRisks.value.length} 项待处置`)
}

function syncResolvedRiskStates(options = {}) {
  const { silent = false } = options
  let closedAlerts = 0
  let normalizedTasks = 0

  store.alerts.forEach((alert) => {
    if (['已闭环', '已关闭', '误报'].includes(alert.status)) return
    if (isTerminalRiskStatus(alert.status)) {
      const oldStatus = alert.status
      alert.status = '已闭环'
      alert.timeout = false
      alert.response = alert.response || '已处置'
      alert.closedAt = new Date().toLocaleString('zh-CN')
      alert.closeReason = `控制台实时同步：${oldStatus} 已视为处置完成，移出今日待办`
      closedAlerts += 1
    }
  })

  store.tasks.forEach((task) => {
    if (isTerminalRiskStatus(task.status) || isTerminalRiskStatus(task.workorderStatus)) {
      task.slaFollowupClosed = true
      task.slaFollowupClosedAt = new Date().toLocaleString('zh-CN')
      normalizedTasks += 1
    }
  })

  if (closedAlerts || normalizedTasks) {
    persistCurrentStore(`已同步${closedAlerts}条告警和${normalizedTasks}个任务的处置闭环状态`)
    store.auditLog('同步已处理风险状态', '平台控制台', '待办池', '已实时剔除', `告警${closedAlerts}条，任务${normalizedTasks}个；已派单/已作废不再进入今日待处置重点`)
  }

  if (!silent) {
    store.tick()
    store.notify(closedAlerts || normalizedTasks ? `已同步：${closedAlerts}条告警、${normalizedTasks}个任务移出待办` : '已同步：暂无已处理但未移出的待办')
  }
}

function handleRiskClick(risk) {
  if (risk.action === 'serial-detail') {
    openSerialDetail()
    store.auditLog('查看运行风险详情', '平台控制台', '-', '任务串单详情', risk.audit)
    return
  }
  go(risk.page, risk.audit)
}

function openSerialDetail() {
  if (!serialIncident.value) return
  incidentDrawerOpen.value = true
}

function openDispositionPanel() {
  if (!hasActiveSerialIncident.value || !canRequestDisposition.value) {
    store.notify(dispositionBlockedReason.value, 'warn')
    return
  }
  dispositionDrawerOpen.value = true
}

function closeSerialPanels() {
  incidentDrawerOpen.value = false
}

function closeDispositionPanel() {
  dispositionDrawerOpen.value = false
}

function closeQuickFixPanel() {
  quickFixDrawerOpen.value = false
}

function openSerialFixCenter() {
  isolationChecked.value = true
  if (!hasActiveSerialIncident.value) {
    const detected = detectSerialIncidentFromTasks()
    if (detected) activateSerialIncident(detected)
  }
  if (!hasActiveSerialIncident.value) {
    setIsolationPass()
    store.notify('快速定位完成：未发现航点、素材、复核、工单串单，任务隔离校验通过。')
    return
  }
  quickFixDrawerOpen.value = true
  store.auditLog('打开串单处理中心', '平台控制台', '-', serialIncident.value.id, '快速定位任务对、污染维度、触发操作与推荐处置方案')
}

function hasScopedIsolation(leftTask, rightTask, leftItem, rightItem) {
  const leftScope = leftItem?.dataScopeId || leftTask?.dataScopeId
  const rightScope = rightItem?.dataScopeId || rightTask?.dataScopeId
  return Boolean(leftScope && rightScope && leftScope !== rightScope)
}

function sameWaypointReference(leftTask, rightTask, leftPoint, rightPoint) {
  if (hasScopedIsolation(leftTask, rightTask, leftPoint, rightPoint)) return false
  return leftPoint.id === rightPoint.id || Boolean(leftPoint.tower && rightPoint.tower && leftPoint.tower === rightPoint.tower)
}

function sameMaterialReference(leftTask, rightTask, leftMaterial, rightMaterial) {
  if (hasScopedIsolation(leftTask, rightTask, leftMaterial, rightMaterial)) return false
  return leftMaterial.name === rightMaterial.name || Boolean(leftMaterial.waypoint && rightMaterial.waypoint && leftMaterial.waypoint === rightMaterial.waypoint && leftMaterial.type === rightMaterial.type)
}

function scopedWorkorderNo(task) {
  return task.business?.workorder?.no || task.workorderNo
}

function detectSerialIncidentFromTasks() {
  const tasks = store.tasks || []
  for (let i = 0; i < tasks.length; i += 1) {
    for (let j = i + 1; j < tasks.length; j += 1) {
      const left = tasks[i]
      const right = tasks[j]
      const routeOverlap = (left.routeWaypoints || [])
        .filter((x) => (right.routeWaypoints || []).some((y) => sameWaypointReference(left, right, x, y)))
        .map((x) => x.sourceWaypointId || x.id)
      const materialOverlap = (left.materialQueue || [])
        .filter((x) => (right.materialQueue || []).some((y) => sameMaterialReference(left, right, x, y)))
        .map((x) => x.sourceName || x.name)
      const leftWorkorder = scopedWorkorderNo(left)
      const rightWorkorder = scopedWorkorderNo(right)
      const workorderOverlap = leftWorkorder && rightWorkorder && leftWorkorder === rightWorkorder && !(left.dataScopeId && right.dataScopeId && left.dataScopeId !== right.dataScopeId) ? [leftWorkorder] : []
      if (routeOverlap.length || materialOverlap.length || workorderOverlap.length) {
        const severity = workorderOverlap.length ? '重度' : '中度'
        return buildSerialIncident({ left, right, routeOverlap, materialOverlap, workorderOverlap, source: '实时隔离校验', severity })
      }
    }
  }
  return null
}

function buildSerialIncident({ left, right, routeOverlap, materialOverlap, workorderOverlap, source, severity }) {
  const taskA = left?.id || store.tasks?.[0]?.id || 'PI-20260626-003'
  const taskB = right?.id || store.tasks?.[1]?.id || 'PI-20260626-004'
  const routeItems = routeOverlap?.length ? routeOverlap.slice(0, 3) : ['WP-30A', 'WP-31', 'WP-31-RET']
  const materialItems = materialOverlap?.length ? materialOverlap.slice(0, 2) : ['IMG_4821.jpg', 'IMG_4836.jpg']
  const workorderItems = workorderOverlap?.length ? workorderOverlap : []
  return {
    id: 'INC-DATA-20260626-001',
    alertId: 'AL-DATA-001',
    title: '数据异常 - 任务串单',
    level: '严重',
    type: '数据异常',
    pair: `${taskA} 与 ${taskB}`,
    severity: severity || '中度',
    status: '待处置',
    source,
    sla: 'R-SLA-004｜24 小时闭环',
    fallback: '异常降级中心｜数据异常｜回退至持久化版本',
    summary: `航点重叠 ${routeItems.length} 个，素材重叠 ${materialItems.length} 张，复核数据无串单，工单数据${workorderItems.length ? '存在重叠' : '无串单'}`,
    impact: [
      {
        dimension: '航点数据',
        count: routeItems.length,
        result: `重叠航点 ${routeItems.length} 个`,
        desc: routeItems.join(' / '),
        traces: [
          { label: `${taskA} 航线`, page: 'route', audit: `查看${taskA}串单航点` },
          { label: `${taskB} 航线`, page: 'route', audit: `查看${taskB}串单航点` }
        ]
      },
      {
        dimension: '素材数据',
        count: materialItems.length,
        result: `重叠素材 ${materialItems.length} 张`,
        desc: materialItems.join(' / '),
        traces: [
          { label: '素材对比', page: 'material', audit: '查看串单素材差异' },
          { label: 'GPS/水印血缘', page: 'material', audit: '查看素材GPS与水印血缘' }
        ]
      },
      {
        dimension: '复核数据',
        count: 0,
        result: '无串单',
        desc: 'AI 复核结论与人工定级仍按任务独立保存。',
        traces: [{ label: '复核工作台', page: 'review', audit: '查看复核数据独立性' }]
      },
      {
        dimension: '工单数据',
        count: workorderItems.length,
        result: workorderItems.length ? `重叠工单 ${workorderItems.length} 个` : '无串单',
        desc: workorderItems.length ? workorderItems.join(' / ') : '移动工单编号、处理状态与电子签名未交叉。',
        traces: [{ label: '移动工单', page: 'mobile', audit: '查看工单数据独立性' }]
      }
    ],
    auditTrail: [
      { time: '10:18:21', operator: '系统', action: '任务切换校验', reason: '切换任务时检测到 uiState 与 business 数据存在交叉引用。' },
      { time: '10:19:03', operator: '当前用户', action: '批量选择素材', reason: '素材队列批量操作命中跨任务素材，触发隔离规则。' },
      { time: '10:20:11', operator: '系统', action: '生成串单预警', reason: '按 R-DATA-ISO-002 判定为严重数据异常，并关联 24 小时 SLA。' }
    ]
  }
}

function activateSerialIncident(incident) {
  serialIncident.value = incident
  disposalState.value = { status: '待处置', lastAction: '' }
  upsertSerialAlert(incident)
  store.auditLog('触发任务串单预警', '平台控制台', '隔离校验', incident.level, `${incident.pair}｜${incident.summary}`)
  store.auditLog('匹配异常降级预案', '异常降级中心', '-', '数据异常兜底预案', '推荐回退至持久化稳定版本，按三级降级梯队处置')
  store.notify(`严重｜数据异常：${incident.title} 已同步告警中心与异常降级中心`, 'warn')
}

function upsertSerialAlert(incident) {
  const existed = store.alerts.find((item) => item.id === incident.alertId)
  const payload = {
    id: incident.alertId,
    level: incident.level,
    source: '任务数据隔离',
    title: incident.title,
    status: '待处理',
    owner: '运维主管',
    response: '0m',
    timeout: false,
    sla: incident.sla,
    linkedTask: incident.pair
  }
  if (existed) Object.assign(existed, payload)
  else store.alerts.unshift(payload)
}

function cloneData(value) {
  return JSON.parse(JSON.stringify(value || null))
}

function taskScopeId(task) {
  return `scope:${task.id}`
}

function safeArray(value) {
  return Array.isArray(value) ? value : []
}

function sourceLabel(value, fallback) {
  return value || fallback || `DATA-${Date.now()}`
}

function normalizeTaskBusiness(task) {
  task.business = task.business || {}
  task.business.waypoints = safeArray(task.business.waypoints?.length ? task.business.waypoints : task.routeWaypoints)
  task.business.materials = safeArray(task.business.materials?.length ? task.business.materials : task.materialQueue)
  task.business.review = task.business.review || {
    decision: task.reviewDecision || '待复核',
    defectLevel: task.defectLevel || '未定级',
    defectSla: task.defectSla || '待定级',
    gradeHistory: cloneData(task.gradeHistory || []),
    reviewBox: cloneData(task.reviewBox || null),
    samples: cloneData(task.samples || [])
  }
  task.business.report = task.business.report || {
    fixed: Boolean(task.reportFixed),
    published: Boolean(task.reportPublished)
  }
  task.business.workorder = task.business.workorder || {
    created: Boolean(task.workorderCreated),
    status: task.workorderStatus || '待派单',
    closed: Boolean(task.mobileClosed),
    safetyConfirmed: Boolean(task.safetyConfirmed),
    network: task.workorderNetwork || '在线',
    gpsVerified: Boolean(task.onsiteGpsVerified),
    eSignature: task.eSignature || '',
    no: task.workorderNo || `WO-${task.id}-01`,
    assignee: task.workorderAssignee || '未派发',
    logs: cloneData(task.workorderLogs || []),
    photos: cloneData(task.rectificationPhotos || []),
    offlineRecords: cloneData(task.offlineRecords || []),
    offlineConflicts: cloneData(task.offlineConflicts || [])
  }
  task.business.knowledge = task.business.knowledge || {
    action: task.knowledgeAction || '请选择标准、方案、案例或样本动作',
    modelIterationNotes: cloneData(task.modelIterationNotes || [])
  }
}

function repairTaskDataScopes(incident, planKey = 'medium') {
  const beforeSnapshot = cloneData(store.tasks)
  const touchedTaskIds = new Set(String(incident?.pair || '').split(' 与 '))
  const usedWorkorders = new Map()

  store.tasks.forEach((task) => {
    normalizeTaskBusiness(task)
    const scope = taskScopeId(task)
    const shouldRepair = touchedTaskIds.has(task.id) || planKey !== 'light'
    task.dataScopeId = scope
    task.isolationStatus = '已隔离'
    task.lastIsolationRepairAt = new Date().toLocaleString('zh-CN')

    task.business.waypoints = safeArray(task.business.waypoints).map((point, index) => ({
      ...point,
      sourceWaypointId: sourceLabel(point.sourceWaypointId, point.id || `WP-${index + 1}`),
      dataScopeId: scope,
      taskId: task.id,
      packageId: `${task.id}:route`
    }))

    task.business.materials = safeArray(task.business.materials).map((material, index) => ({
      ...material,
      sourceName: sourceLabel(material.sourceName, material.name || `IMG_${index + 1}.jpg`),
      dataScopeId: scope,
      taskId: task.id,
      packageId: `${task.id}:material`,
      waypointRef: material.waypoint || task.business.waypoints[index % Math.max(1, task.business.waypoints.length)]?.id || '-'
    }))

    const workorder = task.business.workorder
    const originalNo = workorder.no || task.workorderNo || `WO-${task.id}-01`
    if (usedWorkorders.has(originalNo) && shouldRepair) {
      workorder.sourceNo = workorder.sourceNo || originalNo
      workorder.no = `WO-${task.id}-ISO-${String(indexOfTask(task) + 1).padStart(2, '0')}`
    }
    usedWorkorders.set(workorder.no || originalNo, task.id)
    workorder.dataScopeId = scope
    workorder.taskId = task.id
    workorder.packageId = `${task.id}:workorder`

    task.routeWaypoints = cloneData(task.business.waypoints)
    task.materialQueue = cloneData(task.business.materials)
    task.workorderNo = workorder.no
    task.workorderStatus = workorder.status
    task.reviewDecision = task.business.review.decision
    task.defectLevel = task.business.review.defectLevel
    task.defectSla = task.business.review.defectSla
    task.gradeHistory = cloneData(task.business.review.gradeHistory || [])
    task.reviewBox = cloneData(task.business.review.reviewBox || task.reviewBox)
    task.samples = cloneData(task.business.review.samples || task.samples || [])
  })

  if (planKey !== 'light') {
    store.tasks.forEach((task) => {
      normalizeTaskBusiness(task)
      task.business.materials = safeArray(task.business.materials).map((material, index) => ({
        ...material,
        isolationFingerprint: `${task.id}:${material.sourceName || material.name}:${material.waypointRef || material.waypoint || index}`
      }))
      task.materialQueue = cloneData(task.business.materials)
    })
  }

  if (store.currentTask?.routeWaypoints?.length && !store.currentTask.routeWaypoints.some((item) => item.id === store.selectedWaypointId)) {
    store.selectedWaypointId = store.currentTask.routeWaypoints[0].id
  }

  return beforeSnapshot
}

function indexOfTask(task) {
  return Math.max(0, store.tasks.findIndex((item) => item.id === task.id))
}

function persistCurrentStore(message = '串单处置结果已保存') {
  const draft = store.exportPersistentDraft()
  window.localStorage.setItem(TASK_DRAFT_STORAGE_KEY, JSON.stringify(draft))
  store.markDraftSaved(draft.savedAt)
  store.auditLog('保存串单修复结果', '本地持久化', '待保存', '已保存', `${message}｜${draft.savedAt}`)
}

function markSerialAlertClosed(incident) {
  const alert = store.alerts.find((item) => item.id === incident.alertId)
  if (alert) {
    alert.status = '已闭环'
    alert.timeout = false
    alert.response = '已处置'
    alert.closedAt = new Date().toLocaleString('zh-CN')
    alert.closeReason = '串单数据已完成任务级归位并复检通过'
  }
}

function setIsolationPass(message = '已校验航线、素材、复核、工单、样本 5 类数据，任务间完全独立，无交叉污染。') {
  isolationChecked.value = true
  store.dataBoundaryCheck = message
  store.auditLog('校验任务数据隔离', '平台控制台', '-', '通过', message)
}

function oneClickResolveSerialIncident() {
  if (!hasActiveSerialIncident.value || !canRequestDisposition.value) {
    store.notify(dispositionBlockedReason.value, 'warn')
    return
  }
  applyDisposition(recommendedPlan.value)
}

function canApplyPlan(plan) {
  if (plan.key === 'light') return ['班组长', '运维主管', 'AI管理员'].includes(store.role)
  if (plan.key === 'medium') return store.role === '运维主管'
  if (plan.key === 'heavy') return store.role === '运维主管'
  return false
}

function planBlockedReason(plan) {
  if (plan.key === 'light') return '需班组长及以上权限'
  if (plan.key === 'medium') return '需运维主管权限'
  return '需AI管理员提交、运维主管二次确认，安全审计员只读追踪'
}

function applyQuickPlan(key) {
  const plan = dispositionPlans.find((item) => item.key === key)
  if (!plan) return
  applyDisposition(plan)
}

function applyDisposition(plan) {
  if (!serialIncident.value || !canApplyPlan(plan)) {
    store.notify(planBlockedReason(plan), 'warn')
    return
  }
  if (plan.key === 'light') {
    repairTaskDataScopes(serialIncident.value, plan.key)
    store.selectedWaypointId = store.routeWaypoints[0]?.id || 'WP-31'
    store.waypointAddMode = false
    store.reviewDrawMode = false
    store.auditLog('一键重置串单临时状态', '平台控制台', 'uiState污染', '已重置', '已同步重建任务数据作用域，仅清除临时态，不触碰业务结论')
    closeIncidentAfterRepair('轻度串单已重置临时状态并重建任务作用域，复检通过并自动闭环告警。', plan.key)
    return
  }
  if (plan.key === 'medium') {
    const reason = window.prompt('中度串单属于高危操作，请填写拆分归位处置原因：', '按航点绑定、素材GPS、水印和任务编号标记自动拆分归位')
    if (!reason) return
    const snapshot = store.exportPersistentDraft()
    store.auditLog('生成串单处置快照备份', '平台控制台', '当前任务数据', `snapshot-${snapshot.savedAt}`, '执行拆分归位前自动生成数据快照')
    repairTaskDataScopes(serialIncident.value, plan.key)
    store.auditLog('自动拆分串单数据归位', '平台控制台', serialIncident.value.pair, '已归位', reason)
    closeIncidentAfterRepair('中度串单已按任务作用域、航点绑定、素材GPS/水印血缘拆分归位，复检通过，告警自动闭环。', plan.key)
    return
  }
  const reason = window.prompt('重度串单需双审，请填写回退申请原因：', '归档/报告证据链疑似污染，申请回退至持久化稳定版本')
  if (!reason) return
  if (!window.confirm('请确认AI管理员与运维主管已完成双人复核。确认后将执行稳定版本回退、重建任务作用域并闭环告警。')) return
  store.auditLog('提交串单双审回退申请', '异常降级中心', '当前版本', '运维主管已确认', reason)
  repairTaskDataScopes(serialIncident.value, plan.key)
  store.auditLog('执行串单稳定版本回退', '异常降级中心', serialIncident.value.id, '已回退', 'AI管理员提交、运维主管确认后生效，安全审计员只读追踪')
  closeIncidentAfterRepair('重度串单已完成双审回退，任务数据恢复到稳定隔离版本并复检通过。', plan.key)
}

function closeIncidentAfterRepair(message, planKey = 'medium') {
  if (!serialIncident.value) return
  const incident = serialIncident.value
  const postCheck = detectSerialIncidentFromTasks()
  if (postCheck) {
    serialIncident.value = postCheck
    disposalState.value = { status: '复检未通过', lastAction: `仍检测到 ${postCheck.pair}｜${postCheck.summary}` }
    store.auditLog('串单修复复检未通过', '平台控制台', incident.id, postCheck.id, disposalState.value.lastAction)
    store.notify('复检未通过：仍存在任务串单，请查看详情继续定位。', 'warn')
    return
  }
  markSerialAlertClosed(incident)
  store.auditLog('闭环任务串单告警', '统一告警中心', '待处理', '已闭环', message)
  store.auditLog('同步异常降级处置记录', '异常降级中心', incident.fallback, '已恢复', `处置方案：${planKey}｜${message}`)
  store.auditLog('更新任务数据隔离规则', 'AI规则配置中心', 'R-DATA-ISO-002', 'v2.17.1', '沉淀切换任务、批量操作、任务作用域隔离校验逻辑，避免同类问题重复发生')
  setIsolationPass('已重建任务级数据作用域并校验航线、素材、复核、工单、样本 5 类数据，任务间完全独立，无交叉污染。')
  persistCurrentStore(message)
  disposalState.value = { status: '已闭环', lastAction: message }
  incidentDrawerOpen.value = false
  dispositionDrawerOpen.value = false
  quickFixDrawerOpen.value = false
  serialIncident.value = null
  store.notify(message)
}

onMounted(() => {
  syncResolvedRiskStates({ silent: true })
})

function changeRole(role) {
  const old = store.role
  store.role = role
  store.auditLog('切换控制台角色首页', '平台控制台', old, role, '按角色权限矩阵刷新首页模块优先级')
  store.notify(`已切换为${role}视图`)
}

function enterScenario(app) {
  store.launchScenario(app.name)
  store.auditLog('切换场景并同步全链路', '平台控制台', '-', app.name, '任务、模型、规则、报表、资产按场景同步切换')
  store.notify(`${app.name} 场景已同步任务、模型、规则、报表与资产数据`)
}

function openCapability(cap) {
  activeCapability.value = cap
  store.openCapability(cap.name)
}

function verifyIsolation() {
  isolationChecked.value = true
  const detected = detectSerialIncidentFromTasks()
  if (detected) {
    activateSerialIncident(detected)
  } else {
    serialIncident.value = null
    if (disposalState.value.status !== '已闭环') disposalState.value = { status: '待处置', lastAction: '' }
    setIsolationPass()
    store.notify('任务隔离校验通过：未发现航点、素材、复核、工单串单。')
  }
}

function injectCrossTaskIncident() {
  if (!window.confirm('该操作将在隔离环境注入跨任务数据污染，用于验证检测、修复和复检链路。是否继续？')) return
  isolationChecked.value = true
  const [left, right] = store.tasks
  if (left && right) {
    normalizeTaskBusiness(left)
    normalizeTaskBusiness(right)
    const leakedPoint = { ...(left.routeWaypoints?.[0] || { id: 'WP-30A', tower: '#30' }), dataScopeId: undefined, taskId: undefined, packageId: 'fault-injection-cross-task' }
    const leakedMaterial = { ...(left.materialQueue?.[0] || { name: 'IMG_4821.jpg', waypoint: leakedPoint.id, type: '可见光' }), dataScopeId: undefined, taskId: undefined, packageId: 'fault-injection-cross-task' }
    right.routeWaypoints = [leakedPoint, ...(right.routeWaypoints || []).slice(1)]
    right.materialQueue = [leakedMaterial, ...(right.materialQueue || []).slice(1)]
    right.business.waypoints = cloneData(right.routeWaypoints)
    right.business.materials = cloneData(right.materialQueue)
  }
  const detected = detectSerialIncidentFromTasks()
  activateSerialIncident(detected || buildSerialIncident({ left, right, source: '串单压力演练', severity: '中度' }))
}

function confirmClearDraft() {
  if (!window.confirm('清除本地草稿属于高危操作，将仅清除当前浏览器草稿，不影响已归档任务。是否继续？')) return
  store.auditLog('清除本地草稿', '平台控制台', store.persistenceSummary.status, '已清除', '二次确认后清除本地草稿缓存')
  clearDraft()
}

function riskClass(risk) {
  if (risk === '危急' || risk === '严重') return 'red'
  if (risk === '一般') return 'yellow'
  return 'green'
}

function stepClass(index) {
  if (index < store.workflowStep) return 'done'
  if (index === store.workflowStep) return 'current'
  return 'locked'
}

function scenarioTone(status) {
  if (status === '运行中') return 'green'
  if (status === '试运行') return 'yellow'
  return 'gray'
}

function canEnterScene(status) {
  if (status === '运行中') return true
  if (status === '试运行') return ['AI管理员', '班组长', '运维主管'].includes(store.role)
  return ['AI管理员', '运维主管'].includes(store.role)
}

function scenePermission(status) {
  if (status === '运行中') return '全员可见，完整功能开放。'
  if (status === '试运行') return '仅 AI 管理员、测试班组和主管可见，普通用户不可进入。'
  return '接入中，仅管理员和主管可配置，业务用户暂不可见。'
}

function sceneModules(reused) {
  const map = {
    航线规划: 'route',
    视觉复核: 'review',
    报告门禁: 'report',
    工单闭环: 'mobile',
    病虫害识别: 'review',
    样本回流: 'knowledge',
    报表导出: 'reports',
    红外热斑识别: 'review',
    边缘推理: 'edge',
    告警中心: 'alerts',
    资产台账: 'assets'
  }
  return reused.split('、').map((name) => ({ name, page: map[name] || 'console' }))
}

function moduleName(page) {
  const names = {
    overview: '产品概览',
    console: '平台控制台',
    cockpit: '运营数据驾驶舱',
    tasks: '巡检任务工作台',
    route: '航线规划',
    material: '素材管理',
    review: 'AI智能复核工作台',
    report: '巡检报告',
    mobile: '移动工单',
    rules: 'AI规则配置中心',
    governance: '模型治理运营',
    edge: '边缘节点管理',
    knowledge: '缺陷知识库',
    fallback: '异常降级中心',
    audit: '权限与安全审计',
    assets: '设备资产台账',
    alerts: '统一告警中心',
    reports: '报表与导出'
  }
  return names[page] || page
}
</script>

<style scoped>
.section-gap { margin-top: 16px; }
.eyebrow { margin: 0 0 4px; color: #2563eb; font-size: 12px; font-weight: 900; letter-spacing: .08em; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.card-head.compact { align-items: center; }
.card-head h3, .card-head h4 { margin: 0; }
.quick-zone { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.5fr); gap: 16px; align-items: stretch; }
.quick-zone h3 { margin: 0 0 6px; font-size: 20px; }
.role-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.chip { border: 1px solid #bfdbfe; background: #fff; color: #2563eb; border-radius: 999px; padding: 8px 12px; font-weight: 900; cursor: pointer; }
.chip.active { background: #2563eb; color: #fff; }
.quick-actions { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.quick-btn, .metric-card, .flow-step, .scenario-item button, .capability-row, .service-grid button, .risk-list button, .redline-list button, .role-module-grid button, .notice-list button { cursor: pointer; font: inherit; }
.quick-btn { border: 1px solid #dbeafe; background: #fff; border-radius: 16px; padding: 14px; text-align: left; }
.quick-btn b, .quick-btn span { display: block; }
.quick-btn b { color: #0f172a; margin-bottom: 6px; }
.quick-btn span { color: #64748b; font-size: 13px; }
.metric-card { display: flex; flex-direction: column; gap: 8px; text-align: left; border: 1px solid #e2e8f0; border-radius: 20px; padding: 18px; background: #fff; box-shadow: 0 10px 24px rgba(15,23,42,.06); }
.metric-card:hover, .quick-btn:hover, .flow-step:not(:disabled):hover { transform: translateY(-1px); box-shadow: 0 14px 28px rgba(15,23,42,.09); }
.metric-card strong { font-size: 34px; line-height: 1; letter-spacing: -.05em; }
.metric-card em, .metric-link { color: #64748b; font-style: normal; font-size: 13px; }
.metric-domain { width: fit-content; border-radius: 999px; padding: 4px 10px; background: #eef2ff; color: #2563eb; font-size: 12px; font-weight: 900; }
.metric-title { font-weight: 900; color: #334155; }
.metric-detail { display: flex; flex-wrap: wrap; gap: 6px; min-height: 28px; }
.metric-detail span { border-radius: 999px; background: #f8fafc; color: #475569; padding: 4px 8px; font-size: 12px; font-weight: 800; }
.metric-card.red { border-left: 5px solid #ef4444; }
.metric-card.green { border-left: 5px solid #22c55e; }
.metric-card.blue { border-left: 5px solid #3b82f6; }
.metric-card.yellow { border-left: 5px solid #f59e0b; }
.metric-bar { height: 12px; background: #eaf0f6; border-radius: 999px; overflow: hidden; display: flex; }
.metric-bar i { display: block; height: 100%; border-radius: 999px; background: #2563eb; }
.metric-bar.positive i { background: #10b981; }
.metric-bar.budget i { background: #f59e0b; }
.metric-bar.risk i { border-radius: 0; }
.metric-bar.risk .critical { background: #dc2626; }
.metric-bar.risk .serious { background: #f97316; }
.metric-bar.risk .normal { background: #facc15; }
.task-console .link-title { border: 0; padding: 0; background: transparent; color: #0f172a; font-size: 22px; font-weight: 900; cursor: pointer; }
.task-console p { margin: 6px 0 0; }
.task-badges { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; }
.mini-flow { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; margin: 16px 0; }
.flow-step { border: 1px solid #dbe4f0; border-radius: 16px; background: #fff; padding: 10px 8px; display: grid; gap: 5px; text-align: center; }
.flow-step span { width: 26px; height: 26px; margin: 0 auto; border-radius: 999px; display: grid; place-items: center; background: #e2e8f0; color: #475569; font-size: 12px; font-weight: 900; }
.flow-step b { font-size: 12px; color: #0f172a; }
.flow-step em { font-style: normal; font-size: 11px; color: #64748b; }
.flow-step.done { background: #f8fafc; }
.flow-step.done span { background: #d1fae5; color: #047857; }
.flow-step.current { border-color: #60a5fa; background: #eff6ff; }
.flow-step.current span { background: #2563eb; color: #fff; }
.flow-step.locked { opacity: .55; cursor: not-allowed; }
.mini-task-data { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.mini-task-data button { border: 1px solid #bbf7d0; background: #fff; color: #047857; border-radius: 999px; padding: 8px 12px; font-weight: 900; cursor: pointer; }
.task-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.redline-list, .risk-list, .scenario-list, .capability-list, .notice-list { display: grid; gap: 10px; }
.redline-list button, .risk-list button, .notice-list button { width: 100%; border: 1px solid #fde68a; background: #fff; border-radius: 16px; padding: 12px; text-align: left; }
.redline-list button b, .redline-list button em { display: block; }
.redline-list button em, .notice-list p { color: #64748b; font-style: normal; margin: 4px 0 0; }
.risk-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; align-items: center; }
.risk-section-title { display: flex; justify-content: space-between; gap: 12px; align-items: center; margin: 12px 0 8px; color: #0f172a; }
.risk-section-title span { color: #64748b; font-size: 12px; }
.risk-list button { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 10px; align-items: flex-start; border-color: #fee2e2; }
.risk-list p { margin: 4px 0 0; }
.risk-list em { display: block; margin-top: 5px; color: #94a3b8; font-style: normal; font-size: 12px; }
.risk-list strong { align-self: center; border-radius: 999px; background: #f1f5f9; color: #475569; padding: 5px 8px; font-size: 12px; white-space: nowrap; }
.risk-level { min-width: 42px; border-radius: 12px; padding: 6px 8px; text-align: center; font-size: 12px; font-weight: 900; }
.risk-level.danger { background: #fee2e2; color: #b91c1c; }
.risk-level.warning { background: #fff7ed; color: #c2410c; }
.risk-level.normal { background: #eaf2ff; color: #2563eb; }
.empty-risk { border: 1px dashed #bbf7d0; background: #f0fdf4; color: #047857; border-radius: 16px; padding: 14px; font-weight: 900; }
.role-boundary { margin-top: 12px; padding: 12px; border-radius: 16px; background: rgba(255,255,255,.72); border: 1px solid #fde68a; }
.role-boundary p { margin: 4px 0 0; }
.scenario-item { border: 1px solid #bfdbfe; background: #fff; border-radius: 18px; padding: 14px; }
.scenario-item > div:first-child, .scenario-bottom { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.scenario-item p { margin: 8px 0; }
.module-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.module-tags button { border: 0; border-radius: 999px; padding: 6px 10px; background: #eaf2ff; color: #2563eb; font-weight: 900; }
.scenario-bottom { margin-top: 12px; color: #64748b; font-size: 13px; }
.capability-card > p, .scenario-card > p { margin-top: 0; }
.capability-row { width: 100%; border: 1px solid #e2e8f0; border-radius: 16px; background: #fff; padding: 12px; display: flex; align-items: center; justify-content: space-between; gap: 12px; text-align: left; }
.capability-row.active { border-color: #60a5fa; background: #eff6ff; }
.capability-row span { display: grid; gap: 4px; }
.capability-row em { color: #64748b; font-style: normal; font-size: 12px; }
.capability-row strong { color: #2563eb; font-size: 12px; }
.api-panel { margin-top: 12px; border: 1px solid #bfdbfe; background: #f8fbff; border-radius: 18px; padding: 14px; }
.api-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.api-grid p { margin: 0; }
.service-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-bottom: 14px; }
.service-grid button { border: 1px solid #bbf7d0; background: #fff; border-radius: 16px; padding: 12px; text-align: left; display: grid; gap: 5px; }
.service-grid button span { font-size: 22px; font-weight: 900; }
.service-grid button em { font-style: normal; color: #64748b; font-size: 12px; }
.service-grid button.healthy span { color: #047857; }
.service-grid button.warning { border-color: #fed7aa; }
.service-grid button.warning span { color: #c2410c; }
.service-grid button.danger { border-color: #fecaca; }
.service-grid button.danger span { color: #b91c1c; }
.local-data { border: 1px solid #bbf7d0; background: rgba(255,255,255,.72); border-radius: 18px; padding: 14px; }
.local-data h4 { margin: 0 0 8px; }
.local-data p { margin: 4px 0; }
.compact-table th, .compact-table td { font-size: 12px; padding: 8px; }
.verify-result { margin-top: 12px; border: 1px dashed #cbd5e1; background: #fff; border-radius: 16px; padding: 12px; color: #475569; font-weight: 800; }
.verify-result.pass { border-color: #86efac; background: #f0fdf4; color: #047857; }
.role-module-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.role-module-grid button { border: 1px solid #e2e8f0; background: #fff; border-radius: 18px; padding: 14px; text-align: left; display: grid; gap: 6px; }
.role-module-grid span { font-size: 22px; font-weight: 900; color: #2563eb; }
.role-module-grid em { font-style: normal; color: #64748b; font-size: 12px; }
.notice-list button b { display: block; margin-top: 6px; }

.boundary-actions { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
.verify-result.danger { border-color: #fecaca; background: #fff1f2; color: #991b1b; }
.verify-result.pending { background: #fff; }
.verify-main { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.verify-main b { flex: 1; min-width: 260px; }
.incident-inline { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
.incident-sync { margin: 10px 0 0; color: #7f1d1d; }
.red-text { color: #b91c1c; font-weight: 900; }
.modal-mask { position: fixed; inset: 0; z-index: 80; display: flex; justify-content: flex-end; background: rgba(15, 23, 42, .42); backdrop-filter: blur(2px); }
.serial-drawer { width: min(860px, calc(100vw - 32px)); height: 100vh; margin: 0; border-radius: 24px 0 0 24px; overflow: auto; box-shadow: -24px 0 60px rgba(15,23,42,.22); }
.dispose-drawer { width: min(760px, calc(100vw - 32px)); }
.drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 14px; }
.drawer-head h3 { margin: 0 0 6px; }
.drawer-head p { margin: 0; color: #64748b; }
.drawer-close { width: 36px; height: 36px; border: 0; border-radius: 999px; background: #f1f5f9; color: #0f172a; font-size: 24px; cursor: pointer; }
.serial-kpis, .drawer-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.drawer-section { border-top: 1px solid #e2e8f0; padding-top: 14px; margin-top: 14px; }
.drawer-section h4 { margin: 0 0 10px; }
.impact-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.impact-grid article, .severity-grid article, .dispose-list article, .closure-box { border: 1px solid #e2e8f0; background: #fff; border-radius: 18px; padding: 14px; }
.impact-grid article.hit { border-color: #fecaca; background: #fff7f7; }
.impact-grid b, .impact-grid strong, .impact-grid p { display: block; }
.impact-grid strong { margin: 5px 0; color: #b91c1c; }
.impact-grid p { margin: 0; color: #64748b; }
.trace-buttons { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.trace-buttons button { border: 0; border-radius: 999px; padding: 6px 10px; background: #eaf2ff; color: #2563eb; font-weight: 900; cursor: pointer; }
.audit-trace-list { display: grid; gap: 8px; }
.audit-trace-list button { border: 1px solid #e2e8f0; background: #fff; border-radius: 16px; padding: 12px; text-align: left; cursor: pointer; }
.audit-trace-list span, .audit-trace-list b, .audit-trace-list em { display: block; }
.audit-trace-list span, .audit-trace-list em { color: #64748b; font-style: normal; font-size: 12px; }
.severity-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.severity-grid article.active { border-color: #ef4444; background: #fff1f2; }
.severity-grid p { margin: 6px 0 0; color: #64748b; }
.dispose-list { display: grid; gap: 10px; }
.dispose-list article { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
.dispose-list article.recommended { border-color: #f97316; background: #fff7ed; }
.dispose-list article b { display: block; margin: 8px 0 4px; }
.dispose-list article p, .dispose-list article em { display: block; margin: 0; color: #64748b; font-style: normal; }
.dispose-list article em { margin-top: 6px; font-size: 12px; }
.closure-box { margin-top: 14px; border-color: #bbf7d0; background: #f0fdf4; }
.closure-box p { margin: 6px 0 0; }
.pill.blue { background: #dbeafe; color: #1d4ed8; }
.btn.green { background: #dcfce7; color: #047857; }
.btn.green:disabled { opacity: .45; cursor: not-allowed; }

.incident-resolved { margin: 10px 0 0; color: #047857; }
.fix-drawer { width: min(900px, calc(100vw - 32px)); }
.fix-status-strip { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.fix-card-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.fix-card-grid article { border: 1px solid #e2e8f0; background: #fff; border-radius: 18px; padding: 14px; display: grid; gap: 6px; }
.fix-card-grid strong { color: #0f172a; font-size: 18px; line-height: 1.2; }
.fix-card-grid p { margin: 0; color: #64748b; font-size: 12px; }
.fix-card-grid button { width: fit-content; border: 0; border-radius: 999px; background: #eaf2ff; color: #2563eb; padding: 6px 10px; font-weight: 900; cursor: pointer; }
.quick-dispose-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.quick-dispose { border: 1px solid #e2e8f0; border-radius: 18px; background: #fff; padding: 14px; text-align: left; cursor: pointer; display: grid; gap: 6px; }
.quick-dispose:disabled { opacity: .5; cursor: not-allowed; }
.quick-dispose b { color: #0f172a; }
.quick-dispose span { color: #64748b; font-size: 12px; }
.quick-dispose.green { border-color: #bbf7d0; background: #f0fdf4; }
.quick-dispose.yellow { border-color: #fed7aa; background: #fff7ed; }
.quick-dispose.red { border-color: #fecaca; background: #fff1f2; }
.fix-runbook { display: grid; gap: 10px; }
.fix-runbook article { border: 1px solid #e2e8f0; background: #fff; border-radius: 18px; padding: 12px; display: flex; gap: 10px; align-items: flex-start; }
.fix-runbook article span { width: 30px; height: 30px; border-radius: 999px; display: grid; place-items: center; background: #e2e8f0; color: #475569; font-weight: 900; font-size: 12px; }
.fix-runbook article.done { border-color: #bbf7d0; background: #f0fdf4; }
.fix-runbook article.done span { background: #16a34a; color: #fff; }
.fix-runbook article.current { border-color: #93c5fd; background: #eff6ff; }
.fix-runbook article.current span { background: #2563eb; color: #fff; }
.fix-runbook article.blocked { border-color: #fecaca; background: #fff1f2; }
.fix-runbook article.blocked span { background: #ef4444; color: #fff; }
.fix-runbook article.muted { opacity: .72; }
.fix-runbook p { margin: 4px 0 0; color: #64748b; }

@media (max-width: 1280px) {
  .quick-zone, .quick-actions, .mini-flow, .service-grid, .role-module-grid, .api-grid, .impact-grid, .severity-grid, .fix-card-grid, .quick-dispose-grid { grid-template-columns: 1fr; }
}
.rule-section-title{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin:14px 0 8px;color:#64748b}.rule-section-title b{color:#0f172a}.rule-section-title span{font-size:13px;line-height:1.5}.live-rules button small{display:block;color:#64748b;margin-top:6px;line-height:1.45}.live-rules button.triggered{border-color:#fecaca;background:#fff7f7}
</style>
