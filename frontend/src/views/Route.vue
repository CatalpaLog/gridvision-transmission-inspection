<template>
  <PageHeader title="航线规划" desc="按杆塔巡检与通道巡检两类作业模式规划航线，航点、拍摄参数、安全距离和素材血缘保持同一链路。"><LiveStatus /></PageHeader>

  <section class="route-overview-grid">
    <div class="route-main-card card">
      <RoutePlanner />
    </div>
    <aside class="route-side-panel">
      <DroneSelector />
      <div class="card side-card">
        <h3>本次航线摘要</h3>
        <div class="metric-row"><span>航点数量</span><b>{{ store.routeWaypoints.length }}</b></div>
        <div class="metric-row"><span>安全告警</span><b :class="unsafeCount ? 'danger-text' : 'ok-text'">{{ unsafeCount }}处</b></div>
        <div class="metric-row"><span>预计用时</span><b>{{ estimatedMinutes }}min</b></div>
        <div class="metric-row"><span>电量余量</span><b>{{ batteryReserve }}%</b></div>
        <p class="side-note">航线变更会同步更新当前任务，不影响其他任务的航线、素材和复核数据。</p>
      </div>
      <div class="card warn side-card">
        <h3>飞行条件校验</h3>
        <p>天气：{{ store.weather.wind }}，{{ store.weather.rain }}，{{ store.weather.temperature }}</p>
        <p>能见度：{{ store.weather.visibility }}</p>
        <p>建议：{{ store.weather.warning }}</p>
        <p><b>安全距离阈值：</b>低于25m时提示外扩或抬升。</p>
      </div>
    </aside>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import PageHeader from '../components/PageHeader.vue'
import LiveStatus from '../components/LiveStatus.vue'
import DroneSelector from '../components/DroneSelector.vue'
import RoutePlanner from '../components/RoutePlanner.vue'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const unsafeCount = computed(() => store.routeWaypoints.filter((point) => point.safeDistance < 25).length)
const estimatedMinutes = computed(() => Math.max(12, Math.round(store.routeWaypoints.length * 2.6 + unsafeCount.value * 3)))
const batteryReserve = computed(() => Math.max(12, store.selectedDrone.battery - Math.round(estimatedMinutes.value * 0.9)))
</script>

<style scoped>
.route-overview-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  align-items: start;
  width: 100%;
  max-width: 100%;
}
.route-main-card { min-width: 0; overflow: hidden; padding: 22px 24px; }
.route-side-panel {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  min-width: 0;
}
.side-card { padding: 18px; min-height: 100%; }
.metric-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 0; border-bottom: 1px solid #e2e8f0; color: #64748b; }
.metric-row:last-of-type { border-bottom: 0; }
.metric-row b { color: #0f172a; font-size: 22px; }
.danger-text { color: #dc2626 !important; }
.ok-text { color: #059669 !important; }
.side-note { margin-top: 10px; font-size: 13px; line-height: 1.7; color: #64748b; }
@media (max-width: 1180px) {
  .route-side-panel { grid-template-columns: 1fr; }
  .route-main-card { padding: 18px; }
}
</style>
