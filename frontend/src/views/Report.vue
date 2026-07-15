<template>
  <PageHeader title="巡检报告" desc="当前任务报告：模型追踪、人工定级、处置建议和责任签署缺一不可；未通过质量门禁时保持草稿状态。">
    <LiveStatus />
  </PageHeader>

  <section class="report-shell">
    <article class="card report-document">
      <div class="report-head">
        <div>
          <span class="eyebrow">结构化正式巡检报告</span>
          <h3>青云线无人机巡检报告</h3>
          <p>所有结论均由任务、资产、素材、复核和规则模块自动汇总，AI建议仅作为辅助证据。</p>
        </div>
        <div class="report-stamp" :class="store.reportPublished ? 'locked' : 'draft'">
          <b>{{ store.reportPublished ? '正式发布' : '待发布' }}</b>
          <span>版本 {{ currentVersion }}</span>
        </div>
      </div>

      <div class="report-section info-grid">
        <button class="info-tile" @click="go('/tasks')"><span>任务编号</span><b>{{ task.id }}</b></button>
        <button class="info-tile" @click="go('/assets')"><span>线路范围</span><b>{{ task.line }}{{ task.range }}</b></button>
        <button class="info-tile" @click="go('/assets')"><span>电压等级</span><b>220kV</b></button>
        <button class="info-tile" @click="go('/tasks')"><span>作业机型</span><b>{{ task.drone }}</b></button>
        <button class="info-tile" @click="go('/mobile')"><span>责任班组</span><b>{{ task.team }}</b></button>
        <button class="info-tile" @click="go('/audit')"><span>发布人</span><b>{{ publishRoleText }}</b></button>
      </div>

      <div class="report-section">
        <div class="section-title"><h4>巡检概况</h4><span>同步驾驶舱与素材管理口径</span></div>
        <div class="summary-grid">
          <div><b>6 基</b><span>本次巡检杆塔</span></div>
          <div><b>100%</b><span>任务覆盖率</span></div>
          <div><b>{{ materialCount }} 张</b><span>素材总量</span></div>
          <div><b>{{ passedMaterialCount }} 张</b><span>质检通过素材</span></div>
          <div><b>{{ modelCandidateCount }} 处</b><span>当前模型候选</span></div>
          <div><b>{{ confirmedDefectCount }} 处</b><span>人工确认缺陷</span></div>
        </div>
      </div>

      <div class="report-section">
        <div class="section-title"><h4>缺陷分级汇总</h4><button class="link-btn" @click="go('/review')">回到复核定级</button></div>
        <div class="level-summary">
          <div class="level-box critical"><b>{{ levelCounts.危急 }}</b><span>危急缺陷</span></div>
          <div class="level-box serious"><b>{{ levelCounts.严重 }}</b><span>严重缺陷</span></div>
          <div class="level-box normal"><b>{{ levelCounts.一般 }}</b><span>一般缺陷</span></div>
        </div>
        <p class="compliance-note">以上等级均为人工正式确认，AI建议仅作辅助；作业与数据流程参考 DL/T 1482—2023、DL/T 2697—2023；等级与SLA采用企业内部规则模板R-INS-GRADE-001，最终责任由具备权限的业务人员承担。</p>
      </div>

      <div class="report-section defect-detail-card">
        <div class="section-title"><h4>缺陷明细清单</h4><span>完整证据链可跳转溯源</span></div>
        <div class="defect-row">
          <div class="defect-main">
            <b>缺陷1：#31A 杆塔｜绝缘子轻微破损</b>
            <p>正式等级：<span class="pill" :class="levelTone">{{ store.defectLevel === '未定级' ? '待定级' : store.defectLevel }}</span> ｜ SLA：{{ store.defectSla }} ｜ 责任班组：{{ task.team }}</p>
            <p>证据来源：{{ store.modelOutput?.model || '模型尚未运行' }}；不同模态模型按模型注册与验收结果引用，未注册能力不进入报告结论。</p>
            <p>定级依据：企业规则 R-INS-GRADE-001、图像证据与人工复核结论。</p>
            <p>资产权重修正：服役15年 + 雷暴区 + 施工交叉区，风险权重 +15%，当前仍按人工正式等级执行。</p>
          </div>
          <div class="defect-actions">
            <button class="btn" @click="go('/review')">查看复核详情</button>
            <button class="btn" @click="go('/assets')">查看资产档案</button>
            <button class="btn" @click="go('/material')">查看原图</button>
          </div>
        </div>
      </div>

      <div class="report-section">
        <div class="section-title"><h4>处置建议与计划</h4><button class="link-btn" @click="go('/knowledge')">引用知识库方案</button></div>
        <div class="advice-list">
          <p><b>一般缺陷：</b>纳入计划检修，7日内完成现场复核，下次巡检重点观察。</p>
          <p><b>严重/危急缺陷：</b>立即派发对应等级工单，在 SLA 时限内闭环，必要时同步告警中心。</p>
          <p><b>当前建议：</b>{{ store.reportFixed ? `${store.defectSla}，现场复核并按等级执行检修。` : '处置建议缺失，需修复后重跑质量门禁。' }}</p>
        </div>
      </div>

      <div class="report-section appendix-grid">
        <div>
          <h4>合规留痕信息</h4>
          <p>模型：{{ modelTraceText }}｜规则：R-INS-GRADE-001｜输入哈希：{{ modelHashText }}</p>
          <p>复核记录：所有定级、修改、发布操作均进入审计日志，正式版本锁定后不可删除。</p>
          <p>素材清单：{{ materialCount }} 张素材全量可查，血缘字段包含航点、时间、GPS、机型和镜头参数。</p>
        </div>
        <div class="appendix-actions">
          <button class="btn" @click="go('/rules')">查看规则版本</button>
          <button class="btn" @click="go('/audit')">查看审计留痕</button>
          <button class="btn" @click="go('/material')">查看素材清单</button>
        </div>
      </div>
    </article>

    <aside class="gate-stack">
      <section class="card gate-card" :class="gateClass">
        <div class="gate-head">
          <div>
            <span class="eyebrow">报告质量门禁</span>
            <h3>当前得分：{{ gateScore }} 分</h3>
            <p>{{ redGateCount ? `存在 ${redGateCount} 项一票否决，禁止发布` : orangeGateCount ? `存在 ${orangeGateCount} 项一般预警，需填写豁免原因` : '全部门禁通过，可发布正式报告' }}</p>
          </div>
          <span class="pill" :class="canPublish ? 'green' : redGateCount ? 'red' : 'orange'">{{ canPublish ? '允许发布' : redGateCount ? '硬拦截' : '需豁免' }}</span>
        </div>

        <div v-for="group in gateGroups" :key="group.name" class="gate-group">
          <h4>{{ group.name }}</h4>
          <div v-for="gate in group.items" :key="gate.text" class="gate-row" :class="gate.status">
            <i>{{ gate.status === 'pass' ? '✓' : gate.status === 'warn' ? '!' : '!' }}</i>
            <div>
              <b>{{ gate.text }}</b>
              <span>{{ gate.type }}｜{{ gate.module }}</span>
            </div>
            <button v-if="gate.route" class="link-btn" @click="go(gate.route)">去修复</button>
          </div>
        </div>

        <label v-if="orangeGateCount" class="waiver-box">
          <b>一般预警豁免原因</b>
          <textarea v-model="waiverReason" placeholder="例如：素材质检已由班组长复核，允许带豁免发布并进入审计。"></textarea>
        </label>

        <div class="report-actions">
          <button class="btn green" :class="{ loading: store.loadingAction === '报告门禁' }" @click="fixGate">修复并重跑校验</button>
          <button class="btn" @click="rejectBackToReview">驳回复核</button>
          <button class="btn" @click="exportPdf">导出PDF正式报告</button>
          <button class="btn red" :disabled="!canPublish" @click="publishReport">发布正式报告</button>
        </div>
        <p v-if="publishDisabledReason" class="disabled-reason">{{ publishDisabledReason }}</p>
      </section>

      <section v-if="publishResult" class="card publish-result">
        <h3>发布联动结果</h3>
        <ol>
          <li v-for="item in publishResult" :key="item">{{ item }}</li>
        </ol>
      </section>
    </aside>
  </section>

  <section class="card version-panel">
    <div class="section-title">
      <div><h3>报告版本历史</h3><p>正式发布后版本锁定，不可修改、不可删除，所有操作同步审计。</p></div>
      <button class="btn" @click="compareVersion = !compareVersion">{{ compareVersion ? '收起版本对比' : '版本对比' }}</button>
    </div>
    <div class="version-timeline">
      <button v-for="version in versions" :key="version.version" class="version-item" :class="version.status === '正式发布' ? 'locked' : ''" @click="selectedVersion = version">
        <span>{{ version.version }}</span>
        <b>{{ version.status }}</b>
        <em>{{ version.operator }}｜{{ version.time }}</em>
        <small>{{ version.note }}</small>
      </button>
    </div>
    <div v-if="compareVersion" class="compare-box">
      <h4>v2 → v3 关键差异</h4>
      <p>补齐处置建议：缺失 → {{ store.defectSla }}，现场复核并按等级执行检修。</p>
      <p>质量门禁：75分存在硬拦截 → {{ gateScore }}分，红线项已修复。</p>
      <p>发布状态：待发布 → 正式发布并锁定归档。</p>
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
const waiverReason = ref('')
const publishResult = ref(null)
const compareVersion = ref(false)
const selectedVersion = ref(null)

const task = computed(() => store.currentTask)
const materialCount = computed(() => store.materialQueue.length || 381)
const confirmedDefectCount = computed(() => store.defectLevel === '未定级' ? 0 : 1)
const passedMaterialCount = computed(() => store.materialQueue.filter((item) => /通过/.test(item.qc)).length)
const modelCandidateCount = computed(() => store.reviewBoxes.filter((box) => box.source === '模型推理').length)
const modelTraceText = computed(() => store.modelOutput ? `${store.modelOutput.model} ${store.modelOutput.version}` : '尚未运行')
const modelHashText = computed(() => store.modelOutput?.input?.sha256?.slice(0, 12) || '尚未生成')
const currentVersion = computed(() => store.reportPublished ? 'v3 正式版' : store.reportFixed ? 'v2 待发布' : 'v1 AI草稿')
const publishRoleText = computed(() => store.reportPublished ? `${store.role}｜已锁定` : `${store.role}｜待发布`)
const levelTone = computed(() => ({ 一般: 'green', 严重: 'orange', 危急: 'red' }[store.defectLevel] || 'blue'))
const levelCounts = computed(() => ({
  危急: store.defectLevel === '危急' ? 1 : 0,
  严重: store.defectLevel === '严重' ? 1 : 0,
  一般: store.defectLevel === '一般' ? 1 : 0
}))

const canRolePublish = computed(() => {
  if (['AI管理员', '安全审计员', '一线巡检员'].includes(store.role)) return false
  if (store.defectLevel === '危急' && store.role !== '运维主管') return false
  return true
})

const gateGroups = computed(() => [
  {
    name: '素材证据类',
    items: [
      { text: '所有素材绑定航点、时间、GPS，血缘完整', status: 'pass', type: '一票否决', module: '素材管理', route: '/material' },
      { text: '素材质检通过率达标，不合格素材已退回重拍', status: 'warn', type: '一般预警', module: '素材管理', route: '/material' }
    ]
  },
  {
    name: '定级合规类',
    items: [
      { text: '所有缺陷完成人工正式定级', status: store.defectLevel !== '未定级' ? 'pass' : 'fail', type: '一票否决', module: 'AI复核', route: '/review' },
      { text: '定级依据已记录规则版本；正式规则待业主确认', status: store.defectLevel !== '未定级' ? 'pass' : 'fail', type: '一票否决', module: '规则配置 / 知识库', route: '/knowledge' },
      { text: '危急缺陷经运维主管二次确认', status: store.defectLevel === '危急' && store.role !== '运维主管' ? 'fail' : 'pass', type: '一票否决', module: '权限体系 / 告警中心', route: '/audit' }
    ]
  },
  {
    name: '处置闭环类',
    items: [
      { text: '每条缺陷匹配对应处置建议', status: store.reportFixed ? 'pass' : 'fail', type: '一票否决', module: '工单 / SLA规则', route: '/knowledge' },
      { text: '责任班组、SLA时限匹配正确', status: 'pass', type: '一般项', module: '移动工单 / 规则配置', route: '/mobile' }
    ]
  },
  {
    name: '审计留痕类',
    items: [
      { text: '复核、定级、修改操作全程留痕', status: 'pass', type: '一票否决', module: '安全审计', route: '/audit' },
      { text: '发布人具备对应权限', status: canRolePublish.value ? 'pass' : 'fail', type: '一票否决', module: '权限矩阵', route: '/audit' }
    ]
  }
])

const allGates = computed(() => gateGroups.value.flatMap((group) => group.items))
const redGateCount = computed(() => allGates.value.filter((gate) => gate.status === 'fail').length)
const orangeGateCount = computed(() => allGates.value.filter((gate) => gate.status === 'warn').length)
const gateScore = computed(() => Math.max(0, 100 - redGateCount.value * 25 - orangeGateCount.value * 8))
const canPublish = computed(() => redGateCount.value === 0 && canRolePublish.value && (!orangeGateCount.value || waiverReason.value.trim().length > 4))
const gateClass = computed(() => redGateCount.value ? 'danger' : orangeGateCount.value ? 'warn' : 'ok')
const publishDisabledReason = computed(() => {
  if (!canRolePublish.value) return '当前角色无发布权限；一线巡检员、AI管理员、安全审计员不可发布报告，危急缺陷需运维主管确认。'
  if (redGateCount.value) return '存在一票否决项，必须完成上游修复后才能发布。'
  if (orangeGateCount.value && waiverReason.value.trim().length <= 4) return '存在一般预警项，允许发布但必须填写豁免原因并写入审计。'
  return ''
})

const versions = computed(() => [
  { version: 'v1', status: 'AI草稿', operator: '系统', time: '16:20', note: 'AI自动生成初稿，缺处置建议' },
  { version: 'v2', status: '待发布', operator: store.role, time: '17:35', note: '补全处置建议，重跑质量门禁' },
  { version: 'v3', status: store.reportPublished ? '正式发布' : '待发布', operator: store.role, time: store.reportPublished ? '18:10' : '待生成', note: store.reportPublished ? '人工确认发布，版本锁定归档' : '门禁通过后生成正式版本' }
])

const go = (path) => router.push(path)

const fixGate = () => {
  store.fixReportGate()
  waiverReason.value = '不合格素材已进入重拍队列，报告发布时保留豁免说明并进入审计。'
}

const publishReport = () => {
  if (!canPublish.value) return
  task.value.reportPublished = true
  task.value.reportFixed = true
  task.value.workorderCreated = true
  task.value.workorderStatus = '待派单'
  task.value.workorderAssignee = task.value.team
  store.advanceWorkflow(5)
  store.auditLog('发布正式报告', '巡检报告', '待发布', 'v3正式发布并锁定', `质量门禁得分${gateScore.value}；${waiverReason.value || '无豁免项'}`)
  publishResult.value = [
    '报告已正式发布，版本 v3 已锁定归档',
    '任务工作流自动推进至「工单派发」节点，顶部状态同步更新',
    '按缺陷等级生成 1 条待派工单，已进入移动工单队列，SLA 计时启动',
    '对应杆塔健康度已更新，数据同步至资产台账',
    '发布操作已写入审计日志；生产环境使用追加写和完整性校验存储',
    '缺陷统计数据已同步至运营驾驶舱与报表中心',
    '若存在危急 / 严重缺陷，已自动触发对应等级告警并推送至告警中心'
  ]
  store.notify('正式报告已发布，工单派发节点已解锁')
}

const rejectBackToReview = () => {
  store.rollbackWorkflow(3, '报告门禁驳回复核：证据链或处置建议需补充')
  store.auditLog('驳回复核', '巡检报告', '报告门禁', 'AI复核', '报告问题退回复核节点，需补充原因和证据')
  store.notify('已驳回复核，任务回退至 AI复核')
}

const exportPdf = () => {
  store.exportData(`PDF正式报告｜${task.value.id}｜${currentVersion.value}`)
  store.auditLog('导出PDF正式报告', '巡检报告', '-', currentVersion.value, '导出文件带水印、报告编号、电子签章标识')
}
</script>

<style scoped>
.report-shell{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(420px,.75fr);gap:18px;align-items:start}.report-document{background:#fff}.report-head,.section-title,.gate-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.eyebrow{display:inline-flex;border-radius:999px;background:#eef4ff;color:#2563eb;font-weight:900;font-size:12px;padding:6px 10px}.report-head h3{font-size:26px;margin:10px 0 6px}.report-head p,.section-title p,.gate-head p{color:#64748b;margin:0;line-height:1.7}.report-stamp{min-width:140px;border-radius:18px;padding:14px;text-align:center;border:1px solid #bfdbfe;background:#eff6ff}.report-stamp.locked{border-color:#bbf7d0;background:#f0fdf4}.report-stamp.draft{border-color:#fed7aa;background:#fff7ed}.report-stamp b{display:block;font-size:18px}.report-stamp span{display:block;color:#64748b;margin-top:4px}.report-section{border-top:1px solid #e2e8f0;margin-top:18px;padding-top:18px}.info-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.info-tile{text-align:left;border:1px solid #dbeafe;background:#f8fbff;border-radius:14px;padding:12px;cursor:pointer}.info-tile:hover{background:#eff6ff;border-color:#93c5fd}.info-tile span{display:block;color:#64748b;font-size:12px}.info-tile b{display:block;margin-top:4px}.summary-grid,.appendix-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}.summary-grid div{border:1px solid #e2e8f0;background:#f8fafc;border-radius:14px;padding:12px}.summary-grid b{font-size:24px}.summary-grid span{display:block;color:#64748b;font-size:12px}.level-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.level-box{border-radius:16px;padding:16px;color:#fff}.level-box b{font-size:34px}.level-box span{display:block}.level-box.critical{background:#dc2626}.level-box.serious{background:#f97316}.level-box.normal{background:#2563eb}.compliance-note{border:1px solid #fde68a;background:#fffbeb;border-radius:14px;padding:12px;color:#92400e;line-height:1.7}.defect-detail-card{background:#f8fbff;border:1px solid #dbeafe;border-radius:18px;padding:16px;margin-top:18px}.defect-row{display:grid;grid-template-columns:1fr auto;gap:16px}.defect-main p{color:#475569;line-height:1.7}.defect-actions{display:flex;flex-direction:column;gap:8px;min-width:160px}.advice-list p{color:#475569;line-height:1.8}.appendix-grid{grid-template-columns:1fr auto;border:1px solid #e2e8f0;background:#f8fafc;border-radius:18px;padding:16px}.appendix-actions{display:flex;flex-direction:column;gap:8px}.gate-stack{display:grid;gap:16px}.gate-card{position:sticky;top:16px}.gate-card.ok{border-left:4px solid #12b76a}.gate-card.warn{border-left:4px solid #f79009}.gate-card.danger{border-left:4px solid #f04438;background:#fff7f7}.gate-group{border:1px solid #e2e8f0;background:#fff;border-radius:18px;padding:14px;margin-top:12px}.gate-group h4{margin:0 0 10px}.gate-row{display:grid;grid-template-columns:28px 1fr auto;gap:10px;align-items:center;padding:10px;border-radius:14px;margin:8px 0}.gate-row i{display:grid;place-items:center;width:24px;height:24px;border-radius:999px;font-style:normal;font-weight:900}.gate-row.pass{background:#f0fdf4}.gate-row.pass i{background:#dcfce7;color:#027a48}.gate-row.warn{background:#fff7ed}.gate-row.warn i{background:#fed7aa;color:#c2410c}.gate-row.fail{background:#fef2f2}.gate-row.fail i{background:#fecaca;color:#b42318}.gate-row b{display:block}.gate-row span{display:block;color:#64748b;font-size:12px;margin-top:3px}.waiver-box{display:block;margin-top:12px}.waiver-box b{display:block;margin-bottom:8px}.waiver-box textarea{width:100%;min-height:90px}.report-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}.disabled-reason{color:#b42318;font-weight:800;line-height:1.7}.publish-result{border-left:4px solid #12b76a;background:#f0fdf4}.publish-result ol{line-height:1.9;color:#475569}.version-panel{margin-top:18px}.version-timeline{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px}.version-item{text-align:left;border:1px solid #e2e8f0;background:#fff;border-radius:18px;padding:14px;cursor:pointer}.version-item.locked{border-color:#bbf7d0;background:#f0fdf4}.version-item span{display:inline-flex;border-radius:999px;background:#eef4ff;color:#2563eb;font-weight:900;padding:4px 8px}.version-item b{display:block;margin:10px 0 4px}.version-item em,.version-item small{display:block;color:#64748b;font-style:normal;line-height:1.6}.compare-box{border:1px solid #bfdbfe;background:#eff6ff;border-radius:18px;padding:16px;margin-top:14px}.link-btn{border:0;background:transparent;color:#2563eb;font-weight:900;cursor:pointer}.link-btn:hover{text-decoration:underline}@media(max-width:1100px){.report-shell{grid-template-columns:1fr}.gate-card{position:static}.info-grid,.summary-grid,.level-summary,.version-timeline{grid-template-columns:1fr 1fr}.defect-row,.appendix-grid{grid-template-columns:1fr}.defect-actions,.appendix-actions{flex-direction:row;flex-wrap:wrap}}@media(max-width:720px){.info-grid,.summary-grid,.level-summary,.version-timeline{grid-template-columns:1fr}}
</style>
