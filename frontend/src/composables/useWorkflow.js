import { useRouter } from 'vue-router'
import { useTaskStore } from '../stores/taskStore.js'

export function useWorkflow() {
  const router = useRouter()
  const store = useTaskStore()

  const openStep = (page, index) => {
    if (index > store.workflowStep) return
    store.openWorkflowStep(index)
    router.push(`/${page}`)
  }

  const rollbackTo = (index) => store.requestRollbackWorkflow(index)
  const handleCurrent = () => store.handleCurrentStep()
  const quickAdvance = () => store.quickAdvance()

  return { store, openStep, rollbackTo, handleCurrent, quickAdvance }
}
