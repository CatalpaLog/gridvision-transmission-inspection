const STORAGE_KEY = 'transmission-inspection-platform:task-draft:v1'
const LEGACY_KEYS = []
const WRITE_DELAY = 300

let saveTimer = null
let saving = false

export function useTaskPersistence(store) {
  const safeJsonParse = (raw) => {
    try {
      return raw ? JSON.parse(raw) : null
    } catch (_error) {
      window.localStorage.removeItem(STORAGE_KEY)
      store.markDraftReset('本地草稿损坏，已自动重置')
      return null
    }
  }

  const hydrate = () => {
    LEGACY_KEYS.forEach((key) => window.localStorage.removeItem(key))
    const draft = safeJsonParse(window.localStorage.getItem(STORAGE_KEY))
    if (!draft) {
      store.ensureTaskLayers()
      store.draftStatus = '未发现本地草稿，已使用系统基准数据'
      return
    }
    const ok = store.importPersistentDraft(draft)
    if (!ok) window.localStorage.removeItem(STORAGE_KEY)
  }

  const saveNow = () => {
    saving = true
    const draft = store.exportPersistentDraft()
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draft))
    store.markDraftSaved(draft.savedAt)
    window.setTimeout(() => { saving = false }, 0)
  }

  const scheduleSave = () => {
    if (saving) return
    window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(saveNow, WRITE_DELAY)
  }

  const watchDraft = () => store.$subscribe(() => scheduleSave(), { detached: true, flush: 'post' })

  const clearDraft = () => {
    window.localStorage.removeItem(STORAGE_KEY)
    store.markDraftReset('本地草稿已清除，刷新后将回到系统基准数据')
  }

  return { hydrate, watchDraft, clearDraft, storageKey: STORAGE_KEY }
}
