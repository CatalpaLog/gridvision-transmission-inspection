import { useTaskStore } from '../stores/taskStore.js'

export function useAudit() {
  const store = useTaskStore()
  const record = (action, module, before = '-', after = '-', reason = '业务操作留痕') => store.auditLog(action, module, before, after, reason)
  const confirm = (action, module, before, after, reason, effect = '', payload = {}) => store.confirmHighRisk(action, module, before, after, reason, effect, payload)
  return { record, confirm }
}
