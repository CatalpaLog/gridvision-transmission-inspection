<template>
  <PageHeader title="模型治理运营" desc="以模型卡、实验血缘、准入门禁、运行监控和回滚策略管理模型全生命周期。"><LiveStatus /></PageHeader>

  <section class="grid g4 section-gap">
    <KpiCard title="注册模型" :value="models.length" note="版本、Run与数据血缘已绑定" progress="75" color="blue" />
    <KpiCard title="准入通过" :value="acceptedCount" note="通过验收后才可申请部署" progress="32" color="green" />
    <KpiCard title="受阻模型" :value="blockedCount" note="指标或现场验证未达到门槛" progress="68" color="red" />
    <KpiCard title="困难样本" :value="badCases.length" note="进入复核、标注与回归集" progress="64" color="yellow" />
  </section>

  <section class="card section-gap">
    <div class="toolbar"><div><h3>模型生命周期</h3><p class="small">模型版本必须关联训练Run、数据版本、模型Hash、运行环境和验收结论。</p></div><button class="btn" @click="loadData">刷新</button></div>
    <div class="model-grid">
      <article v-for="model in models" :key="model.id" class="model-card">
        <div class="toolbar compact"><div><span class="pill" :class="stageTone(model.stage)">{{ model.stage }}</span><h4>{{ model.name }} {{ model.version }}</h4><small>{{ taskText(model.task) }}｜{{ model.format }}</small></div><button class="btn dark" @click="accept(model)">执行验收</button></div>
        <div class="metric-grid"><div><span>Precision</span><b>{{ fmt(model.metrics.precision) }}</b></div><div><span>Recall</span><b>{{ fmt(model.metrics.recall) }}</b></div><div><span>P95时延</span><b>{{ model.metrics.p95LatencyMs || '-' }}ms</b></div><div><span>数据版本</span><b>{{ model.datasetVersion }}</b></div></div>
        <dl><div><dt>Run ID</dt><dd>{{ model.runId }}</dd></div><div><dt>模型Hash</dt><dd>{{ shortHash(model.modelHash) }}</dd></div><div><dt>训练环境</dt><dd>{{ model.environment?.train }}</dd></div><div><dt>部署环境</dt><dd>{{ model.environment?.deploy }}</dd></div></dl>
        <div v-if="model.acceptance" :class="['gate', model.acceptance.pass ? 'pass' : 'block']"><b>{{ model.acceptance.decision }}</b><p>{{ model.acceptance.summary }}</p><div class="check-grid"><span v-for="check in model.acceptance.checks" :key="check.key" :class="check.pass ? 'pass' : 'fail'">{{ check.pass ? '✓' : '×' }} {{ check.name }}：{{ check.actual }}</span></div></div>
      </article>
    </div>
  </section>

  <div class="grid g2 section-gap">
    <section class="card">
      <div class="toolbar"><div><h3>实验结果对照</h3><p class="small">不同任务、数据版本和评测口径不得直接横向宣称优劣。</p></div><span class="pill blue">{{ experiments.length }} 个Run</span></div>
      <div class="experiment-list"><article v-for="run in experiments" :key="run.id"><div><b>{{ run.name }}</b><small>{{ run.id }}｜{{ run.provider }}｜{{ taskText(run.task) }}</small></div><div class="run-metrics"><span>P {{ metric(run,'precision') }}</span><span>R {{ metric(run,'recall') }}</span><span>{{ run.metrics?.map50 !== null && run.metrics?.map50 !== undefined ? `mAP50 ${metric(run,'map50')}` : `F1 ${metric(run,'f1')}` }}</span><span>{{ run.metrics?.p95LatencyMs || '-' }}ms</span></div></article></div>
    </section>
    <section class="card">
      <div class="toolbar"><div><h3>部署环境一致性</h3><p class="small">模型Hash、运行时、预处理和输入规格必须与验收环境一致。</p></div></div>
      <article v-for="item in deployments" :key="item.id" class="deployment"><div><b>{{ item.environment }}</b><span class="pill" :class="item.consistent ? 'green' : 'yellow'">{{ item.status }}</span></div><p>{{ item.runtime }}｜{{ item.device }}</p><small>绑定模型：{{ item.modelId || '未绑定' }}｜一致性：{{ item.consistent ? '已验证' : '待验证' }}</small></article>
    </section>
  </div>

  <section class="card section-gap">
    <div class="toolbar"><div><h3>治理控制点</h3><p class="small">从模型输出到业务放行的关键控制点均保留服务端裁决和审计记录。</p></div></div>
    <div class="control-grid">
      <article v-for="item in controls" :key="item.name"><span>{{ item.no }}</span><div><b>{{ item.name }}</b><p>{{ item.desc }}</p></div></article>
    </div>
  </section>

  <section class="card section-gap">
    <div class="toolbar"><div><h3>困难样本运营</h3><p class="small">漏检、误报和标签争议经过人工确认后进入复核任务与固定回归集。</p></div><button class="btn" @click="go('/ai-center')">进入AI工程中心</button></div>
    <div class="badcase-grid"><article v-for="item in badCases.slice(0,8)" :key="item.id"><div><span :class="['type',item.type.toLowerCase()]">{{ item.type }}</span><b>{{ item.sampleKey }}</b><span class="pill yellow">{{ item.status }}</span></div><p>{{ item.reason }}</p><small>{{ item.modelVersion }}｜原始分数 {{ fmt(item.confidence) }}</small></article></div>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import KpiCard from '../components/KpiCard.vue'
import { getModelRegistry, getExperiments, getBadCases, runModelAcceptance } from '../services/api.js'
import { useTaskStore } from '../stores/taskStore.js'

const router = useRouter(); const store = useTaskStore()
const models = ref([]); const deployments = ref([]); const experiments = ref([]); const badCases = ref([])
const acceptedCount = computed(() => models.value.filter((x) => ['ACCEPTED','DEPLOYED'].includes(x.stage) || x.acceptance?.pass).length)
const blockedCount = computed(() => models.value.filter((x) => x.acceptance && !x.acceptance.pass).length || models.value.filter((x) => !['ACCEPTED','DEPLOYED'].includes(x.stage)).length)
const fmt = (value) => value === null || value === undefined ? '-' : `${(Number(value)*100).toFixed(1)}%`
const metric = (run,key) => run.metrics?.[key] === null || run.metrics?.[key] === undefined ? '-' : fmt(run.metrics[key])
const shortHash = (value) => String(value || '-').replace('sha256:','').slice(0,16)
const stageTone = (stage) => ({DEVELOPMENT:'yellow',DRAFT:'blue',CANDIDATE:'yellow',ACCEPTED:'green',DEPLOYED:'green',ARCHIVED:'gray'}[stage] || 'blue')
const taskText = (task) => ({object_detection:'目标检测',image_classification:'图像风险分类'}[task] || task)
const controls = [
  {no:'01',name:'输出隔离',desc:'模型原始分数、规则风险和人工结论分层保存，人工操作不回写模型分数。'},
  {no:'02',name:'问题说明门禁',desc:'问题类型、部位、风险原因和处置建议不完整时，禁止正式定级。'},
  {no:'03',name:'模型准入',desc:'关键问题Recall、整体Recall、时延、场景切片、环境一致性和现场数据均纳入门禁。'},
  {no:'04',name:'人工兜底',desc:'严重和危急候选进入双人复核；模型异常时保留人工复核与重拍路径。'},
  {no:'05',name:'报告发布',desc:'素材来源、模型血缘、人工签名和审计链完整后才允许发布报告。'},
  {no:'06',name:'闭环回流',desc:'工单复验结果、误检和漏检进入困难样本池，经过审核后形成新数据版本。'}
]
async function loadData(){ try { const [mr,ex,bc]=await Promise.all([getModelRegistry(),getExperiments(),getBadCases()]);models.value=mr.models||[];deployments.value=mr.deployments||[];experiments.value=ex.experiments||[];badCases.value=bc.badCases||[] } catch(e){ store.notify(e.message||'治理数据加载失败','warn') } }
async function accept(model){ try { await runModelAcceptance(model.id) } catch (error) { store.notify(error.message || '模型验收未通过','warn') } finally { await loadData() } }
const go=(path)=>router.push(path)
onMounted(loadData)
</script>

<style scoped>
.toolbar,.model-card dl,.deployment>div,.badcase-grid article>div{display:flex;align-items:center;gap:10px}.toolbar{justify-content:space-between}.toolbar h3,.toolbar h4{margin:0}.compact{align-items:flex-start}.model-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;margin-top:14px}.model-card,.deployment,.badcase-grid article{border:1px solid #dbe4f0;border-radius:18px;padding:16px}.metric-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0}.metric-grid>div{background:#f8fafc;border-radius:12px;padding:10px}.metric-grid span{display:block;color:#64748b;font-size:12px}.metric-grid b{font-size:18px}.model-card dl{display:grid;grid-template-columns:repeat(2,1fr)}.model-card dl div{background:#f8fafc;border-radius:10px;padding:9px}.model-card dt{font-size:11px;color:#64748b}.model-card dd{margin:4px 0 0;font-weight:800;overflow-wrap:anywhere}.gate{margin-top:12px;border-radius:14px;padding:14px}.gate.pass{background:#f0fdf4}.gate.block{background:#fef2f2}.check-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}.check-grid span{background:#fff;border-radius:8px;padding:7px;font-size:12px}.check-grid .pass{color:#15803d}.check-grid .fail{color:#b91c1c}.experiment-list{display:grid;gap:10px}.experiment-list article{display:grid;grid-template-columns:1fr auto;gap:12px;border-bottom:1px solid #e2e8f0;padding:12px 0}.experiment-list small{display:block;color:#64748b}.run-metrics{display:flex;gap:8px;flex-wrap:wrap}.run-metrics span{background:#f1f5f9;border-radius:999px;padding:6px 9px;font-size:12px}.deployment{margin-top:10px}.deployment>div{justify-content:space-between}.deployment p,.deployment small{color:#64748b}.control-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.control-grid article{display:flex;gap:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:16px;padding:14px}.control-grid article>span{width:34px;height:34px;border-radius:10px;background:#2563eb;color:#fff;display:grid;place-items:center;font-weight:900}.control-grid p{color:#475569;line-height:1.6}.badcase-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.badcase-grid article>div{flex-wrap:wrap}.type{border-radius:999px;padding:4px 7px;font-weight:900}.type.fn{background:#fee2e2;color:#b91c1c}.type.fp{background:#ffedd5;color:#c2410c}.badcase-grid p,.badcase-grid small{color:#64748b}.small{color:#64748b}
@media(max-width:1100px){.model-grid,.control-grid,.badcase-grid{grid-template-columns:1fr}.metric-grid,.check-grid{grid-template-columns:1fr 1fr}}@media(max-width:700px){.metric-grid,.check-grid{grid-template-columns:1fr}.experiment-list article{grid-template-columns:1fr}}
</style>
