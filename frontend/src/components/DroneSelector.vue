<template>
  <div class="drone-selector card">
    <h3>当前机型</h3>
    <select :value="store.currentTask?.drone" @change="store.changeCurrentDrone($event.target.value)">
      <option v-for="drone in store.droneFleet" :key="drone.id" :value="drone.id">
        {{ drone.model }}｜{{ drone.endurance }}min｜抗风{{ drone.wind }}m/s｜{{ drone.status }}
      </option>
    </select>
    <div class="drone-brief">
      <b>{{ store.selectedDrone.model }}</b>
      <p>续航 {{ store.selectedDrone.endurance }}min｜抗风 {{ store.selectedDrone.wind }}m/s</p>
      <p>{{ store.selectedDrone.payload }}</p>
      <p>{{ store.selectedDrone.use }}</p>
      <div class="bar"><i class="green" :style="{ width: `${store.selectedDrone.battery}%` }"></i></div>
    </div>
  </div>
</template>
<script setup>
import { useTaskStore } from '../stores/taskStore.js'
const store = useTaskStore()
</script>
<style scoped>
select { width:100%; border:1px solid #dbe4f0; border-radius:12px; padding:12px; background:#fff; }
.drone-brief { margin-top:12px; color:#475569; line-height:1.65; }
p { margin: 6px 0; }
</style>
