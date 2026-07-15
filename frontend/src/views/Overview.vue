<template>
  <PageHeader title="运营总览" desc="围绕输电线路无人机巡检，统一任务、数据、模型、人审、报告与整改闭环。">
    <LiveStatus />
  </PageHeader>

  <div class="grid g4 section-gap">
    <button v-for="item in kpiCards" :key="item.title" class="card kpi-entry" type="button" @click="go(item.page, item.query)">
      <div class="entry-head"><span>{{ item.title }}</span><span class="pill" :class="item.tone">{{ item.tag }}</span></div>
      <strong>{{ item.value }}</strong>
      <p>{{ item.note }}</p>
      <div class="bar"><i :class="item.tone" :style="{ width: item.progress }"></i></div>
    </button>
  </div>

  <div class="grid g3 section-gap">
    <section class="card"><span class="eyebrow">产品定位</span><h3>高风险巡检的人机协同作业平台</h3><p>AI负责候选区域发现、证据组织和风险排序；运检人员完成问题说明、缺陷定级和处置确认，系统通过门禁、工单和审计保证责任可追溯。</p></section>
    <section class="card warn"><span class="eyebrow">核心问题</span><h3>识别结果无法直接形成业务交付</h3><p>模型输出与人工结论混用、素材与资产错绑、报告证据不完整、整改状态不可追踪，是从算法识别走向生产作业的主要断点。</p></section>
    <section class="card ai"><span class="eyebrow">产品价值</span><h3>把不确定的AI结果转化为可控流程</h3><p>通过模型原始输出、规则风险和人工结论三层分离，建立模型准入、报告发布和工单关闭三类质量门禁。</p></section>
  </div>

  <section class="card section-gap">
    <div class="section-title"><div><span class="eyebrow">核心业务链路</span><h3>从巡检计划到整改归档</h3></div><button class="btn dark" @click="go('tasks')">进入任务工作台</button></div>
    <div class="workflow-grid">
      <button v-for="(node,index) in store.workflow" :key="node.name" :class="['workflow-node', node.status]" @click="openStep(index,node.page)">
        <span>{{ index + 1 }}</span><b>{{ node.name }}</b><p>{{ node.desc }}</p><em>{{ node.status }}</em>
      </button>
    </div>
  </section>

  <section class="card section-gap architecture-card">
    <div class="section-title"><div><span class="eyebrow">产品架构</span><h3>业务、AI、数据与治理四层协同</h3></div><button class="btn" @click="go('aicenter')">查看模型与数据验收</button></div>
    <div class="architecture-map">
      <button v-for="layer in architectureLayers" :key="layer.title" :class="['arch-layer',layer.className]" @click="go(layer.page)">
        <b>{{ layer.title }}</b><span>{{ layer.desc }}</span><em>{{ layer.modules }}</em>
      </button>
    </div>
  </section>

  <div class="grid g2 section-gap">
    <section class="card">
      <div class="section-title"><div><span class="eyebrow">质量与风险控制</span><h3>三类门禁</h3></div><span class="pill green">后端规则生效</span></div>
      <div class="gate-list">
        <button v-for="gate in gates" :key="gate.title" @click="go(gate.page)"><b>{{ gate.title }}</b><span>{{ gate.desc }}</span><em>{{ gate.status }}</em></button>
      </div>
    </section>
    <section class="card">
      <div class="section-title"><div><span class="eyebrow">运营指标</span><h3>效果、效率与安全同看</h3></div><button class="btn" @click="go('cockpit')">运营驾驶舱</button></div>
      <div class="metric-list">
        <div v-for="metric in productMetrics" :key="metric.name"><b>{{ metric.name }}</b><span>{{ metric.value }}</span><p>{{ metric.desc }}</p></div>
      </div>
    </section>
  </div>

  <section class="card section-gap">
    <div class="section-title"><div><span class="eyebrow">责任边界</span><h3>模型建议不替代人工责任</h3></div><button class="btn" @click="go('audit')">查看权限与审计</button></div>
    <div class="boundary-grid"><article v-for="item in store.responsibilityBoundaries" :key="item.type"><b>{{ item.type }}</b><p>{{ item.content }}</p></article></div>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const go = (page, query = {}) => router.push({ path: `/${page}`, query })
const openStep = (index, page) => { store.openWorkflowStep(index); go(page, { step: String(index), task: store.currentTask?.id || '' }) }

const kpiCards = computed(() => {
  return [
    { title:'当前巡检任务', value:store.tasks.length, tag:'作业', tone:'blue', progress:'68%', note:`${store.currentTask?.line || '-'} ${store.currentTask?.range || ''}`, page:'tasks' },
    { title:'数据资产', value:'133', tag:'数据', tone:'green', progress:'74%', note:'97张独立图片、36张场景派生样本', page:'aicenter', query:{ tab:'data' } },
    { title:'跨来源召回率', value:'71.0%', tag:'模型', tone:'yellow', progress:'71%', note:'GridVision-Risk 1.0 跨批次验证结果', page:'aicenter', query:{ tab:'experiment' } },
    { title:'待回流样本', value:store.currentTask?.samples?.length || 11, tag:'治理', tone:'red', progress:'52%', note:'漏检、误检和人工修正进入复核队列', page:'aicenter', query:{ tab:'badcase' } }
  ]
})

const architectureLayers = [
  { title:'业务作业层', desc:'完成巡检计划、复核、报告和整改闭环', modules:'任务｜航线｜素材｜复核｜报告｜工单', page:'tasks', className:'business' },
  { title:'AI能力层', desc:'管理推理、实验、评测、准入和样本回流', modules:'推理服务｜模型注册｜验收门禁｜Bad Case', page:'aicenter', className:'ai' },
  { title:'数据资产层', desc:'统一素材、标注、资产和知识数据血缘', modules:'素材库｜数据版本｜资产台账｜知识库', page:'material', className:'data' },
  { title:'平台治理层', desc:'提供规则、权限、审计、告警和异常降级', modules:'规则策略｜权限审计｜告警｜边缘节点', page:'audit', className:'safe' }
]
const gates = [
  { title:'模型准入门禁', desc:'评测口径、关键召回、场景切片和环境一致性未达标时禁止晋级。', status:'已启用', page:'aicenter' },
  { title:'报告发布门禁', desc:'问题说明、人工定级、处置建议和证据链不完整时禁止发布。', status:'已启用', page:'report' },
  { title:'工单关闭门禁', desc:'整改前后证据、到场记录和复验结论不完整时禁止闭环。', status:'已启用', page:'mobile' }
]
const productMetrics = [
  { name:'模型效果', value:'Precision / Recall / F1', desc:'按数据版本、来源和场景切片比较，不使用单一准确率。' },
  { name:'人审效率', value:'单张复核时长 / 改判率', desc:'衡量AI是否减少重复操作，而非只增加候选框。' },
  { name:'交付质量', value:'报告一次通过率 / 工单闭环率', desc:'连接识别效果与实际业务交付结果。' },
  { name:'安全指标', value:'关键缺陷漏检 / 越权操作', desc:'作为发布和运营的硬性护栏指标。' }
]
</script>

<style scoped>
.section-gap{margin-top:16px}.eyebrow{display:block;color:#2563eb;font-size:12px;font-weight:900;letter-spacing:.06em;margin-bottom:6px}.section-title{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:14px}.section-title h3{margin:0}.kpi-entry{text-align:left;cursor:pointer;border:1px solid var(--line);appearance:none;color:inherit}.kpi-entry:hover,.workflow-node:hover,.arch-layer:hover,.gate-list button:hover{transform:translateY(-2px);box-shadow:0 16px 32px rgba(15,23,42,.09)}.entry-head{display:flex;justify-content:space-between;gap:8px;align-items:center}.kpi-entry strong{display:block;font-size:34px;margin:12px 0 8px}.kpi-entry p{min-height:42px;color:#64748b}.workflow-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.workflow-node{border:1px solid #dbe4f0;border-radius:16px;background:#fff;padding:14px;text-align:left;cursor:pointer;color:inherit}.workflow-node>span{display:inline-flex;width:28px;height:28px;align-items:center;justify-content:center;border-radius:50%;background:#eef4ff;color:#175cd3;font-weight:900}.workflow-node b{display:block;margin:10px 0 6px}.workflow-node p{color:#64748b;min-height:42px}.workflow-node em{font-style:normal;font-size:12px;font-weight:900;color:#475569}.workflow-node.完成{border-color:#a7f3d0;background:#f0fdf4}.workflow-node.进行中{border-color:#93c5fd;background:#eff6ff}.architecture-card{background:linear-gradient(135deg,#fff,#f8fbff)}.architecture-map{display:grid;gap:10px}.arch-layer{border:0;border-radius:16px;padding:16px 18px;text-align:left;color:#fff;cursor:pointer}.arch-layer b{display:block;font-size:18px}.arch-layer span{display:block;margin-top:5px;opacity:.94}.arch-layer em{display:block;margin-top:8px;font-size:12px;font-style:normal;opacity:.9}.arch-layer.business{background:linear-gradient(90deg,#2563eb,#1d4ed8)}.arch-layer.ai{background:linear-gradient(90deg,#7c3aed,#6d28d9)}.arch-layer.data{background:linear-gradient(90deg,#0f9f6e,#047857)}.arch-layer.safe{background:linear-gradient(90deg,#d97706,#b45309)}.gate-list,.metric-list{display:grid;gap:10px}.gate-list button{display:grid;grid-template-columns:160px minmax(0,1fr) auto;gap:12px;align-items:center;border:1px solid #dbe4f0;background:#fff;border-radius:16px;padding:14px;text-align:left;cursor:pointer;color:inherit}.gate-list span,.metric-list p{color:#64748b}.gate-list em{font-style:normal;color:#047857;font-weight:900}.metric-list>div{border:1px solid #e2e8f0;border-radius:16px;padding:14px}.metric-list span{display:block;color:#175cd3;font-weight:900;margin:5px 0}.metric-list p{margin:0}.boundary-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.boundary-grid article{border:1px solid #e2e8f0;border-radius:16px;padding:14px}.boundary-grid p{color:#64748b;line-height:1.7}@media(max-width:1200px){.workflow-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.gate-list button{grid-template-columns:1fr}.boundary-grid{grid-template-columns:1fr}}@media(max-width:760px){.workflow-grid{grid-template-columns:1fr}}
</style>
