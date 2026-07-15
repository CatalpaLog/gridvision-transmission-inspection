<template>
  <PageHeader title="异常降级中心" desc="从运行态势、降级预案到处置记录，统一管理异常触发、兜底策略、业务影响、恢复预估与审计追溯。">
    <LiveStatus />
  </PageHeader>

  <section class="principle-banner">
    <div>
      <b>安全底线：</b>降级只保障业务连续性，不降低安全标准；所有降级输出强制标注状态，高危环节必须人工兜底，最终责任仍由人工确认。
    </div>
    <span class="pill red">AI 只给建议权</span>
  </section>

  <section class="fallback-tabs">
    <button v-for="tab in tabs" :key="tab" class="btn" :class="{ dark: activeTab === tab }" @click="activeTab = tab">{{ tab }}</button>
  </section>

  <template v-if="activeTab === '运行态势'">
    <section class="status-grid">
      <div class="status-card" :class="activePlans.length ? 'danger' : 'ok'">
        <span>系统整体状态</span>
        <strong>{{ activePlans.length ? '降级运行中' : '正常运行中' }}</strong>
        <p>{{ activePlans.length ? '部分服务进入兜底链路，安全规则仍强制执行' : '核心推理、报告、边缘同步和灰度发布均正常' }}</p>
      </div>
      <div class="status-card" :class="activePlans.length ? 'danger' : 'ok'">
        <span>正在生效降级</span>
        <strong>{{ activePlans.length }} 项</strong>
        <p>{{ activePlans.length ? activePlans.map((item) => item.name).join(' / ') : '暂无生效预案' }}</p>
      </div>
      <div class="status-card warn">
        <span>今日触发次数</span>
        <strong>{{ todayTriggerCount }} 次</strong>
        <p>P0 {{ p0TriggerCount }} 次｜P1 {{ p1TriggerCount }} 次</p>
      </div>
      <div class="status-card ai">
        <span>平均恢复时长</span>
        <strong>{{ averageRecoverMinutes }} 分钟</strong>
        <p>按已恢复异常记录计算，持续中不计入均值</p>
      </div>
    </section>

    <section class="split fallback-main">
      <div class="panel">
        <div class="section-head">
          <div>
            <h2>当前生效降级</h2>
            <p>触发降级演练后会同步告警、审计和处置记录；恢复后生成复盘任务。</p>
          </div>
          <span class="pill" :class="activePlans.length ? 'red' : 'green'">{{ activePlans.length ? '有降级运行' : '全部正常' }}</span>
        </div>
        <div v-if="activePlans.length" class="active-stack">
          <article v-for="item in activePlans" :key="item.name" class="active-card">
            <div>
              <h3>{{ item.name }}</h3>
              <p>{{ item.activeNote }}</p>
              <small>已运行 {{ item.runtime }}｜预计恢复 {{ item.recover }}</small>
            </div>
            <button class="btn green" @click="restorePlan(item)">恢复服务</button>
          </article>
        </div>
        <div v-else class="empty">当前没有生效降级。可进入「预案管理」触发演练，验证异常→告警→审计→恢复闭环。</div>
      </div>

      <div class="panel">
        <h2>运行规则摘要</h2>
        <div class="rule-list">
          <div class="check pass"><i>✓</i><span>高危 P0 异常触发前必须二次确认并填写原因。</span></div>
          <div class="check pass"><i>✓</i><span>所有降级输出写入审计日志，并在报告或复核结果中保留降级标记。</span></div>
          <div class="check pass"><i>✓</i><span>恢复后自动形成复盘记录，沉淀根因、影响范围和优化建议。</span></div>
          <div class="check fail"><i>!</i><span>危急缺陷不允许离线自动定级，必须人工复核确认。</span></div>
        </div>
      </div>
    </section>
  </template>

  <template v-else-if="activeTab === '预案管理'">
    <section class="routing-card panel">
      <div>
        <h2>多级降级梯队</h2>
        <p>优先采用最小影响方案，只有上一级不可用时才进入更重的兜底策略，避免为了可用性牺牲安全和质量。</p>
      </div>
      <div class="config-actions">
        <button class="btn" @click="showThresholds = !showThresholds">配置触发阈值</button>
        <button class="btn green" @click="scheduleDrill">创建定期演练</button>
      </div>
    </section>

    <section v-if="showThresholds" class="panel threshold-panel">
      <div class="section-head">
        <div>
          <h2>降级阈值配置</h2>
          <p>保存阈值会写入审计日志，并形成版本留痕。</p>
        </div>
        <span class="pill gray">版本 {{ thresholdVersion }}</span>
      </div>
      <div class="form-grid">
        <label class="form-field"><span>模型连续失败次数</span><input v-model.number="thresholds.modelFail" type="number" min="1" /></label>
        <label class="form-field"><span>报告生成超时阈值（秒）</span><input v-model.number="thresholds.reportTimeout" type="number" min="5" /></label>
        <label class="form-field"><span>端侧断网触发阈值（分钟）</span><input v-model.number="thresholds.offlineMinutes" type="number" min="1" /></label>
        <label class="form-field"><span>灰度误检率阈值（%）</span><input v-model.number="thresholds.falsePositive" type="number" step="0.1" min="1" /></label>
      </div>
      <button class="btn green" @click="saveThresholds">保存阈值版本</button>
    </section>

    <section class="plan-grid">
      <article v-for="item in sortedPlans" :key="item.name" class="plan-card" :class="[item.level.toLowerCase(), { active: item.active }]">
        <div class="plan-head">
          <div>
            <h3>{{ item.name }}</h3>
            <p>{{ item.domain }}</p>
          </div>
          <span class="level-tag" :class="item.level.toLowerCase()">{{ item.level }} {{ item.levelName }}</span>
        </div>

        <div class="plan-meta">
          <p><b>触发条件：</b>{{ item.trigger }}</p>
          <p><b>业务影响：</b><span class="pill yellow">{{ item.impact }}</span></p>
          <p><b>恢复预估：</b>{{ item.recover }}</p>
          <p><b>安全约束：</b>{{ item.safety }}</p>
        </div>

        <div class="ladder">
          <div v-for="(step, index) in item.ladder" :key="step.title" class="ladder-step">
            <b>{{ index + 1 }}级｜{{ step.title }}</b>
            <span>{{ step.desc }}</span>
          </div>
        </div>

        <div class="plan-actions">
          <button v-if="!item.active" class="btn red" @click="requestTrigger(item)">触发降级演练</button>
          <button v-else class="btn green" @click="restorePlan(item)">恢复服务</button>
          <button class="btn" @click="go(item.route)">关联模块</button>
          <button class="btn yellow" @click="startDrill(item)">演练</button>
        </div>
      </article>
    </section>

    <section class="grid g3 capability-row">
      <div class="card ai"><h3>可配置阈值</h3><p>误检率、超时、心跳中断、模型失败次数均支持配置，保存版本进入审计。</p></div>
      <div class="card warn"><h3>定期演练机制</h3><p>支持按月演练 P0/P1 预案，验证告警、降级、恢复、复盘是否闭环。</p></div>
      <div class="card ok"><h3>根因复盘</h3><p>恢复后沉淀故障时长、影响范围、根因分析和优化建议，用于持续改进稳定性。</p></div>
    </section>
  </template>

  <template v-else>
    <section class="panel records-panel">
      <div class="section-head">
        <div>
          <h2>处置记录</h2>
          <p>记录异常触发、告警生成、降级处置、服务恢复和复盘结论，全程可追溯。</p>
        </div>
        <button class="btn green" @click="createPostmortem">生成复盘记录</button>
      </div>
      <table class="table records-table">
        <thead><tr><th>时间</th><th>异常类型</th><th>等级</th><th>触发原因</th><th>处置方式</th><th>恢复时长</th><th>操作人</th><th>状态</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-for="row in records" :key="row.id" :class="{ active: selectedRecord?.id === row.id }">
            <td>{{ row.time }}</td><td>{{ row.type }}</td><td><span class="level-tag" :class="row.level.toLowerCase()">{{ row.level }}</span></td><td>{{ row.reason }}</td><td>{{ row.method }}</td><td>{{ row.recover }}</td><td>{{ row.operator }}</td><td><span class="pill" :class="row.status === '运行中' ? 'red' : 'green'">{{ row.status }}</span></td><td><button class="btn" @click="selectedRecord = row">详情</button></td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="split">
      <div class="panel">
        <h2>记录详情</h2>
        <div v-if="selectedRecord" class="record-detail">
          <h3>{{ selectedRecord.type }}｜{{ selectedRecord.level }}</h3>
          <p><b>关联告警：</b>{{ selectedRecord.alertId }} <button class="btn" @click="go('/alerts')">去告警中心</button></p>
          <p><b>关联审计：</b>{{ selectedRecord.auditRef }} <button class="btn" @click="go('/audit')">查看审计</button></p>
          <p><b>影响任务：</b>{{ selectedRecord.tasks }}</p>
          <p><b>复盘建议：</b>{{ selectedRecord.review }}</p>
        </div>
        <div v-else class="empty">请选择一条处置记录查看详情。</div>
      </div>
      <div class="panel">
        <h2>演练与复盘队列</h2>
        <div v-for="drill in drills" :key="drill.id" class="drill-row">
          <div><b>{{ drill.name }}</b><p>{{ drill.plan }}｜{{ drill.status }}</p></div>
          <button class="btn" @click="selectedRecord = records[0]">查看</button>
        </div>
      </div>
    </section>
  </template>

  <div v-if="confirmState" class="fallback-mask">
    <div class="fallback-modal">
      <h3>{{ confirmState.item.name }}｜{{ confirmState.item.level }} 高危触发确认</h3>
      <p>该操作会进入受控降级状态、生成告警并写入审计日志。请输入演练原因后确认。</p>
      <textarea v-model="confirmReason" placeholder="请输入演练原因，例如：验证模型推理中断后的人工兜底链路" />
      <div class="modal-actions">
        <button class="btn red" :disabled="!confirmReason.trim()" @click="confirmTrigger">确认触发</button>
        <button class="btn" @click="confirmState = null">取消</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const tabs = ['运行态势', '预案管理', '处置记录']
const activeTab = ref('运行态势')
const showThresholds = ref(false)
const thresholdVersion = ref('v2026.06.27-1')
const thresholds = ref({ modelFail: 3, reportTimeout: 15, offlineMinutes: 3, falsePositive: 5 })
const confirmState = ref(null)
const confirmReason = ref('')

const plans = ref([
  {
    name: '检测推理宕机', domain: 'AI 模型类', level: 'P0', levelName: '高危', trigger: 'Vision 连续 3 次失败', impact: '单任务复核 3 分钟增至 6 分钟，当日预计积压 12 条任务', recover: '15 分钟', active: false, runtime: '0 分钟', activeNote: '切换至备用模型或人工兜底，所有缺陷进入人工待复核', route: '/governance', safety: '降级期间所有缺陷标记为人工待复核，禁止自动定级',
    ladder: [
      { title: '无感切换', desc: '自动切换备用模型实例，业务无影响，自动通知运维。' },
      { title: '轻量模型', desc: '备用实例不可用时切换轻量模型，精度下降约 5%，保障不中断。' },
      { title: '人工兜底', desc: '所有模型不可用时切换纯人工标注，服务恢复后批量重跑。' }
    ]
  },
  {
    name: '灰度异常', domain: '发布变更类', level: 'P0', levelName: '高危', trigger: '误检率 > 5%', impact: '无业务中断，新特性暂停，误检率预计回升 0.6 个百分点', recover: '秒级切换', active: false, runtime: '0 分钟', activeNote: '暂停灰度流量并回滚稳定版本，保留灰度输出标记', route: '/governance', safety: '回滚后新建议标注为稳定版输出，历史灰度结果保留标记',
    ladder: [
      { title: '暂停流量', desc: '立即停止灰度流量继续扩大影响。' },
      { title: '回滚上版', desc: '灰度指标仍异常时回滚 v0.5 稳定版。' },
      { title: '全量稳定版', desc: '切全量稳定版并冻结新模型发布，等待复盘。' }
    ]
  },
  {
    name: '端侧断网', domain: '边缘网络类', level: 'P1', levelName: '中危', trigger: '无人机 / 场站无公网', impact: '实时告警延迟，不影响现场作业，联网后断点续传', recover: '联网后自动补全', active: false, runtime: '0 分钟', activeNote: '移动端与边缘节点进入本地缓存，联网后补传与审计校验', route: '/edge', safety: '离线操作全部留痕，危急缺陷不允许离线定级',
    ladder: [
      { title: '本地缓存', desc: '现场数据本地保存，维持作业记录。' },
      { title: '断点续传', desc: '网络恢复后按高危优先顺序补传。' },
      { title: '人工校验', desc: '冲突数据保留双版本，人工合并后写审计。' }
    ]
  },
  {
    name: '报告生成超时', domain: '业务服务类', level: 'P1', levelName: '中危', trigger: '报告请求 > 15 秒', impact: '单报告延迟 15 秒，高峰时段预计排队 20+ 份', recover: '30 秒重试', active: false, runtime: '0 分钟', activeNote: '先自动重试，再降级规则模板报告，缺少深度分析需人工补充', route: '/report', safety: '降级报告必须标注模板输出，不允许替代人工发布确认',
    ladder: [
      { title: '自动重试', desc: '30 秒内自动重试报告生成任务。' },
      { title: '模板报告', desc: '深度分析服务不可用时降级为规则模板报告。' },
      { title: '人工编辑', desc: '模板仍失败时开放人工编辑入口，发布前强制复核。' }
    ]
  }
])

const records = ref([
  { id: 'FB-001', time: '17:24', type: '端侧断网', level: 'P1', reason: '场站 E-03 心跳中断', method: '本地缓存降级', recover: '36 分钟（持续中）', operator: '系统', status: '运行中', alertId: 'AL-002', auditRef: 'AUD-EDGE-032', tasks: 'PI-20260626-001 / 素材补传 248 张', review: '山区弱网应提前预加载离线作业包，恢复后优先补传危急缺陷素材。' },
  { id: 'FB-002', time: '15:10', type: '灰度异常', level: 'P0', reason: '误检率达 5.2%', method: '自动回滚 v0.5 稳定版', recover: '12 秒', operator: '系统', status: '已恢复', alertId: 'AL-004', auditRef: 'AUD-MODEL-018', tasks: '影响灰度任务 3 条', review: '灰度阈值触发有效，需补充雨后反光负样本进入回归集。' }
])
const selectedRecord = ref(records.value[0])
const drills = ref([{ id: 'DRILL-001', name: '月度 P0 推理宕机演练', plan: '检测推理宕机', status: '待执行' }])

const sortedPlans = computed(() => [...plans.value].sort((a, b) => (a.level > b.level ? 1 : -1)))
const activePlans = computed(() => plans.value.filter((item) => item.active))
const todayTriggerCount = computed(() => records.value.length)
const p0TriggerCount = computed(() => records.value.filter((r) => r.level === 'P0').length)
const p1TriggerCount = computed(() => records.value.filter((r) => r.level === 'P1').length)
const averageRecoverMinutes = computed(() => {
  const restored = records.value.filter((r) => r.status === '已恢复')
  if (!restored.length) return 8
  return Math.max(1, Math.round(restored.reduce((sum, r) => sum + (r.recover.includes('秒') ? 1 : Number.parseInt(r.recover, 10) || 8), 0) / restored.length))
})

const go = (path) => router.push(path)

const requestTrigger = (item) => {
  if (item.level === 'P0') {
    confirmState.value = { item }
    confirmReason.value = ''
    return
  }
  triggerPlan(item, 'P1 演练触发，验证降级链路')
}

const confirmTrigger = () => {
  if (!confirmState.value || !confirmReason.value.trim()) return
  triggerPlan(confirmState.value.item, confirmReason.value.trim())
  confirmState.value = null
}

const triggerPlan = (item, reason) => {
  item.active = true
  item.runtime = item.level === 'P0' ? '1 分钟' : '36 分钟'
  const alertId = `AL-FB-${Date.now().toString().slice(-4)}`
  store.alerts.unshift({ id: alertId, level: item.level === 'P0' ? '危急' : '严重', source: '异常降级', title: `${item.name} 已触发降级`, status: '处理中', owner: item.level === 'P0' ? '运维主管' : 'AI管理员', response: '0m', timeout: false })
  store.auditLog('触发异常降级', '异常降级中心', '正常', item.name, reason)
  const record = { id: `FB-${Date.now()}`, time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }), type: item.name, level: item.level, reason, method: item.ladder[0].title, recover: item.active ? '持续中' : item.recover, operator: store.role, status: '运行中', alertId, auditRef: `AUD-FB-${Date.now().toString().slice(-4)}`, tasks: '当前主链路任务与相关告警', review: '恢复后自动生成根因复盘，校验告警、审计和业务数据是否一致。' }
  records.value.unshift(record)
  selectedRecord.value = record
  activeTab.value = '运行态势'
  store.notify(`${item.name} 已触发，已生成告警和审计记录`, item.level === 'P0' ? 'warn' : 'success')
}

const restorePlan = (item) => {
  item.active = false
  item.runtime = '0 分钟'
  const record = records.value.find((r) => r.type === item.name && r.status === '运行中')
  if (record) {
    record.status = '已恢复'
    record.recover = item.name === '灰度异常' ? '12 秒' : item.recover
    record.method = `${record.method} → 服务恢复`
  }
  store.auditLog('恢复降级服务', '异常降级中心', item.name, '已恢复', '处置完成，恢复正常链路')
  store.notify(`${item.name} 已恢复，处置记录已更新`)
}

const saveThresholds = () => {
  thresholdVersion.value = `v2026.06.27-${Number(thresholdVersion.value.split('-').pop()) + 1}`
  store.auditLog('保存降级阈值', '异常降级中心', '-', thresholdVersion.value, `模型失败${thresholds.value.modelFail}次，误检率${thresholds.value.falsePositive}%`)
  store.notify('阈值配置已保存并写入审计')
}

const scheduleDrill = () => {
  drills.value.unshift({ id: `DRILL-${Date.now()}`, name: '新增降级预案演练', plan: 'P0/P1 全链路', status: '已排期' })
  store.auditLog('创建降级演练', '异常降级中心', '-', '已排期', '验证告警、降级、恢复、复盘链路')
  store.notify('已创建定期演练计划')
}

const startDrill = (item) => {
  drills.value.unshift({ id: `DRILL-${Date.now()}`, name: `${item.name} 演练`, plan: item.name, status: '执行中' })
  store.auditLog('执行降级演练', '异常降级中心', '-', item.name, '按预案验证兜底链路')
  store.notify(`${item.name} 演练已启动`)
}

const createPostmortem = () => {
  const target = selectedRecord.value || records.value[0]
  if (!target) return
  target.review = `${target.review} 已生成复盘：补充监控阈值、明确责任人、下次演练验证。`
  store.auditLog('生成异常复盘', '异常降级中心', '-', target.id, target.review)
  store.notify('复盘记录已生成')
}
</script>

<style scoped>
.principle-banner { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:16px 20px; border:1px solid #fecaca; border-left:5px solid #ef4444; border-radius:20px; background:#fff7f7; color:#475569; margin-bottom:16px; }
.fallback-tabs { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:16px; }
.status-grid { display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); gap:16px; margin-bottom:16px; }
.status-card { background:#fff; border:1px solid #e2e8f0; border-radius:22px; padding:20px; box-shadow:0 12px 28px rgba(15,23,42,.06); border-left:5px solid #3b82f6; }
.status-card span { color:#64748b; font-weight:800; }
.status-card strong { display:block; margin:8px 0; font-size:28px; letter-spacing:-.04em; }
.status-card p { margin:0; color:#64748b; line-height:1.6; }
.status-card.ok { border-left-color:#22c55e; background:#f0fdf4; }
.status-card.warn { border-left-color:#f59e0b; background:#fffbeb; }
.status-card.danger { border-left-color:#ef4444; background:#fef2f2; }
.status-card.ai { border-left-color:#3b82f6; background:#eff6ff; }
.section-head { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; margin-bottom:16px; }
.section-head h2 { margin:0 0 6px; }
.section-head p { margin:0; color:#64748b; }
.active-stack { display:grid; gap:12px; }
.active-card { display:flex; justify-content:space-between; align-items:center; gap:16px; border:1px solid #fecaca; border-radius:18px; background:#fff7f7; padding:16px; }
.active-card h3 { margin:0 0 6px; }
.active-card p { margin:0 0 4px; color:#475569; }
.rule-list { display:grid; gap:10px; }
.routing-card { display:flex; justify-content:space-between; align-items:center; gap:16px; margin-bottom:16px; }
.routing-card h2, .routing-card p { margin:0 0 6px; }
.config-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px; }
.threshold-panel { margin-bottom:16px; }
.form-field span { display:block; font-size:13px; color:#475569; font-weight:800; margin-bottom:6px; }
.plan-grid { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:16px; }
.plan-card { background:#fff; border:1px solid #e2e8f0; border-radius:24px; padding:20px; box-shadow:0 12px 30px rgba(15,23,42,.07); border-left:6px solid #f59e0b; transition:.18s ease; }
.plan-card:hover { transform:translateY(-2px); box-shadow:0 18px 38px rgba(15,23,42,.1); }
.plan-card.p0 { border-left-color:#ef4444; background:#fff7f7; }
.plan-card.p1 { border-left-color:#f59e0b; background:#fffbeb; }
.plan-card.active { outline:2px solid #ef4444; }
.plan-head { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:12px; }
.plan-head h3 { margin:0 0 4px; }
.plan-head p { margin:0; color:#64748b; }
.level-tag { display:inline-flex; align-items:center; border-radius:999px; padding:6px 10px; font-size:12px; font-weight:900; }
.level-tag.p0 { background:#ef4444; color:#fff; }
.level-tag.p1 { background:#f97316; color:#fff; }
.plan-meta p { margin:8px 0; color:#475569; line-height:1.7; }
.ladder { display:grid; gap:8px; margin:14px 0; }
.ladder-step { border:1px solid #dbeafe; background:#eff6ff; border-radius:16px; padding:12px; }
.ladder-step b, .ladder-step span { display:block; }
.ladder-step span { color:#64748b; margin-top:4px; line-height:1.6; }
.plan-actions { display:flex; flex-wrap:wrap; gap:6px; }
.capability-row { margin-top:16px; }
.records-panel { margin-bottom:16px; overflow:auto; }
.records-table tr.active { background:#eff6ff; }
.record-detail p { color:#475569; line-height:1.8; }
.drill-row { display:flex; align-items:center; justify-content:space-between; gap:12px; border:1px solid #e2e8f0; border-radius:16px; padding:14px; margin-bottom:10px; }
.drill-row p { margin:4px 0 0; color:#64748b; }
.fallback-mask { position:fixed; inset:0; background:rgba(15,23,42,.42); display:grid; place-items:center; z-index:100; padding:20px; }
.fallback-modal { width:min(560px, 100%); background:#fff; border-radius:24px; padding:24px; box-shadow:0 30px 70px rgba(15,23,42,.3); }
.fallback-modal h3 { margin:0 0 10px; }
.fallback-modal p { color:#64748b; line-height:1.7; }
.fallback-modal textarea { width:100%; min-height:110px; border:1px solid #dbe4f0; border-radius:16px; padding:12px; resize:vertical; }
.modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:12px; }
@media (max-width: 1100px) { .status-grid, .plan-grid { grid-template-columns:1fr; } .routing-card, .principle-banner, .active-card { flex-direction:column; align-items:flex-start; } }
</style>
