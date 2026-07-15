<template>
  <div v-if="store.confirmDialog" class="mask">
    <section class="dialog">
      <h3>二次确认</h3>
      <p>操作：{{ store.confirmDialog.action }}</p>
      <p>模块：{{ store.confirmDialog.module }}</p>
      <label>操作原因</label>
      <textarea v-model="store.confirmDialog.reason" rows="3" />
      <div class="actions">
        <button class="btn" @click="store.cancelConfirm">取消</button>
        <button class="btn red" @click="store.executeConfirm">确认执行并留痕</button>
      </div>
    </section>
  </div>
</template>
<script setup>
import { useTaskStore } from '../stores/taskStore.js'
const store = useTaskStore()
</script>
<style scoped>
.mask { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; background: rgba(15, 23, 42, .42); }
.dialog { width: min(520px, calc(100vw - 40px)); background: #fff; border-radius: 22px; padding: 22px; box-shadow: 0 24px 80px rgba(15,23,42,.32); }
h3 { margin: 0 0 12px; }
p { color: #475569; }
label { display:block; color:#475569; font-weight:800; margin:10px 0 6px; }
textarea { width:100%; border:1px solid #dbe4f0; border-radius:14px; padding:12px; resize:vertical; }
.actions { display:flex; justify-content:flex-end; gap:8px; margin-top:14px; }
</style>
