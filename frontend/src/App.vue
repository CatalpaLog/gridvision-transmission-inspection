<template>
  <div v-if="!auth.ready" class="auth-loading">正在验证安全会话…</div>
  <LoginView v-else-if="!auth.isAuthenticated" />
  <div v-else class="app-shell">
    <AppSidebar />
    <main class="main">
      <AppBreadcrumb />
      <WorkflowStrip v-if="showWorkflow" />
      <RouterView v-slot="{ Component, route: matchedRoute }">
        <KeepAlive :include="cachedViewNames">
          <component :is="Component" v-if="cachedRouteNames.includes(String(matchedRoute.name))" :key="matchedRoute.name" />
        </KeepAlive>
        <component :is="Component" v-if="!cachedRouteNames.includes(String(matchedRoute.name))" :key="matchedRoute.name" />
      </RouterView>
      <ConfirmDialog />
      <footer class="copyright-lock" title="版权与第三方声明见项目根目录 COPYRIGHT.md">© 2026 CatalpaLog 版权所有 · 未经授权不得修改、复制、分发或商用</footer>
      <transition name="toast"><div v-if="store.toast" class="toast" :class="store.toast.type">{{ store.toast.message }}</div></transition>
    </main>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import AppSidebar from './components/AppSidebar.vue'
import AppBreadcrumb from './components/AppBreadcrumb.vue'
import ConfirmDialog from './components/ConfirmDialog.vue'
import WorkflowStrip from './components/WorkflowStrip.vue'
import LoginView from './components/LoginView.vue'
import { useTaskStore } from './stores/taskStore.js'
import { useAuthStore } from './stores/authStore.js'
import { useTaskPersistence } from './composables/useTaskPersistence.js'

const store = useTaskStore()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const { hydrate, watchDraft } = useTaskPersistence(store)
const cachedRouteNames = ['tasks', 'route', 'material', 'review', 'mobile', 'knowledge', 'aicenter']
const cachedViewNames = ['Tasks', 'Route', 'Material', 'Review', 'Mobile', 'Knowledge', 'AICenter']
const showWorkflow = computed(() => route.name !== 'overview')
let timer
let stopDraftWatcher

function enforceRouteAccess() {
  if (!auth.user) return
  const target = String(route.name || 'overview')
  if (!auth.allowedPages.includes(target)) router.replace(`/${auth.allowedPages[0] || 'overview'}`)
}

watch(() => auth.user, (user) => {
  if (!user) return
  store.role = user.role
  enforceRouteAccess()
}, { deep: true })
watch(() => route.name, enforceRouteAccess)

async function onExpired() {
  auth.clearSession()
  await router.replace('/overview')
}

onMounted(async () => {
  window.addEventListener('transmission-auth-expired', onExpired)
  await auth.bootstrap()
  if (auth.user) {
    store.role = auth.user.role
    hydrate()
    stopDraftWatcher = watchDraft()
    timer = setInterval(() => store.tick(), 3000)
    enforceRouteAccess()
  }
})

watch(() => auth.isAuthenticated, (authenticated, previous) => {
  if (authenticated && !previous) {
    store.role = auth.user.role
    hydrate()
    stopDraftWatcher = stopDraftWatcher || watchDraft()
    timer = timer || setInterval(() => store.tick(), 3000)
    enforceRouteAccess()
  }
  if (!authenticated && previous) {
    clearInterval(timer)
    timer = null
    stopDraftWatcher && stopDraftWatcher()
    stopDraftWatcher = null
  }
})

onUnmounted(() => {
  window.removeEventListener('transmission-auth-expired', onExpired)
  clearInterval(timer)
  stopDraftWatcher && stopDraftWatcher()
})
</script>

<style scoped>
.auth-loading{min-height:100vh;display:grid;place-items:center;background:#eef3f9;color:#334155;font-size:16px;font-weight:900}.app-shell { display: grid; grid-template-columns: 292px minmax(0, 1fr); min-height: 100vh; }.main { min-width: 0; padding: 24px 28px 74px; }.copyright-lock { position: fixed; left: 316px; bottom: 18px; max-width: calc(100vw - 620px); padding: 10px 16px; border: 1px solid rgba(148, 163, 184, .28); border-radius: 999px; background: rgba(255, 255, 255, .92); color: #475569; box-shadow: 0 14px 34px rgba(15, 23, 42, 0.13); font-size: 13px; font-weight: 800; letter-spacing: .02em; backdrop-filter: blur(12px); user-select: none; pointer-events: none; z-index: 28; white-space: nowrap; }.toast { position: fixed; right: 24px; bottom: 72px; max-width: 420px; padding: 14px 18px; border-radius: 16px; background: #ecfdf3; color: #047857; box-shadow: 0 16px 44px rgba(15,23,42,.18); font-weight: 900; z-index: 30; }.toast.warn { background: #fff7ed; color: #b45309; }.toast-enter-active, .toast-leave-active { transition: .2s; }.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(12px); }@media (max-width: 1100px) { .app-shell { grid-template-columns: 1fr; } .main { padding: 18px 18px 86px; } .copyright-lock { left: 18px; right: 18px; bottom: 72px; max-width: none; text-align: center; white-space: normal; } }
</style>
