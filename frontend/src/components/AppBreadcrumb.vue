<template>
  <div class="crumb">
    <RouterLink to="/overview">首页</RouterLink>
    <span>/</span>
    <span>{{ current?.group || '业务运营' }}</span>
    <span>/</span>
    <b>{{ current?.name || route.meta?.name }}</b>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { pages } from '../utils/constants.js'
const route = useRoute()
const current = computed(() => pages.find((page) => page.id === route.name))
</script>
<style scoped>
.crumb { display:flex; align-items:center; gap:8px; color:#64748b; font-size:13px; margin-bottom:14px; }
.crumb b { color:#0f172a; }
.crumb a { color:#2563eb; font-weight:800; }
</style>
