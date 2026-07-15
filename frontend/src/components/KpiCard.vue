<template>
  <div class="card kpi-card">
    <div class="small">{{ title }}</div>
    <div class="kpi">{{ value }}</div>
    <p>{{ note }}</p>
    <div class="bar"><i :class="color" :style="{ width: width }"></i></div>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { pct } from '../utils/format.js'
const props = defineProps({ title: String, value: [String, Number], note: String, color: { type: String, default: 'blue' }, progress: [String, Number] })
const width = computed(() => pct(props.progress ?? (Number.parseFloat(props.value) || 76)))
</script>
<style scoped>
.kpi { font-size: 36px; font-weight: 900; letter-spacing: -0.05em; margin: 10px 0 4px; }
p { margin: 0; color: #64748b; }
</style>
