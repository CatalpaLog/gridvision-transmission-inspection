<template>
  <PageHeader title="AI智能复核工作台" desc="上传或选择图片后执行真实像素计算；模型原始输出、规则风险与人工结论严格分离。"><LiveStatus /></PageHeader>

  <section class="card inference-entry">
    <div class="toolbar">
      <div>
        <h3>可验证推理入口</h3>
        <p class="small">默认调用 GridVision Region Detector 开发基线，模型输出用于候选区域发现，并由模型准入与人工复核共同控制业务放行。</p>
      </div>
      <div class="status-row">
        <span class="pill gray">API：{{ store.apiHealth }}</span>
        <span class="pill" :class="statusColor">{{ statusText }}</span>
      </div>
    </div>
    <div class="input-grid focused-input-grid">
      <label class="upload-box">
        <b>上传新素材</b>
        <span>上传后保存到本机素材库；请选择真实采集模态。画布中的伪彩/增强只作用于当前图片，不会换成固定样例。</span>
        <select v-model="uploadModality">
          <option value="可见光">可见光</option>
          <option value="红外热成像">红外热成像</option>
          <option value="紫外放电">紫外放电</option>
          <option value="低照度">低照度</option>
        </select>
        <input type="file" accept="image/png,image/jpeg,image/webp" @change="handleUpload" />
      </label>
      <div class="sample-box current-material-box">
        <b>当前复核素材</b>
        <span>{{ store.reviewImage.name }}</span>
        <small>{{ store.reviewImage.source }}</small>
        <div class="library-tags"><span>采集模态：{{ store.reviewImage.modality || '可见光' }}</span><span>素材ID：{{ store.reviewImage.materialId || store.reviewImage.datasetSampleId || '临时上传' }}</span></div>
        <div class="inline-actions"><button class="btn" @click="goAcceptanceCenter">返回验收中心更换素材</button><button class="btn" @click="libraryOpen = !libraryOpen">{{ libraryOpen ? '收起素材库' : '从素材库更换' }}</button></div>
      </div>
      <div class="run-box">
        <b>推理操作</b>
        <span>推理始终读取当前素材原图；显示模式不会替换素材。</span>
        <div class="inline-actions">
          <button class="btn" @click="checkHealth">检测后端</button>
          <button class="btn green" :disabled="store.inferenceStatus === 'running'" @click="runInference">{{ store.inferenceStatus === 'running' ? '推理中…' : '运行当前素材推理' }}</button>
        </div>
        <p v-if="store.currentInference.error" class="error-text">{{ store.currentInference.error }}</p>
      </div>
    </div>
  </section>

  <section class="card section-gap material-library-panel">
    <div class="toolbar">
      <div>
        <h3>素材工作区</h3>
        <p class="small">仅在需要更换素材时展开；从验收中心跳转过来时，默认直接使用所选素材。</p>
      </div>
      <div class="inline-actions">
        <span class="pill blue">已入库 {{ libraryTotal }} 条</span>
        <span class="pill gray">{{ libraryStorageMode }}｜{{ libraryDatabaseFile }}</span>
        <button class="btn" @click="libraryOpen = !libraryOpen">{{ libraryOpen ? '收起素材库' : '选择系统素材' }}</button>
        <button class="btn yellow" :disabled="libraryLoading" @click="resetWorkspaceLibrary">恢复系统基准数据</button>
      </div>
    </div>
    <template v-if="libraryOpen">
      <div class="library-filters">
        <input v-model="libraryKeyword" placeholder="搜索素材ID或文件名" @keyup.enter="loadMaterialLibrary" />
        <select v-model="librarySourceType"><option value="">全部来源</option><option value="SYSTEM_ASSET">系统基准素材</option><option value="PUBLIC_DATASET">验证数据资产</option><option value="LOCAL_UPLOAD">本机上传素材</option></select>
        <select v-model="libraryRisk"><option value="">全部风险</option><option value="RISK">风险候选</option><option value="NORMAL">正常/困难负样本</option></select>
        <button class="btn dark" :disabled="libraryLoading" @click="loadMaterialLibrary">{{ libraryLoading ? '加载中…' : '查询素材库' }}</button>
      </div>
      <div class="library-grid">
        <article v-for="material in libraryMaterials" :key="material.id" :class="['library-card', { selected: store.reviewImage.materialId === material.id }]">
          <img :src="resolveAssetUrl(material.imageUrl)" :alt="material.name" />
          <div>
            <b>{{ material.name }}</b>
            <small>{{ material.id }}｜{{ material.modality }}</small>
            <p>{{ material.split || '未切分' }}｜{{ material.labelStrength || '未标注' }}｜{{ material.qcStatus }}</p>
            <div class="library-tags"><span>{{ material.sourceType === 'LOCAL_UPLOAD' ? '本机上传' : '系统数据资产' }}</span><span>{{ material.reviewStatus }}</span></div>
            <button class="btn blue" @click="chooseLibraryMaterial(material)">{{ store.reviewImage.materialId === material.id ? '当前素材' : '选择并送入复核' }}</button>
          </div>
        </article>
      </div>
      <p v-if="!libraryMaterials.length && !libraryLoading" class="empty">未找到匹配素材。可以在上方上传本地图片，上传后会自动保存到本机素材库。</p>
    </template>
  </section>

  <div class="split review-layout section-gap">
    <ReviewCanvas @grade="prepareGrade" />
    <div class="result-stack">
      <section class="card model-card">
        <div class="toolbar compact">
          <div><h3>① 模型原始输出</h3><p class="small">只来自图片像素和模型计算，不接收人工等级、资产风险或业务规则回写。</p></div>
          <span class="pill" :class="modelOutput ? 'green' : 'gray'">{{ modelOutput ? '已生成' : '未运行' }}</span>
        </div>
        <template v-if="modelOutput">
          <div class="headline-score">
            <div><small>预测结果</small><b>{{ modelOutput.prediction }}</b></div>
            <div><small>原始分数</small><strong>{{ modelOutput.confidence }}%</strong></div>
          </div>
          <div class="fact-grid">
            <span><b>模型</b>{{ modelOutput.model }} {{ modelOutput.modelVersion }}</span>
            <span><b>建议等级</b>{{ modelOutput.suggestedLevel }}</span>
            <span><b>候选框</b>{{ modelOutput.boxes.length }} 个</span>
            <span><b>推理耗时</b>{{ modelOutput.latencyMs }}ms</span>
            <span><b>输入哈希</b>{{ modelOutput.input.sha256.slice(0, 16) }}</span>
            <span><b>模型阶段</b>{{ modelOutput.modelStage === 'PRODUCTION' ? '生产' : '开发验证' }}</span>
          </div>
          <div class="limitation-box"><b>适用范围</b><span v-for="item in modelOutput.limitations" :key="item">{{ item }}</span></div>
        </template>
        <div v-else class="empty">请先选择样例或上传图片，再点击“运行图片推理”。</div>
      </section>

      <section class="card rule-card">
        <div class="toolbar compact">
          <div><h3>② 规则与资产风险</h3><p class="small">独立业务评分，用于排序和提醒，不得伪装成模型置信度。</p></div>
          <span class="pill yellow">{{ store.ruleRisk.score }}/100｜{{ store.ruleRisk.level }}</span>
        </div>
        <div class="reason-list"><span v-for="reason in store.ruleRisk.reasons" :key="reason">{{ reason }}</span></div>
        <div class="evidence-links">
          <button class="link-card" @click="goRules"><b>阈值策略</b><span>高危低阈值召回 + 强制人工复核</span></button>
          <button class="link-card" @click="goKnowledge"><b>相似案例</b><span>{{ store.currentTask.samples?.length || 0 }} 条回流样本</span></button>
          <button class="link-card" @click="goAlerts"><b>SLA规则</b><span>{{ store.defectSla }}</span></button>
          <button class="link-card" @click="goAudit"><b>审计证据</b><span>模型、规则、人工三层留痕</span></button>
        </div>
      </section>

      <section class="card human-card">
        <div class="toolbar compact">
          <div><h3>③ 人工最终结论</h3><p class="small">具备权限的运检角色承担正式定级和放行责任。</p></div>
          <span class="pill" :class="levelColor(store.defectLevel)">{{ store.defectLevel }}</span>
        </div>
        <p><b>当前人工结论：</b>{{ store.reviewDecision }}</p>
        <p><b>处理SLA：</b>{{ store.defectSla }}</p>
        <p v-if="gradeRiskTip" :class="['risk-tip', gradeRiskClass]">{{ gradeRiskTip }}</p>
        <div class="inline-actions">
          <button class="btn" @click="goKnowledge">关联知识库</button>
          <button class="btn yellow" :disabled="!modelOutput" @click="store.createSampleFromReview">生成Bad Case候选</button>
          <button class="btn green" :disabled="store.defectLevel === '未定级' || !store.reviewAnnotationStatus.ready" @click="store.confirmDefect">确认并进入报告门禁</button>
        </div>
      </section>
    </div>
  </div>

  <div class="grid g2 section-gap decision-grid">
    <section class="card grade-section">
      <div class="toolbar">
        <div><h3>缺陷正式定级</h3><p class="small">SLA与等级矩阵由企业规则中心统一配置，正式定级必须保留人工依据与审批记录。</p></div>
        <span class="pill gray">联动报告门禁 / 工单 / 审计</span>
      </div>
      <div class="standard-basis">
        <b>依据边界</b>
        <span v-for="basis in store.defectStandardBasis" :key="basis.name"><strong>{{ basis.name }}</strong>{{ basis.desc }}</span>
      </div>
      <div class="asset-context-card">
        <b>当前资产上下文</b>
        <span>{{ assetContext.voltage }} {{ assetContext.tower }}｜{{ assetContext.model }}｜服役{{ assetContext.years }}年</span>
        <span>历史缺陷{{ assetContext.defects }}次｜{{ assetContext.weatherZone }} + {{ assetContext.terrain }}</span>
      </div>
      <div :class="['evidence-gate', store.reviewAnnotationStatus.ready ? 'pass' : 'block']">
        <b>问题说明门禁</b>
        <span v-if="store.reviewAnnotationStatus.ready">已完成 {{ store.reviewAnnotationStatus.completed }} 个问题框的问题类型、部位与风险原因说明，可以进入正式定级。</span>
        <span v-else>仍有 {{ store.reviewAnnotationStatus.incomplete }} 个问题框未说明清楚。请先在复核画布中补齐“哪里有问题、为什么有风险”。</span>
      </div>
      <div class="grade-board">
        <button
          v-for="item in gradeOptions"
          :key="item.level"
          :class="['grade-card', item.level, { active: store.defectLevel === item.level, disabled: !canGrade(item.level) }]"
          :disabled="!canGrade(item.level) || !gradeReason.trim() || !store.reviewAnnotationStatus.ready"
          @click="commitGrade(item.level)"
        >
          <b>{{ item.level }}</b><strong>{{ item.sla }}</strong><p>{{ item.rule }}</p><span>触发：{{ item.flow }}</span><em>{{ item.permission }}</em>
        </button>
      </div>
      <label class="reason-box">
        <span>人工定级原因 <i>必填</i></span>
        <textarea v-model="gradeReason" rows="3" placeholder="写明图片证据、资产上下文、等级变化及人工判断理由"></textarea>
      </label>
      <p class="permission-note">当前角色：<b>{{ store.role }}</b>｜{{ currentPermissionNote }}</p>
    </section>

    <section class="card warn history-section">
      <div class="toolbar compact">
        <div><h3>定级与决策时间线</h3><p class="small">人工结论单独记录，不覆盖模型原始输出。</p></div>
        <span class="pill yellow">证据链节点</span>
      </div>
      <div v-if="!store.gradeHistory.length" class="empty small-empty">暂无人工正式定级记录</div>
      <div v-else class="timeline">
        <article v-for="row in store.gradeHistory" :key="`${row.time}-${row.level}`" class="timeline-item">
          <div class="timeline-dot" :class="levelColor(row.level)"></div>
          <div>
            <b>{{ row.level }}</b><span>{{ row.sla }}｜{{ row.operator }}｜{{ row.time }}</span>
            <p>{{ row.basis }}</p>
            <p v-if="row.reason" class="small">原因：{{ row.reason }}</p>
            <div class="row-actions">
              <button @click="goAudit">审计详情</button>
              <button @click="goMobile">工单状态</button>
              <button @click="goReport">报告版本</button>
            </div>
          </div>
        </article>
      </div>
    </section>
  </div>

  <div class="card section-gap matrix-card">
    <div class="toolbar">
      <div><h3>R-INS-GRADE-001 缺陷分级矩阵</h3><p class="small">由运检、质量与安全负责人共同维护版本，规则变更需审批并写入审计记录。</p></div>
      <span class="pill blue">当前任务：{{ store.currentTask.line }} {{ store.currentTask.range }}</span>
    </div>
    <table class="table">
      <thead><tr><th>电压等级</th><th>缺陷部位</th><th>一般</th><th>严重</th><th>危急</th></tr></thead>
      <tbody>
        <tr v-for="row in store.defectLevelMatrix" :key="`${row.voltage}-${row.part}`" :class="{ matched: isMatched(row) }">
          <td>{{ row.voltage }}</td><td>{{ row.part }} <span v-if="isMatched(row)" class="pill green">当前匹配</span></td><td>{{ row.normal }}</td><td>{{ row.serious }}</td><td>{{ row.critical }}</td>
        </tr>
      </tbody>
    </table>
    <p class="small standard-footnote">DL/T 1482—2023用于无人机巡检作业流程，DL/T 2697—2023用于数据采集与处理；缺陷等级和SLA由企业内部规则定义，行业标准用于作业与数据处理口径。</p>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import ReviewCanvas from '../components/ReviewCanvas.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { useTaskStore } from '../stores/taskStore.js'
import { getMaterial, getMaterialBySample, getMaterials, resetMaterialLibrary, resolveAssetUrl } from '../services/api.js'

const store = useTaskStore()
const router = useRouter()
const route = useRoute()
const gradeReason = ref('依据图片证据、资产历史与企业内部规则模板 R-INS-GRADE-001，由人工完成最终定级；该结论不回写模型原始分数。')
const libraryOpen = ref(false)
const libraryLoading = ref(false)
const libraryMaterials = ref([])
const libraryTotal = ref(0)
const libraryStorageMode = ref('等待后端')
const libraryDatabaseFile = ref('app-data/power-inspection.db')
const libraryKeyword = ref('')
const librarySourceType = ref('')
const libraryRisk = ref('')
const uploadModality = ref('可见光')
const assetContext = computed(() => store.assets.find((item) => item.id === 'T-QY-031') || store.assets[0])
const modelOutput = computed(() => store.modelOutput)
const aiSuggestedLevel = computed(() => modelOutput.value?.suggestedLevel || '未运行')
const statusText = computed(() => ({ idle: '待运行', running: '推理中', success: '推理完成', error: '推理失败' }[store.inferenceStatus] || '待运行'))
const statusColor = computed(() => ({ running: 'yellow', success: 'green', error: 'red' }[store.inferenceStatus] || 'gray'))
const gradeOptions = computed(() => [
  { level: '一般', sla: '7日内处理', rule: `轻微表面异常，未见明显放电或结构失效证据。`, flow: '普通工单 / 计划复核', permission: '班组长可确认' },
  { level: '严重', sla: '24小时闭环', rule: `异常扩大、重复出现或结合资产历史需要优先处理。`, flow: '报告门禁 / 优先工单', permission: '班组长可确认并留痕' },
  { level: '危急', sla: '4小时内派单', rule: `疑似断裂、脱落、强放电或存在立即失效风险。`, flow: '危急告警 / 抢修派单', permission: '仅运维主管确认' }
])
const levelOrder = { 未定级: 0, 一般: 1, 严重: 2, 危急: 3, 不建议定级: 0 }
const gradeRiskTip = computed(() => {
  if (store.defectLevel === '未定级' || aiSuggestedLevel.value === '未运行') return ''
  if (levelOrder[store.defectLevel] > levelOrder[aiSuggestedLevel.value]) return '人工等级高于模型建议：已作为高风险人工上调动作留痕。'
  if (levelOrder[store.defectLevel] < levelOrder[aiSuggestedLevel.value]) return '人工等级低于模型建议：正式项目应触发主管二次确认。'
  return '人工等级与模型建议一致，但仍需保留独立理由和责任人。'
})
const gradeRiskClass = computed(() => levelOrder[store.defectLevel] < levelOrder[aiSuggestedLevel.value] ? 'danger-text' : 'warn-text')
const currentPermissionNote = computed(() => ({
  一线巡检员: '仅可提交建议，不可最终确认。',
  班组长: '可确认一般、严重；危急需运维主管。',
  运维主管: '可确认全部等级并审批下调。',
  AI管理员: '只管理模型和样本，不执行正式定级。',
  安全审计员: '只读审计，不修改业务数据。'
}[store.role] || '按角色权限执行'))

const canGrade = (level) => store.role === '运维主管' || (store.role === '班组长' && ['一般', '严重'].includes(level))
const levelColor = (level) => ({ 危急: 'red', 严重: 'yellow', 一般: 'green' }[level] || 'gray')
const loadMaterialLibrary = async () => {
  libraryLoading.value = true
  try {
    const result = await getMaterials({ keyword: libraryKeyword.value, sourceType: librarySourceType.value, risk: libraryRisk.value, limit: 24 })
    libraryMaterials.value = result.materials || []
    libraryTotal.value = result.total || 0
    libraryStorageMode.value = result.storageMode === 'sqlite' ? 'SQLite本机库' : 'JSON兼容库'
    libraryDatabaseFile.value = result.databaseFile || 'app-data/power-inspection.db'
  } catch (error) {
    store.notify(`素材库加载失败：${error.message}`, 'warn')
  } finally {
    libraryLoading.value = false
  }
}
const chooseLibraryMaterial = (material) => {
  store.selectLibraryMaterial(material)
  store.notify(`已选择系统素材：${material.name}`)
}
const resetWorkspaceLibrary = async () => {
  if (!window.confirm('将删除本机上传素材并恢复137条系统基准素材，是否继续？')) return
  libraryLoading.value = true
  try {
    await resetMaterialLibrary({ operator: store.role, reason: '标准运行前恢复标准素材库' })
    libraryKeyword.value = ''
    librarySourceType.value = ''
    libraryRisk.value = ''
    await loadMaterialLibrary()
    store.selectSystemImage('insulator_damage.jpg')
    store.notify('素材库已恢复为标准运行数据')
  } catch (error) {
    store.notify(`素材库重置失败：${error.message}`, 'warn')
  } finally {
    libraryLoading.value = false
  }
}
const restoreMaterialFromRoute = async () => {
  const materialId = String(route.query.materialId || '')
  const sampleId = String(route.query.datasetSampleId || '')
  if (materialId) {
    try {
      const result = await getMaterial(materialId)
      if (result.material) { store.selectLibraryMaterial(result.material); return }
    } catch { /* continue to sample lookup */ }
  }
  if (!sampleId) return
  const candidates = [sampleId, sampleId.replace(/^strong_/, '')]
  for (const candidate of candidates) {
    try {
      const result = await getMaterialBySample(candidate)
      if (result.material) { store.selectLibraryMaterial(result.material); return }
    } catch { /* try next candidate */ }
  }
}
const handleUpload = async (event) => {
  const file = event.target.files?.[0]
  if (!file) return
  await store.uploadReviewImage(file, uploadModality.value)
  await loadMaterialLibrary()
}
const checkHealth = async () => {
  try { await store.checkApiHealth(); store.notify('后端与本地推理运行时正常') }
  catch { store.notify('后端未启动，请在项目根目录执行 npm run dev', 'warn') }
}
const runInference = async () => {
  try { await store.runCurrentInference() }
  catch { /* store already displays error */ }
}
const prepareGrade = (level) => {
  if (!store.reviewAnnotationStatus.ready) { store.notify('请先补齐所有问题框的问题类型、问题部位和风险原因', 'warn'); return }
  if (!canGrade(level)) { store.notify(`${store.role}无权确认${level}等级`, 'warn'); return }
  commitGrade(level)
}
const commitGrade = async (level) => {
  if (!store.reviewAnnotationStatus.ready) { store.notify('问题说明门禁未通过，暂不能正式定级', 'warn'); return }
  if (!gradeReason.value.trim()) { store.notify('请先填写人工定级原因', 'warn'); return }
  store.setDefectLevel(level, gradeReason.value.trim())
  try { await store.syncHumanDecision(level, gradeReason.value.trim()) } catch { /* local decision remains and API failure is surfaced */ }
}
const isMatched = (row) => row.voltage === assetContext.value.voltage && row.part.includes('绝缘子')
const goKnowledge = () => { store.viewDefectStandard('R-INS-GRADE-001'); router.push('/knowledge') }
const goRules = () => router.push('/rules')
const goAlerts = () => router.push('/alerts')
const goAudit = () => router.push('/audit')
const goMobile = () => router.push('/mobile')
const goReport = () => router.push('/report')
const goAcceptanceCenter = () => router.push({ path: '/aicenter', query: { tab: 'data' } })

onMounted(async () => {
  store.checkApiHealth().catch(() => {})
  await restoreMaterialFromRoute()
  await loadMaterialLibrary()
})
watch(() => [route.query.materialId, route.query.datasetSampleId], restoreMaterialFromRoute)
</script>

<style scoped>
.section-gap{margin-top:16px}.material-library-panel{background:linear-gradient(135deg,#f8fbff,#fff)}.library-filters{display:grid;grid-template-columns:1.5fr 1fr 1fr auto;gap:10px;margin:12px 0}.library-filters input,.library-filters select{border:1px solid #dbe4f0;border-radius:12px;padding:10px;background:#fff}.library-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.library-card{border:1px solid #dbe4f0;border-radius:16px;overflow:hidden;background:#fff}.library-card.selected{box-shadow:inset 0 0 0 2px #2563eb}.library-card img{width:100%;height:130px;object-fit:contain;background:#0f172a;display:block}.library-card>div{padding:10px;display:grid;gap:6px}.library-card b,.library-card small{display:block}.library-card small{color:#64748b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.library-card p{margin:0;color:#475569;font-size:12px}.library-tags{display:flex;gap:6px;flex-wrap:wrap}.library-tags span{background:#f1f5f9;border-radius:999px;padding:4px 7px;font-size:11px;color:#475569}.inference-entry{background:linear-gradient(135deg,#f8fbff,#fff)}.status-row,.inline-actions,.sample-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.input-grid{display:grid;grid-template-columns:1.05fr 1.35fr 1fr;gap:12px}.upload-box,.sample-box,.run-box{border:1px solid #dbe4f0;border-radius:18px;padding:14px;background:#fff;display:grid;gap:9px}.upload-box input,.upload-box select{width:100%}.upload-box select{border:1px solid #dbe4f0;border-radius:12px;padding:9px;background:#fff}.focused-input-grid{grid-template-columns:1fr 1.25fr 1fr}.current-material-box small{color:#64748b;word-break:break-all}.upload-box span,.run-box span{font-size:13px;color:#64748b}.error-text{color:#b91c1c;font-weight:800}.review-layout{align-items:start}.result-stack{display:grid;gap:12px}.compact{align-items:flex-start}.model-card{border-top:4px solid #ef4444}.rule-card{border-top:4px solid #f59e0b}.human-card{border-top:4px solid #22c55e}.headline-score{display:grid;grid-template-columns:1.5fr 1fr;gap:10px;margin:12px 0}.headline-score>div{background:#f8fafc;border-radius:16px;padding:13px;display:grid;gap:4px}.headline-score small{color:#64748b}.headline-score b{font-size:20px}.headline-score strong{font-size:28px;color:#dc2626}.fact-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.fact-grid span{display:grid;gap:3px;border:1px solid #e2e8f0;border-radius:13px;padding:9px;color:#475569;font-size:12px}.fact-grid b{color:#0f172a}.limitation-box,.reason-list{display:grid;gap:7px;margin-top:12px;padding:12px;border-radius:14px;background:#fff7ed}.limitation-box span,.reason-list span{font-size:13px;color:#7c2d12}.reason-list span::before,.limitation-box span::before{content:'•';margin-right:7px}.evidence-links{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}.link-card{border:1px solid #dbeafe;background:#fff;border-radius:14px;padding:10px;text-align:left;cursor:pointer;color:#334155}.link-card b,.link-card span{display:block}.link-card span{font-size:12px;color:#64748b;margin-top:3px}.evidence-gate{display:grid;gap:5px;margin-bottom:12px;padding:12px 14px;border-radius:14px;font-size:13px}.evidence-gate.pass{background:#ecfdf3;border:1px solid #bbf7d0;color:#047857}.evidence-gate.block{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412}.standard-basis{display:grid;gap:8px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:16px;padding:12px;margin-bottom:12px}.standard-basis>span{display:grid;gap:2px;color:#475569;font-size:13px}.standard-basis strong{color:#0f172a}.asset-context-card{display:grid;gap:6px;border:1px solid #dbeafe;background:#f8fbff;border-radius:18px;padding:14px;margin-bottom:14px;color:#475569}.asset-context-card b{color:#0f172a}.grade-board{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.grade-card{border:1px solid #dbe4f0;background:#fff;border-radius:18px;padding:14px;text-align:left;display:grid;gap:6px;cursor:pointer}.grade-card.active{box-shadow:inset 0 0 0 2px #2563eb}.grade-card.disabled{opacity:.48;cursor:not-allowed}.grade-card b{font-size:20px}.grade-card strong{color:#475569}.grade-card p{margin:0;color:#475569}.grade-card span,.grade-card em{font-size:12px;color:#64748b}.grade-card em{font-style:normal}.reason-box{display:grid;gap:8px;margin-top:14px}.reason-box span{font-weight:900}.reason-box i{font-style:normal;color:#b91c1c}.reason-box textarea{width:100%;border:1px solid #dbe4f0;border-radius:16px;padding:12px;resize:vertical}.permission-note{background:#f8fafc;border-radius:14px;padding:10px 12px}.timeline{display:grid;gap:12px}.timeline-item{display:grid;grid-template-columns:14px 1fr;gap:10px}.timeline-dot{width:12px;height:12px;border-radius:50%;margin-top:6px;background:#94a3b8}.timeline-dot.red{background:#ef4444}.timeline-dot.yellow{background:#f59e0b}.timeline-dot.green{background:#22c55e}.timeline-item b,.timeline-item span{display:block}.timeline-item span{font-size:12px;color:#64748b}.row-actions{display:flex;gap:8px;flex-wrap:wrap}.row-actions button{border:0;background:#eef4ff;color:#2563eb;border-radius:999px;padding:6px 9px;cursor:pointer}.matrix-card .matched{background:#f0fdf4;box-shadow:inset 4px 0 0 #22c55e}.standard-footnote{margin-top:12px}.risk-tip{padding:9px 11px;border-radius:12px;font-weight:800}.warn-text{background:#fff7ed;color:#9a3412}.danger-text{background:#fef2f2;color:#b91c1c}@media(max-width:1100px){.input-grid,.grade-board,.fact-grid,.library-filters{grid-template-columns:1fr}.library-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:720px){.library-grid{grid-template-columns:1fr}}
</style>
