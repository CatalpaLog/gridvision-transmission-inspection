import { defineStore } from 'pinia'
import { changePassword as changePasswordApi, getCurrentUser, login as loginApi, logout as logoutApi } from '../services/api.js'

const CSRF_KEY = 'transmission_csrf_token'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null,
    ready: false,
    loading: false,
    error: '',
    expiresAt: '',
    csrfToken: window.sessionStorage.getItem(CSRF_KEY) || ''
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.user),
    allowedPages: (state) => state.user?.pages || [],
    permissions: (state) => new Set(state.user?.permissions || [])
  },
  actions: {
    setSession(payload) {
      this.user = payload.user || null
      this.csrfToken = payload.csrfToken || ''
      this.expiresAt = payload.expiresAt || ''
      if (this.csrfToken) window.sessionStorage.setItem(CSRF_KEY, this.csrfToken)
      else window.sessionStorage.removeItem(CSRF_KEY)
    },
    clearSession() {
      this.user = null
      this.csrfToken = ''
      this.expiresAt = ''
      window.sessionStorage.removeItem(CSRF_KEY)
    },
    async bootstrap() {
      this.loading = true
      this.error = ''
      try {
        const payload = await getCurrentUser()
        this.setSession(payload)
      } catch (error) {
        this.clearSession()
        if (error.status && error.status !== 401) this.error = error.message
      } finally {
        this.loading = false
        this.ready = true
      }
    },
    async login(username, password) {
      this.loading = true
      this.error = ''
      try {
        const payload = await loginApi({ username, password })
        this.setSession(payload)
        return payload.user
      } catch (error) {
        this.error = error.status === 429
          ? '登录尝试过于频繁，请稍后再试。'
          : error.status === 401
            ? '用户名或密码错误。'
            : '登录服务连接失败，请确认后端服务已启动。'
        throw error
      } finally {
        this.loading = false
        this.ready = true
      }
    },
    async logout() {
      try { await logoutApi() } catch { /* 会话过期时仍清理本地状态 */ }
      this.clearSession()
    },
    async changePassword(currentPassword, newPassword) {
      const payload = await changePasswordApi({ currentPassword, newPassword })
      this.clearSession()
      return payload
    }
  }
})
