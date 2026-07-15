import { defineStore } from 'pinia'
import { useTaskStore } from './taskStore.js'

export const useAuditStore = defineStore('audit', {
  getters: {
    rows() {
      return useTaskStore().audit
    }
  }
})
