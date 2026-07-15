<template>
  <PageHeader title="AI规则配置中心" desc="统一收口置信度、SLA、报告门禁、安全红线、多模型融合和航线安全规则，所有规则变更可预判、可审批、可追溯。">
    <LiveStatus />
  </PageHeader>

  <section class="rule-hero card">
    <div>
      <span class="badge">全系统规则同源</span>
      <h3>规则中心是输电巡检业务的治理底座</h3>
      <p>
        AI复核、巡检报告、移动工单、告警中心、航线规划和模型治理不再各自写死规则；本页统一配置规则来源、版本、生效范围和审计留痕。
      </p>
    </div>
    <div class="hero-actions">
      <button class="btn" @click="openThresholdPanel">调整阈值</button>
      <button class="btn yellow" @click="createGreyRelease">创建规则灰度</button>
      <button class="btn green" @click="triggerRuleAlert">触发规则异常测试</button>
    </div>
  </section>

  <div class="tabbar card compact">
    <button v-for="tab in tabs" :key="tab.id" :class="['tab-btn', { active: activeTab === tab.id }]" @click="activeTab = tab.id">
      <b>{{ tab.name }}</b>
      <small>{{ tab.desc }}</small>
    </button>
  </div>

  <section v-if="activeTab === 'confidence'" class="grid g2 section-gap">
    <div class="card">
      <div class="toolbar">
        <div>
          <h3>置信度分层与业务分流</h3>
          <p class="small">阈值按漏检成本、误检成本和人审负荷计算；危急缺陷宁可误检、不可漏检。</p>
        </div>
        <span class="pill blue">驱动 AI复核 / 报告门禁 / 告警触发</span>
      </div>
      <div class="threshold-grid">
        <div v-for="row in thresholdPolicies" :key="row.key" :class="['threshold-card', row.key]">
          <span :class="['pill', row.pill]">{{ row.level }}</span>
          <strong>阈值 {{ thresholds[row.key].toFixed(2) }}</strong>
          <p>{{ row.logic }}</p>
          <small>{{ row.cost }}</small>
          <button class="btn" @click="openThresholdPanel(row.key)">调整此阈值</button>
        </div>
      </div>
    </div>

    <div class="card warn">
      <div class="toolbar">
        <div>
          <h3>阈值 - 成本联动测算</h3>
          <p class="small">拖动阈值后实时测算漏检成本、误检成本和综合成本，标出当前推荐点。</p>
        </div>
        <span class="pill green">当前最优：0.60-0.75-0.92</span>
      </div>
      <div v-for="item in costBars" :key="item.name" class="cost-line">
        <div class="cost-head"><b>{{ item.name }}</b><span>{{ item.value }}</span></div>
        <div class="bar"><i :class="item.color" :style="{ width: item.width + '%' }"></i></div>
        <p class="small">{{ item.desc }}</p>
      </div>
      <div class="scope-panel">
        <h4>规则生效范围</h4>
        <div class="scope-grid">
          <label>电压等级<select v-model="ruleScope.voltage"><option>全电压</option><option>110kV</option><option>220kV</option><option>500kV</option></select></label>
          <label>线路重要性<select v-model="ruleScope.lineType"><option>全线路</option><option>主网干线</option><option>支线</option><option>农网线路</option></select></label>
          <label>生效班组<select v-model="ruleScope.team"><option>全部班组</option><option>班组A</option><option>班组B</option><option>班组C</option></select></label>
        </div>
        <p class="small">未单独配置的线路自动继承全局规则；定级时会结合资产台账中的电压等级和线路属性匹配规则。</p>
      </div>
    </div>
  </section>

  <section v-if="activeTab === 'sla'" class="grid g2 section-gap">
    <div class="card">
      <div class="toolbar"><h3>SLA 与缺陷分级规则</h3><span class="pill yellow">驱动工单 / 告警 / 复核定级</span></div>
      <div class="sla-grid">
        <div v-for="row in slaRules" :key="row.level" :class="['sla-card', row.tone]">
          <b>{{ row.level }}</b>
          <strong>{{ row.sla }}</strong>
          <p>{{ row.desc }}</p>
          <small>触发：{{ row.trigger }}</small>
        </div>
      </div>
      <table class="table matrix-table">
        <thead><tr><th>电压等级</th><th>缺陷部位</th><th>一般</th><th>严重</th><th>危急</th></tr></thead>
        <tbody>
          <tr v-for="row in levelMatrix" :key="row.voltage + row.part">
            <td>{{ row.voltage }}</td><td>{{ row.part }}</td><td>{{ row.normal }}</td><td>{{ row.severe }}</td><td>{{ row.critical }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="card ai">
      <h3>规则联动说明</h3>
      <div class="link-list">
        <button class="btn" @click="jumpTo('review')">同步至 AI复核定级卡片</button>
        <button class="btn" @click="jumpTo('mobile')">同步至移动工单 SLA 计时</button>
        <button class="btn" @click="jumpTo('alerts')">同步至告警中心超时预警</button>
      </div>
      <div class="check pass"><i>✓</i><span>危急缺陷：必须运维主管二次确认，4小时内派单。</span></div>
      <div class="check pass"><i>✓</i><span>严重缺陷：24小时闭环，超时自动升级告警。</span></div>
      <div class="check pass"><i>✓</i><span>一般缺陷：7日内处理，可纳入计划检修。</span></div>
    </div>
  </section>

  <section v-if="activeTab === 'gate'" class="section-gap card">
    <div class="toolbar">
      <div><h3>报告质量门禁规则</h3><p class="small">直接驱动巡检报告页的一票否决项和一般预警项。</p></div>
      <button class="btn" @click="jumpTo('report')">查看报告门禁执行</button>
    </div>
    <div class="gate-grid">
      <div v-for="group in gateRules" :key="group.name" class="gate-group">
        <h4>{{ group.name }}</h4>
        <div v-for="item in group.items" :key="item.name" class="gate-item">
          <span :class="['pill', item.type === '一票否决' ? 'red' : 'yellow']">{{ item.type }}</span>
          <b>{{ item.name }}</b>
          <small>{{ item.module }}</small>
        </div>
      </div>
    </div>
  </section>

  <section v-if="activeTab === 'redline'" class="section-gap grid g2">
    <div class="card danger">
      <div class="toolbar"><h3>系统级安全红线・不可随意修改</h3><span class="pill red">双审锁定</span></div>
      <p>红线规则为电力巡检安全底线，AI 能力升级、模型灰度、异常降级均不得突破该边界。</p>
      <div v-for="item in redlineRules" :key="item.name" class="locked-rule">
        <b>🔒 {{ item.name }}</b>
        <span>{{ item.desc }}</span>
        <button class="btn red" disabled>AI管理员提交 + 运维主管确认；安全审计员只读追踪</button>
      </div>
    </div>
    <div class="card">
      <h3>三权分立治理</h3>
      <div class="check pass"><i>✓</i><span>业务人员确认缺陷与报告结果，不可发布模型。</span></div>
      <div class="check pass"><i>✓</i><span>AI管理员维护模型与规则，不可替代人工完成业务闭环。</span></div>
      <div class="check pass"><i>✓</i><span>安全审计员只读审计证据，不修改业务与模型数据。</span></div>
    </div>
  </section>

  <section v-if="activeTab === 'fusion'" class="section-gap grid g2">
    <div class="card">
      <div class="toolbar"><h3>多模型融合优先级</h3><span class="pill blue">驱动多源证据链</span></div>
      <div v-for="rule in fusionRules" :key="rule.name" class="fusion-step">
        <b>{{ rule.name }}</b>
        <p>{{ rule.desc }}</p>
      </div>
    </div>
    <div class="card ai">
      <h3>冲突处理规则</h3>
      <div class="check pass"><i>✓</i><span>红外异常优先于可见光外观判断，直接进入人工复核。</span></div>
      <div class="check pass"><i>✓</i><span>同一航点按时间、GPS、杆塔编号合并证据链，不自动覆盖人工定级。</span></div>
      <div class="check fail"><i>!</i><span>多模型冲突必须人工确认，不允许系统自动下调等级。</span></div>
      <button class="btn" @click="jumpTo('governance')">查看多模型治理</button>
    </div>
  </section>

  <section v-if="activeTab === 'route'" class="section-gap grid g2">
    <div class="card">
      <div class="toolbar"><h3>航线安全规则</h3><span class="pill yellow">驱动航线规划</span></div>
      <div v-for="item in routeRules" :key="item.name" class="route-rule">
        <b>{{ item.name }}</b>
        <p>{{ item.desc }}</p>
        <span class="pill blue">{{ item.value }}</span>
      </div>
    </div>
    <div class="card warn">
      <h3>禁飞 / 天气 / 安全距离联动</h3>
      <p>航线规划页的禁飞校验、安全距离和天气适航不再是页面私有逻辑，均引用本规则版本。</p>
      <button class="btn" @click="jumpTo('route')">查看航线规划执行</button>
    </div>
  </section>

  <section class="card section-gap">
    <div class="toolbar">
      <div><h3>规则版本与追溯</h3><p class="small">规则和模型一样有版本、有灰度、有回滚、有审计。</p></div>
      <span class="pill green">当前版本 {{ activeRuleVersion }}</span>
    </div>
    <BaseTable :headers="['规则ID','名称','分类','版本','责任人','状态']" :keys="['id','name','category','version','owner','status']" :rows="rules" filter-key="category">
      <template #cell-id="{ row }"><button class="link-button" @click="selectRule(row)">{{ row.id }}</button></template>
      <template #cell-status="{ row }"><span :class="['pill', row.status.includes('生效') ? 'green' : row.status.includes('灰度') ? 'yellow' : 'blue']">{{ row.status }}</span></template>
      <template #actions="{ row }">
        <button class="btn" @click="openScenario(row)">查看业务场景</button>
        <button class="btn" @click="compareRule = row">版本对比</button>
        <button class="btn red" @click="openRollback(row)">回滚</button>
      </template>
    </BaseTable>
  </section>

  <section class="grid g3 section-gap">
    <div class="card ai">
      <h3>规则灰度发布</h3>
      <p>规则先在指定线路 / 班组试点，验证误检率、人审负荷、召回率后再全量生效。</p>
      <div class="scope-grid one">
        <label>灰度线路<select v-model="greyRelease.line"><option>青云线</option><option>东岭线</option><option>云栖线</option></select></label>
        <label>灰度班组<select v-model="greyRelease.team"><option>班组A</option><option>班组B</option><option>班组C</option></select></label>
      </div>
      <button class="btn green" @click="createGreyRelease">提交灰度</button>
      <p class="small">{{ greyReleaseStatus }}</p>
    </div>
    <div class="card">
      <h3>场景化规则模板库</h3>
      <div class="template-list">
        <button v-for="tpl in templates" :key="tpl" class="btn" @click="applyTemplate(tpl)">{{ tpl }}</button>
      </div>
      <p class="small">用于不同线路、电压等级与作业区域的规则配置和版本管理。</p>
    </div>
    <div class="card warn">
      <h3>规则运行效果</h3>
      <div v-for="item in effectMetrics" :key="item.name" class="metric-row"><span>{{ item.name }}</span><b>{{ item.value }}</b></div>
      <p class="small">优化建议：一般缺陷阈值偏高，建议试点下调至 0.90，可降低人审成本约 8%。</p>
    </div>
  </section>

  <div v-if="showThresholdPanel" class="drawer-mask" @click.self="showThresholdPanel = false">
    <aside class="drawer card">
      <div class="toolbar"><h3>调整置信度阈值</h3><button class="btn" @click="showThresholdPanel = false">关闭</button></div>
      <p class="small">修改有原因、生效有范围、变更留审计；危急阈值属于高危规则，需双审。</p>
      <div v-for="item in thresholdDraftRows" :key="item.key" class="slider-block">
        <div class="cost-head"><b>{{ item.name }}</b><span>{{ thresholdDraft[item.key].toFixed(2) }}</span></div>
        <input v-model.number="thresholdDraft[item.key]" type="range" min="0.45" max="0.98" step="0.01" />
        <input v-model.number="thresholdDraft[item.key]" type="number" min="0.45" max="0.98" step="0.01" />
      </div>
      <div class="impact-panel">
        <h4>影响预判</h4>
        <p>危急阈值 {{ thresholds.critical.toFixed(2) }} → {{ thresholdDraft.critical.toFixed(2) }}</p>
        <p>预计人审工作量 {{ impact.workload }}；高危漏检率 {{ impact.miss }}；潜在损失变化 {{ impact.loss }}。</p>
        <p>影响范围：AI复核优先级、报告门禁、告警触发规则、驾驶舱成本测算。</p>
      </div>
      <label class="full-label">生效范围
        <select v-model="ruleChange.scope"><option>全局规则</option><option>仅青云线试点</option><option>仅班组A灰度</option><option>220kV主网干线</option></select>
      </label>
      <label class="full-label">调整原因（必填）
        <textarea v-model="ruleChange.reason" rows="4" placeholder="说明为什么调整阈值、预期收益、风险兜底和审批依据"></textarea>
      </label>
      <div class="warn mini">
        <b>权限双审：</b>危急阈值、安全红线修改需 AI管理员提交、运维主管二次确认，安全审计员可追踪审批证据。
      </div>
      <button class="btn green" @click="submitThresholdChange">提交规则变更</button>
    </aside>
  </div>

  <div v-if="selectedRule" class="drawer-mask" @click.self="selectedRule = null">
    <aside class="drawer card">
      <div class="toolbar"><h3>{{ selectedRule.id }} 规则详情</h3><button class="btn" @click="selectedRule = null">关闭</button></div>
      <p><b>{{ selectedRule.name }}</b>｜{{ selectedRule.category }}｜{{ selectedRule.version }}</p>
      <p>{{ selectedRule.detail }}</p>
      <div class="info-grid">
        <div><span>适用范围</span><b>{{ selectedRule.scope }}</b></div>
        <div><span>生效时间</span><b>{{ selectedRule.effectiveAt }}</b></div>
        <div><span>负责人</span><b>{{ selectedRule.owner }}</b></div>
        <div><span>审计状态</span><b>永久留痕</b></div>
      </div>
      <h4>历史变更</h4>
      <ul class="timeline"><li v-for="log in selectedRule.history" :key="log">{{ log }}</li></ul>
      <button class="btn" @click="openScenario(selectedRule)">查看业务场景</button>
    </aside>
  </div>

  <div v-if="compareRule" class="drawer-mask" @click.self="compareRule = null">
    <aside class="drawer card">
      <div class="toolbar"><h3>版本对比：{{ compareRule.id }}</h3><button class="btn" @click="compareRule = null">关闭</button></div>
      <div class="grid g2">
        <div class="compare-box"><b>上一稳定版</b><p>{{ compareRule.prev }}</p></div>
        <div class="compare-box ok"><b>当前版本</b><p>{{ compareRule.current }}</p></div>
      </div>
      <p class="small">差异会同步写入安全审计日志，正式回滚需填写原因。</p>
    </aside>
  </div>

  <div v-if="rollbackRule" class="drawer-mask" @click.self="rollbackRule = null">
    <aside class="drawer card">
      <div class="toolbar"><h3>回滚规则：{{ rollbackRule.id }}</h3><button class="btn" @click="rollbackRule = null">关闭</button></div>
      <p>回滚会影响对应业务模块，必须填写原因并同步审计。</p>
      <textarea v-model="rollbackReason" rows="4" placeholder="填写回滚原因"></textarea>
      <button class="btn red" @click="submitRollback">确认回滚</button>
    </aside>
  </div>
</template>

<script setup>
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import BaseTable from '../components/BaseTable.vue'
import { useTaskStore } from '../stores/taskStore.js'

const router = useRouter()
const store = useTaskStore()
const activeTab = ref('confidence')
const showThresholdPanel = ref(false)
const selectedRule = ref(null)
const compareRule = ref(null)
const rollbackRule = ref(null)
const rollbackReason = ref('')
const greyReleaseStatus = ref('尚未创建灰度')

const tabs = [
  { id: 'confidence', name: '置信度规则', desc: '成本驱动阈值' },
  { id: 'sla', name: 'SLA与分级', desc: '等级与时限' },
  { id: 'gate', name: '质量门禁', desc: '报告发布规则' },
  { id: 'redline', name: '安全红线', desc: '不可突破边界' },
  { id: 'fusion', name: '多模型融合', desc: '证据链规则' },
  { id: 'route', name: '航线安全', desc: '禁飞与适航' }
]

const thresholds = reactive({ critical: 0.6, severe: 0.75, minor: 0.92 })
const thresholdDraft = reactive({ critical: 0.6, severe: 0.75, minor: 0.92 })
const ruleScope = reactive({ voltage: '全电压', lineType: '全线路', team: '全部班组' })
const ruleChange = reactive({ reason: '', scope: '全局规则' })
const greyRelease = reactive({ line: '青云线', team: '班组A' })

const thresholdPolicies = [
  { key: 'critical', level: '危急缺陷', pill: 'red', logic: '宁可误检、不可漏检，低阈值召回后强制人工复核。', cost: '漏检可能导致停电、抢修和设备损坏，按百万级潜在损失估算。' },
  { key: 'severe', level: '严重缺陷', pill: 'yellow', logic: '兼顾召回与人审负荷，中阈值进入定级队列。', cost: '漏检延误24小时闭环，误检增加班组复核时间。' },
  { key: 'minor', level: '一般/轻微缺陷', pill: 'blue', logic: '优先控制人审成本，高阈值进入报告草稿，低阈值仅抽检。', cost: '漏检可由周期巡检补偿，误检会增加工单噪声。' }
]

const thresholdDraftRows = [
  { key: 'critical', name: '危急缺陷阈值' },
  { key: 'severe', name: '严重缺陷阈值' },
  { key: 'minor', name: '一般/轻微阈值' }
]

const slaRules = [
  { level: '一般', sla: '7日内处理', tone: 'ok', desc: '不影响运行安全，可纳入计划检修。', trigger: '普通工单 / 下次巡检复核' },
  { level: '严重', sla: '24小时闭环', tone: 'warn', desc: '存在运行风险，需要现场复核和整改。', trigger: '报告门禁 / 班组工单' },
  { level: '危急', sla: '4小时内派单', tone: 'danger', desc: '可能造成停运或安全事故，需立即响应。', trigger: '危急告警 / 抢修派单' }
]

const levelMatrix = [
  { voltage: '110kV', part: '绝缘子', normal: '表面轻微破损', severe: '破损扩大或局部闪络', critical: '断裂、脱落或立即停运风险' },
  { voltage: '220kV', part: '绝缘子/金具', normal: '轻微锈蚀或表面磨损', severe: '承力部位锈蚀、断股数量增加', critical: '耐张段断股、放电痕迹或强热斑' },
  { voltage: '500kV', part: '导线/通道', normal: '轻微污染或异物远离带电体', severe: '外力破坏接近保护区', critical: '导线损伤、强热斑或跨越物风险' }
]

const gateRules = [
  { name: '素材证据类', items: [
    { name: '素材绑定航点、时间、GPS', type: '一票否决', module: '素材管理' },
    { name: '不合格素材已退回重拍', type: '一般预警', module: '素材管理' }
  ] },
  { name: '定级合规类', items: [
    { name: '所有缺陷完成人工正式定级', type: '一票否决', module: 'AI复核' },
    { name: '定级依据符合DL/T标准', type: '一般预警', module: '知识库/规则' },
    { name: '危急/严重缺陷二次确认', type: '一票否决', module: '权限体系' }
  ] },
  { name: '处置闭环类', items: [
    { name: '每条缺陷匹配处置建议', type: '一票否决', module: '工单/SLA' },
    { name: '责任班组与SLA匹配正确', type: '一般预警', module: '移动工单' }
  ] },
  { name: '审计留痕类', items: [
    { name: '复核、定级、修改全程留痕', type: '一票否决', module: '安全审计' },
    { name: '发布人具备对应权限', type: '一票否决', module: '权限矩阵' }
  ] }
]

const redlineRules = [
  { name: 'AI只给建议权', desc: 'AI建议不得直接替代人工正式定级、报告发布和工单闭环。' },
  { name: '高危必二次确认', desc: '危急、规则停启、模型回滚、报告发布必须填写原因并留痕。' },
  { name: '降级不降安全标准', desc: '异常降级只保障连续性，不允许降低人工兜底和质量门禁。' }
]

const fusionRules = [
  { name: '多源素材采集', desc: '可见光、红外、视频和铭牌OCR按航点、GPS、时间绑定。' },
  { name: '分模型独立推理', desc: '各模型输出置信度、缺陷类型和证据框，不互相覆盖。' },
  { name: '证据链合并', desc: '同一航点结果合并为统一缺陷记录，冲突进入人工复核。' }
]

const routeRules = [
  { name: '最小安全距离', value: '导线≥25m / 跨越物≥30m', desc: '距离不足自动告警，建议抬升或外扩绕行。' },
  { name: '禁飞区校验', value: '强制绕行 / 禁止生成', desc: '穿越施工禁飞区、变电站保护边界时禁止生成航线。' },
  { name: '天气适航阈值', value: '风速≤8m/s / 能见度≥5km', desc: '超阈值时提示延期或缩短航段。' }
]

const rules = ref([
  { id: 'R-THR-006', name: '成本驱动阈值校准', category: '置信度规则', version: '2026.06', owner: 'AI管理员', status: '生效', scope: '全局规则', effectiveAt: '2026-06-20', detail: '按漏检成本、误检成本、人审负荷计算推荐阈值。', history: ['v2026.05：经验阈值', 'v2026.06：引入成本测算'], prev: '危急0.70 / 严重0.82 / 一般0.90', current: '危急0.60 / 严重0.75 / 一般0.92' },
  { id: 'R-SLA-004', name: '缺陷定级SLA', category: 'SLA与分级', version: '2026.06', owner: '运维负责人', status: '生效', scope: '全电压等级', effectiveAt: '2026-06-18', detail: '一般7日、严重24小时、危急4小时派单。', history: ['v2026.06：统一SLA触发规则'], prev: '仅文案说明', current: '联动工单、告警、报告门禁' },
  { id: 'R-REPORT-009', name: '报告质量门禁', category: '质量门禁规则', version: '2026.06', owner: '运维负责人', status: '生效', scope: '全部报告', effectiveAt: '2026-06-20', detail: '素材、定级、处置、审计四类门禁分层校验。', history: ['v2026.06：加入一票否决规则'], prev: '零散勾选项', current: '分层门禁 + 修复入口' },
  { id: 'R-RISK-002', name: '高危强制复核', category: '安全红线规则', version: '2026.06', owner: '安全负责人', status: '锁定生效', scope: '全系统', effectiveAt: '2026-06-16', detail: '高危建议必须人工复核，不允许自动定级。', history: ['v2026.06：纳入红线锁定'], prev: '普通规则', current: '双审锁定' },
  { id: 'R-FUSION-012', name: '多模型融合优先级', category: '多模型融合规则', version: '2026.06', owner: 'AI管理员', status: '生效', scope: '可见光/红外/视频/OCR', effectiveAt: '2026-06-22', detail: '红外异常优先，冲突转人工复核。', history: ['v2026.06：补齐红外优先级'], prev: '单模型证据', current: '多源融合证据链' },
  { id: 'R-ROUTE-010', name: '禁飞与适航校验', category: '航线安全规则', version: '2026.06', owner: '运维负责人', status: '生效', scope: '航线规划', effectiveAt: '2026-06-21', detail: '安全距离、禁飞区、天气适航统一配置。', history: ['v2026.06：接入航线规划页'], prev: '页面私有规则', current: '规则中心统一管理' }
])

const activeRuleVersion = computed(() => rules.value.find((r) => r.status.includes('生效'))?.version || '2026.06')
const costBars = computed(() => {
  const miss = Math.round((0.95 - thresholdDraft.critical) * 120)
  const falsePositive = Math.round((thresholdDraft.minor - 0.5) * 80)
  const total = Math.round((miss * 1.8 + falsePositive * 0.8) / 2)
  return [
    { name: '漏检成本', value: `${miss}万/年`, width: Math.min(100, miss), color: 'red', desc: '危急阈值越高，漏检成本越高。' },
    { name: '误检成本', value: `${falsePositive}小时/月`, width: Math.min(100, falsePositive), color: 'yellow', desc: '一般阈值越低，人审与标注成本越高。' },
    { name: '综合成本', value: `${total}指数`, width: Math.min(100, total), color: 'green', desc: '综合成本最低点作为推荐阈值参考。' }
  ]
})
const impact = computed(() => {
  const workload = thresholdDraft.critical < thresholds.critical ? `增加约 ${Math.round((thresholds.critical - thresholdDraft.critical) * 240)}%` : '基本持平'
  const miss = thresholdDraft.critical < thresholds.critical ? `下降约 ${Math.round((thresholds.critical - thresholdDraft.critical) * 160)}%` : '无明显改善'
  const loss = thresholdDraft.critical < thresholds.critical ? '预计收益需结合实际成本验证' : '待运行数据验证'
  return { workload, miss, loss }
})
const effectMetrics = [
  { name: '人审平均耗时', value: '待实测' },
  { name: '误检率', value: '待实测' },
  { name: '漏检率', value: '待实测' },
  { name: '高危召回目标', value: '待定义' },
  { name: 'SLA达标率', value: '待实测' }
]
const templates = ['110kV输电线路规则包', '220kV输电线路规则包', '500kV输电线路规则包']

const openThresholdPanel = (key = '') => {
  thresholdDraft.critical = thresholds.critical
  thresholdDraft.severe = thresholds.severe
  thresholdDraft.minor = thresholds.minor
  ruleChange.reason = key ? `调整${key}阈值，基于近期漏检/误检成本校准。` : ''
  showThresholdPanel.value = true
}
const submitThresholdChange = () => {
  if (!ruleChange.reason.trim()) { store.notify('规则变更原因必填', 'warn'); return }
  const before = `危急${thresholds.critical.toFixed(2)} / 严重${thresholds.severe.toFixed(2)} / 一般${thresholds.minor.toFixed(2)}`
  thresholds.critical = Number(thresholdDraft.critical)
  thresholds.severe = Number(thresholdDraft.severe)
  thresholds.minor = Number(thresholdDraft.minor)
  const after = `危急${thresholds.critical.toFixed(2)} / 严重${thresholds.severe.toFixed(2)} / 一般${thresholds.minor.toFixed(2)}｜${ruleChange.scope}`
  const status = ruleChange.scope.includes('全局') ? '待运维主管二次确认' : '灰度中'
  rules.value.unshift({ id: `R-THR-${Date.now().toString().slice(-4)}`, name: '置信度阈值变更', category: '置信度规则', version: '2026.07-草案', owner: store.role, status, scope: ruleChange.scope, effectiveAt: '提交后生效', detail: ruleChange.reason, history: [`${before} → ${after}`], prev: before, current: after })
  store.auditLog('调整规则阈值', 'AI规则配置中心', before, after, ruleChange.reason)
  store.notify(status.includes('待') ? '规则变更已提交双审' : '规则灰度已创建')
  showThresholdPanel.value = false
}
const selectRule = (row) => { selectedRule.value = row }
const openScenario = (row) => {
  const map = { 'R-THR': 'review', 'R-SLA': 'mobile', 'R-REPORT': 'report', 'R-RISK': 'audit', 'R-FUSION': 'governance', 'R-ROUTE': 'route' }
  const target = Object.entries(map).find(([prefix]) => row.id.startsWith(prefix))?.[1] || 'rules'
  router.push({ name: target })
}
const openRollback = (row) => { rollbackRule.value = row; rollbackReason.value = '' }
const submitRollback = () => {
  if (!rollbackReason.value.trim()) { store.notify('回滚原因必填', 'warn'); return }
  const row = rollbackRule.value
  row.status = '已回滚至上一稳定版'
  row.version = `${row.version}-rollback`
  store.auditLog('回滚规则版本', 'AI规则配置中心', row.current, row.prev, rollbackReason.value)
  store.notify(`${row.id} 已回滚并写入审计`)
  rollbackRule.value = null
}
const createGreyRelease = () => {
  greyReleaseStatus.value = `${greyRelease.line}｜${greyRelease.team} 规则灰度已提交，观察误检率、人审负荷和召回率。`
  rules.value.unshift({ id: `R-GRAY-${Date.now().toString().slice(-4)}`, name: '规则灰度发布', category: '置信度规则', version: '2026.07-灰度', owner: store.role, status: '灰度中', scope: `${greyRelease.line}/${greyRelease.team}`, effectiveAt: '即时灰度', detail: greyReleaseStatus.value, history: ['创建灰度试点'], prev: '全局规则', current: greyReleaseStatus.value })
  store.auditLog('创建规则灰度', 'AI规则配置中心', '-', greyReleaseStatus.value, '先试点后全量上线，降低规则变更风险')
  store.notify('规则灰度已创建')
}
const triggerRuleAlert = () => {
  const alert = { id: `AL-RULE-${Date.now().toString().slice(-4)}`, level: '严重', source: 'AI规则配置', title: '一般缺陷阈值运行后误检率突增', status: '待处理', owner: 'AI管理员', response: '0m', timeout: false }
  store.alerts.unshift(alert)
  store.auditLog('触发规则异常告警', 'AI规则配置中心', '-', alert.id, alert.title)
  store.notify('规则异常告警已同步至统一告警中心')
}
const applyTemplate = (tpl) => {
  store.auditLog('应用场景规则模板', 'AI规则配置中心', '-', tpl, '按电压等级载入规则模板')
  store.notify(`${tpl} 已载入为待审核模板`)
}
const jumpTo = (name) => router.push({ name })
</script>

<style scoped>
.rules-disclaimer{display:flex;gap:12px;align-items:flex-start;border-left:5px solid #f59e0b;background:#fffbeb}.rules-disclaimer b{color:#92400e;white-space:nowrap}.rules-disclaimer span{color:#78350f;line-height:1.65}
.section-gap{margin-top:16px}.rule-hero{display:flex;justify-content:space-between;gap:18px;align-items:flex-start}.rule-hero h3{font-size:22px;margin:10px 0}.hero-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;min-width:300px}.tabbar{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-top:16px}.tab-btn{border:1px solid var(--line);background:#fff;border-radius:14px;padding:12px;text-align:left;cursor:pointer}.tab-btn b,.tab-btn small{display:block}.tab-btn small{color:#667085;margin-top:4px}.tab-btn.active{border-color:var(--blue);box-shadow:0 0 0 3px #dbeafe;background:#f8fbff}.threshold-grid,.sla-grid,.gate-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.threshold-card,.sla-card,.gate-group,.route-rule,.fusion-step,.locked-rule,.compare-box{border:1px solid var(--line);border-radius:16px;padding:14px;background:#fff}.threshold-card strong,.sla-card strong{display:block;font-size:24px;margin:8px 0;color:#0f172a}.threshold-card.critical{border-left:4px solid var(--red)}.threshold-card.severe{border-left:4px solid var(--yellow)}.threshold-card.minor{border-left:4px solid var(--blue)}.cost-line{margin:14px 0}.cost-head{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:7px}.scope-panel{margin-top:16px;padding:14px;border:1px solid #fde68a;border-radius:16px;background:rgba(255,255,255,.62)}.scope-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.scope-grid.one{grid-template-columns:1fr}.scope-grid label,.full-label{font-size:12px;color:#475467;font-weight:800;display:block}.scope-grid select,.full-label select,.full-label textarea,.slider-block input[type="number"]{width:100%;margin-top:6px}.sla-card.ok{background:#f0fdf4}.sla-card.warn{background:#fffbeb}.sla-card.danger{background:#fff1f0}.matrix-table{margin-top:14px}.link-list{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 16px}.gate-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.gate-item{border-top:1px solid var(--line);padding-top:10px;margin-top:10px}.gate-item b,.gate-item small{display:block;margin-top:6px}.locked-rule{margin-top:10px;background:#fff7f7}.locked-rule b,.locked-rule span{display:block;margin-bottom:8px}.fusion-step{margin-bottom:12px;background:#f8fbff}.route-rule{margin-bottom:12px}.link-button{border:0;background:none;color:#175cd3;font-weight:900;cursor:pointer;padding:0}.metric-row{display:flex;justify-content:space-between;border-bottom:1px solid var(--line);padding:9px 0}.template-list{display:flex;flex-wrap:wrap;gap:8px}.drawer-mask{position:fixed;inset:0;background:rgba(15,23,42,.28);z-index:40;display:flex;justify-content:flex-end}.drawer{width:min(560px,94vw);height:100vh;overflow:auto;border-radius:18px 0 0 18px}.slider-block{border:1px solid var(--line);border-radius:14px;padding:12px;margin:10px 0}.slider-block input[type="range"]{width:100%;display:block;margin:8px 0}.impact-panel,.info-grid,.mini{border:1px solid var(--line);border-radius:14px;padding:12px;margin:12px 0;background:#f8fafc}.info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.info-grid span{display:block;color:#667085;font-size:12px}.timeline li{margin:8px 0;color:#475467}.compare-box{min-height:140px}.toolbar{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap}textarea{width:100%;margin-top:8px}.full-label{margin-top:12px}.bar i{transition:width .25s ease}@media(max-width:1160px){.rule-hero{display:block}.hero-actions{justify-content:flex-start;min-width:0}.tabbar,.threshold-grid,.sla-grid,.gate-grid,.scope-grid{grid-template-columns:1fr}.drawer{width:100%;border-radius:0}.info-grid{grid-template-columns:1fr}}
</style>
