<template>
  <section v-memo="[store.currentTask?.id, store.workflowStep]" class="workflow panel">
    <div class="workflow-head">
      <div>
        <span class="small">当前端到端主链路</span>
        <h2>{{ store.currentTask?.id }}｜{{ store.currentTask?.line }} {{ store.currentTask?.range }}</h2>
      </div>
      <LiveStatus />
    </div>
    <div class="steps">
      <article v-for="(step, index) in store.workflow" :key="step.name" class="step" :class="{ done: index < store.workflowStep, current: index === store.workflowStep, pending: index > store.workflowStep }">
        <b>{{ index + 1 }}. {{ step.name }}</b>
        <p>{{ step.status }}｜{{ step.desc }}</p>
        <button class="btn" @click="openStep(step.page, index)">{{ index <= store.workflowStep ? '点击回看' : '等待解锁' }}</button>
        <button v-if="index < store.workflowStep" class="btn yellow" @click="rollbackTo(index)">回退到此节点</button>
      </article>
    </div>
    <div class="workflow-actions">
      <span class="pill gray">当前节点：{{ store.workflow[store.workflowStep]?.name }}</span>
      <span class="pill gray">建议动作：{{ store.workflow[store.workflowStep]?.desc }}</span>
      <button class="btn dark" :class="{ loading: store.loadingAction }" @click="handleCurrent">处理当前节点</button>
      <button class="btn" @click="quickAdvance">推进节点</button>
    </div>
  </section>
</template>

<script setup>
import LiveStatus from './LiveStatus.vue'
import { useWorkflow } from '../composables/useWorkflow.js'
const { store, openStep, rollbackTo, handleCurrent, quickAdvance } = useWorkflow()
</script>

<style scoped>
.workflow { margin-bottom: 18px; border-left: 5px solid #2563eb; }
.workflow-head { display:flex; align-items:center; justify-content:space-between; gap:16px; margin-bottom:16px; }
h2 { margin: 4px 0 0; font-size: 20px; }
.steps { display:grid; grid-template-columns:repeat(8, minmax(160px, 1fr)); gap:10px; overflow-x:auto; padding-bottom:4px; }
.step { min-height: 168px; border:1px solid #e2e8f0; border-radius:18px; padding:14px; background:#fff; }
.step.done { border-color:#22c55e; box-shadow: inset 0 0 0 2px rgba(34,197,94,.14); }
.step.current { border-color:#3b82f6; box-shadow: inset 0 0 0 2px rgba(59,130,246,.18); }
.step.pending { opacity:.62; }
.step b { display:block; margin-bottom:8px; }
.step p { min-height:48px; margin:0 0 8px; line-height:1.55; color:#64748b; }
.workflow-actions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-top:14px; }
@media (max-width: 1280px) { .steps { grid-template-columns:repeat(4, minmax(180px, 1fr)); } }
</style>
