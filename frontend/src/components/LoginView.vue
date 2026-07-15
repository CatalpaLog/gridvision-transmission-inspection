<template>
  <main class="login-shell">
    <section class="login-panel">
      <div class="login-brand">
        <span class="brand-icon">⚡</span>
        <div><p>GridVision Operations</p><h1>输电巡检智能运营平台</h1></div>
      </div>
      <p class="login-intro">统一管理巡检任务、视觉素材、模型证据、人工复核、报告门禁、整改工单与 AI 生命周期。</p>
      <div class="security-summary"><span>短时安全会话</span><span>角色权限控制</span><span>高危操作审计</span><span>数据范围隔离</span></div>
    </section>

    <section class="login-card">
      <div><p class="eyebrow">身份认证</p><h2>登录工作区</h2><p class="muted">点击角色账号可直接进入对应工作区，权限由服务端统一校验。</p></div>
      <div class="demo-box">
        <div class="demo-title"><strong>固定体验账号</strong><span>统一密码：<code>{{ commonPassword }}</code></span></div>
        <div class="account-grid">
          <button v-for="item in accounts" :key="item.username" type="button" class="account-button" :disabled="auth.loading" @click="loginAs(item.username)">
            <span>{{ item.role }}</span><code>{{ item.username }}</code>
          </button>
        </div>
      </div>
      <form @submit.prevent="submit">
        <label>用户名<input v-model.trim="username" autocomplete="username" maxlength="80" required /></label>
        <label>密码<input v-model="password" type="password" autocomplete="current-password" required /></label>
        <p v-if="auth.error" class="login-error">{{ auth.error }}</p>
        <button class="login-button" type="submit" :disabled="auth.loading || !username || !password">{{ auth.loading ? '正在验证…' : '登录平台' }}</button>
      </form>
      <div class="credential-note">公开体验环境仅使用示例数据；账号权限、数据范围和高风险操作均由服务端控制。</div>
    </section>
  </main>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { getDemoAccounts } from '../services/api.js'
import { useAuthStore } from '../stores/authStore.js'

const auth = useAuthStore()
const username = ref('manager')
const password = ref('123456')
const commonPassword = ref('123456')
const accounts = ref([
  { username: 'inspector', role: '一线巡检员' },
  { username: 'teamlead', role: '班组长' },
  { username: 'manager', role: '运维主管' },
  { username: 'aiadmin', role: 'AI管理员' },
  { username: 'auditor', role: '安全审计员' }
])

onMounted(async () => {
  try {
    const payload = await getDemoAccounts()
    if (payload.commonPassword) commonPassword.value = payload.commonPassword
    if (payload.accounts?.length) accounts.value = payload.accounts
  } catch { /* 使用内置体验账号 */ }
})

async function loginAs(value) {
  username.value = value
  password.value = commonPassword.value
  auth.error = ''
  try { await auth.login(username.value, password.value) } catch { /* 错误由 store 展示 */ }
}
async function submit() { try { await auth.login(username.value, password.value) } catch { /* 错误由 store 展示 */ } }
</script>

<style scoped>
.login-shell{min-height:100vh;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(440px,.85fr);background:#eef3f9}.login-panel{display:flex;flex-direction:column;justify-content:center;padding:8vw;background:radial-gradient(circle at 20% 10%,rgba(59,130,246,.35),transparent 35%),linear-gradient(145deg,#081224,#0f2b60);color:#fff}.login-brand{display:flex;align-items:center;gap:18px}.brand-icon{display:grid;place-items:center;width:58px;height:58px;border-radius:18px;background:#2563eb;font-size:28px;box-shadow:0 20px 45px rgba(37,99,235,.35)}.login-brand p{margin:0 0 5px;color:#93c5fd;font-weight:800;letter-spacing:.08em}.login-brand h1{margin:0;font-size:clamp(30px,4vw,54px);letter-spacing:-.05em}.login-intro{max-width:720px;margin:34px 0 28px;color:#dbeafe;font-size:18px;line-height:1.85}.security-summary{display:flex;flex-wrap:wrap;gap:10px}.security-summary span{padding:9px 13px;border:1px solid rgba(255,255,255,.17);border-radius:999px;background:rgba(255,255,255,.07);font-size:13px;font-weight:800}.login-card{align-self:center;margin:36px;width:min(520px,calc(100% - 56px));padding:34px;border:1px solid #dbe3ee;border-radius:24px;background:#fff;box-shadow:0 28px 70px rgba(15,23,42,.14)}.eyebrow{margin:0;color:#2563eb;font-size:13px;font-weight:900;letter-spacing:.12em}.login-card h2{margin:8px 0;font-size:30px}.muted{color:#64748b;line-height:1.65}.demo-box{margin-top:20px;padding:16px;border:1px solid #dbeafe;border-radius:16px;background:#f8fbff}.demo-title{display:flex;justify-content:space-between;gap:12px;align-items:center;color:#334155;font-size:13px}.demo-title code{color:#1d4ed8;font-weight:900}.account-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin-top:12px}.account-button{display:flex;justify-content:space-between;gap:8px;padding:10px 12px;border:1px solid #cbd5e1;border-radius:11px;background:#fff;color:#334155;cursor:pointer}.account-button:hover{border-color:#2563eb;background:#eff6ff}.account-button:disabled{opacity:.6;cursor:wait}.account-button span{font-weight:800}.account-button code{color:#2563eb}.login-card form{display:grid;gap:16px;margin-top:20px}.login-card label{display:grid;gap:8px;color:#334155;font-weight:800}.login-card input{border:1px solid #cbd5e1;border-radius:12px;padding:13px 14px;font:inherit;outline:none}.login-card input:focus{border-color:#2563eb;box-shadow:0 0 0 4px rgba(37,99,235,.12)}.login-button{border:0;border-radius:12px;padding:14px;background:#2563eb;color:white;font-weight:900;cursor:pointer}.login-button:disabled{opacity:.55;cursor:not-allowed}.login-error{margin:0;color:#b91c1c;font-weight:800}.credential-note{margin-top:18px;padding:13px;border-radius:14px;background:#f8fafc;color:#64748b;font-size:13px;line-height:1.65}@media(max-width:920px){.login-shell{grid-template-columns:1fr}.login-panel{padding:50px 28px}.login-card{margin:30px auto 70px}.account-grid{grid-template-columns:1fr}}
</style>
