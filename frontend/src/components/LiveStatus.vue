<template>
  <div class="live-status" :class="statusClass">
    <i></i>
    <span>系统运行环境</span>
    <span>{{ store.apiHealth }}</span>
    <span v-if="store.apiLatencyMs !== null">响应 {{ store.apiLatencyMs }}ms</span>
  </div>
</template>
<script setup>
import { computed, onMounted } from 'vue'
import { useTaskStore } from '../stores/taskStore.js'
const store = useTaskStore()
const statusClass = computed(() => store.apiHealth.startsWith('正常') ? 'online' : store.apiHealth.startsWith('异常') ? 'offline' : 'pending')
onMounted(async () => { await Promise.allSettled([store.checkApiHealth(), store.loadEvaluation()]) })
</script>
<style scoped>
.live-status{display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border-radius:999px;border:1px solid #dbe4f0;background:#fff;color:#64748b;box-shadow:0 8px 20px rgba(15,23,42,.06);font-weight:700;flex-wrap:wrap}.live-status i{width:10px;height:10px;border-radius:999px;background:#f59e0b;box-shadow:0 0 0 5px rgba(245,158,11,.12)}.live-status.online i{background:#10b981;box-shadow:0 0 0 5px rgba(16,185,129,.12)}.live-status.offline i{background:#ef4444;box-shadow:0 0 0 5px rgba(239,68,68,.12)}
</style>
