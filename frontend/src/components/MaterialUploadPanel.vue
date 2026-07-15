<template>
  <div class="card upload-card">
    <h3>素材上传入口</h3>
    <p>支持可见光、红外、视频片段；上传后进入清晰度、GPS、时间戳、航点绑定质检。</p>
    <label class="drop">
      <input type="file" multiple accept="image/*,video/*" @change="onFiles" />
      <b>选择本地巡检素材</b>
      <span>或从标准采集包快速导入</span>
    </label>
    <button class="btn green" @click="store.simulateUpload">导入采集包</button>
    <button class="btn" @click="store.materialQcPass">执行自动质检并进入AI复核</button>
  </div>
</template>
<script setup>
import { useTaskStore } from '../stores/taskStore.js'
const store = useTaskStore()
const onFiles = (event) => {
  store.handleFiles(event.target.files)
  event.target.value = ''
}
</script>
<style scoped>
.upload-card p { margin-top: 0; }
.drop { display:grid; place-items:center; gap:8px; min-height:150px; border:2px dashed #93c5fd; border-radius:18px; background:#eff6ff; cursor:pointer; margin:14px 0; color:#2563eb; }
.drop input { display:none; }
.drop span { color:#64748b; }
</style>
