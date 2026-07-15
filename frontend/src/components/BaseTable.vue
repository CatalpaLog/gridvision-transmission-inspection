<template>
  <section>
    <div v-if="searchable || selectable || $slots.toolbar" class="toolbar">
      <div class="left">
        <input v-if="searchable" v-model="keyword" class="search" :placeholder="placeholder" />
        <select v-if="filterKey" v-model="filterValue" class="search slim">
          <option value="">全部</option>
          <option v-for="item in filterOptions" :key="item" :value="item">{{ item }}</option>
        </select>
        <span v-if="selectable" class="small">已选 {{ selectedRows.length }} 条</span>
      </div>
      <div class="right">
        <button v-if="selectable" class="btn" :disabled="!pagedRows.length" @click="togglePageSelect">{{ isPageSelected ? '取消本页' : '选择本页' }}</button>
        <slot name="toolbar" :selected="selectedRows" :clear-selected="clearSelected" />
      </div>
    </div>
    <div v-if="!pagedRows.length" class="empty">暂无数据，可调整筛选或新增记录</div>
    <table v-else class="table">
      <thead>
        <tr>
          <th v-if="selectable" class="select-col"><input type="checkbox" :checked="isPageSelected" @change="togglePageSelect" /></th>
          <th v-for="(head, i) in headers" :key="head" @click="sortBy(keys[i])">{{ head }} <span v-if="sortKey === keys[i]">{{ sortAsc ? '↑' : '↓' }}</span></th>
          <th v-if="$slots.actions">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(row, rowIndex) in pagedRows" :key="rowKey(row, rowIndex)" :class="{ selected: selectedKeys.includes(rowKey(row, rowIndex)) }">
          <td v-if="selectable" class="select-col"><input type="checkbox" :checked="selectedKeys.includes(rowKey(row, rowIndex))" @change="toggleRow(row, rowIndex)" /></td>
          <td v-for="key in keys" :key="key"><slot :name="`cell-${key}`" :row="row">{{ row[key] }}</slot></td>
          <td v-if="$slots.actions"><slot name="actions" :row="row" :index="rowIndex" /></td>
        </tr>
      </tbody>
    </table>
    <div v-if="filteredRows.length > pageSize" class="pager">
      <button class="btn" :disabled="page === 1" @click="page -= 1">上一页</button>
      <span class="small">第 {{ page }} / {{ totalPage }} 页，共 {{ filteredRows.length }} 条</span>
      <button class="btn" :disabled="page === totalPage" @click="page += 1">下一页</button>
    </div>
  </section>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
const props = defineProps({
  headers: { type: Array, required: true },
  keys: { type: Array, required: true },
  rows: { type: Array, required: true },
  searchable: { type: Boolean, default: true },
  selectable: { type: Boolean, default: false },
  placeholder: { type: String, default: '搜索关键字' },
  pageSize: { type: Number, default: 8 },
  filterKey: { type: String, default: '' }
})
const emit = defineEmits(['selection-change'])
const keyword = ref('')
const page = ref(1)
const sortKey = ref('')
const sortAsc = ref(true)
const filterValue = ref('')
const selectedKeys = ref([])
const selectedRows = computed(() => props.rows.filter((row, index) => selectedKeys.value.includes(rowKey(row, index))))
const filterOptions = computed(() => props.filterKey ? [...new Set(props.rows.map((r) => r[props.filterKey]).filter(Boolean))] : [])
const filteredRows = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  let rows = props.rows.filter((row) => !kw || Object.values(row).some((v) => String(v).toLowerCase().includes(kw)))
  if (props.filterKey && filterValue.value) rows = rows.filter((row) => row[props.filterKey] === filterValue.value)
  if (sortKey.value) rows = [...rows].sort((a, b) => String(a[sortKey.value]).localeCompare(String(b[sortKey.value]), 'zh-CN') * (sortAsc.value ? 1 : -1))
  return rows
})
const totalPage = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / props.pageSize)))
const pagedRows = computed(() => filteredRows.value.slice((page.value - 1) * props.pageSize, page.value * props.pageSize))
const rowKey = (row, index) => String(row.id || row.name || row.no || row.code || index)
const isPageSelected = computed(() => pagedRows.value.length > 0 && pagedRows.value.every((row, index) => selectedKeys.value.includes(rowKey(row, index))))
const sortBy = (key) => { if (!key) return; if (sortKey.value === key) sortAsc.value = !sortAsc.value; else { sortKey.value = key; sortAsc.value = true } }
const clearSelected = () => { selectedKeys.value = []; emit('selection-change', []) }
const toggleRow = (row, index) => {
  const key = rowKey(row, index)
  selectedKeys.value = selectedKeys.value.includes(key) ? selectedKeys.value.filter((item) => item !== key) : [...selectedKeys.value, key]
  emit('selection-change', selectedRows.value)
}
const togglePageSelect = () => {
  const pageKeys = pagedRows.value.map((row, index) => rowKey(row, index))
  selectedKeys.value = isPageSelected.value ? selectedKeys.value.filter((key) => !pageKeys.includes(key)) : [...new Set([...selectedKeys.value, ...pageKeys])]
  emit('selection-change', selectedRows.value)
}
watch([keyword, filterValue], () => { page.value = 1; clearSelected() })
watch(() => props.rows, clearSelected)
</script>
<style scoped>
th { cursor:pointer; }
.pager { display:flex; align-items:center; justify-content:flex-end; gap:8px; margin-top:12px; }
.search.slim { min-width: 160px; }
.select-col { width:42px; text-align:center; }
tr.selected { background:#eff6ff; }
</style>
