<template>
  <aside v-memo="[route.name, auth.user?.roleKey]" class="sidebar">
    <div class="brand">
      <strong>输电巡检运营平台</strong>
      <span>输电巡检智能运营平台</span>
    </div>
    <div class="role-card">
      <label>当前登录身份</label>
      <b>{{ auth.user?.displayName }}</b>
      <span class="role-badge">{{ auth.user?.role }}</span>
      <p>{{ roleInfo?.[2] }}</p>
      <small>{{ auth.user?.dataScope }}<template v-if="auth.user?.team"> · {{ auth.user.team }}</template></small>
      <button class="logout" @click="auth.logout">安全退出</button>
    </div>
    <nav>
      <section v-for="group in visibleGroups" :key="group.name" class="nav-group">
        <h4>{{ group.name }}</h4>
        <RouterLink v-for="page in group.items" :key="page.id" :to="`/${page.id}`" class="nav-item">
          <div class="nav-title"><b>{{ page.name }}</b></div>
          <small>{{ page.desc }}</small>
        </RouterLink>
      </section>
    </nav>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { pageGroups, roles } from '../utils/constants.js'
import { useAuthStore } from '../stores/authStore.js'

const auth = useAuthStore()
const route = useRoute()
const roleInfo = computed(() => roles.find((role) => role[0] === auth.user?.role))
const visibleGroups = computed(() => pageGroups
  .map((group) => ({ ...group, items: group.items.filter((page) => auth.allowedPages.includes(page.id)) }))
  .filter((group) => group.items.length))
</script>

<style scoped>
.sidebar { position: sticky; top: 0; height: 100vh; overflow-y: auto; padding: 22px 16px; color: #e5edf7; background: linear-gradient(180deg, #0f172a, #111827); }.brand { display: grid; gap: 6px; padding: 12px 12px 20px; }.brand strong { font-size: 22px; letter-spacing: -0.04em; }.brand span, .role-card p, .nav-item small { color: #94a3b8; }.role-card { display:grid;gap:8px;background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 18px; padding: 14px; margin-bottom: 18px; }.role-card label { display: block; color: #cbd5e1; font-size: 12px; }.role-card b{font-size:15px}.role-card p{margin:0;line-height:1.55;font-size:12px}.role-card small{color:#93c5fd}.role-badge{width:max-content;padding:4px 8px;border-radius:999px;background:rgba(37,99,235,.25);color:#bfdbfe;font-size:12px;font-weight:900}.logout{margin-top:6px;border:1px solid rgba(255,255,255,.15);border-radius:10px;padding:9px;background:rgba(255,255,255,.06);color:#e5edf7;font-weight:800;cursor:pointer}.logout:hover{background:rgba(255,255,255,.12)}nav { display: grid; gap: 16px; }.nav-group h4 { margin: 0 0 8px; font-size: 13px; color: #93c5fd; letter-spacing: .06em; }.nav-group { display: grid; gap: 7px; }.nav-item { display: grid; gap: 5px; padding: 12px; border-radius: 14px; background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.06); }.nav-title{display:flex;align-items:center;justify-content:space-between;gap:8px}.nav-item.router-link-active { background: #2563eb; color: #fff; }.nav-item.router-link-active small { color: #dbeafe; }@media (max-width: 1100px) { .sidebar { position: relative; height: auto; } nav { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
