<template>
  <div class="card review-canvas">
    <div class="canvas-head">
      <div>
        <h3>图片复核画布</h3>
        <p class="small">模型框与人工证据分层展示；显示模式、人工问题说明与正式定级均不会修改模型原始分数。</p>
      </div>
      <div class="mode-badges">
        <span class="pill" :class="store.inferenceStatus === 'success' ? 'green' : 'gray'">{{ inferenceStatusText }}</span>
        <span class="pill blue">{{ store.reviewImage.source }}</span>
      </div>
    </div>

    <div class="tool-row">
      <span class="tool-title">当前素材实时视图</span>
      <button class="mini-btn" :class="{ active: viewMode === 'visible' }" @click="setMode('visible')">原始图像</button>
      <button class="mini-btn hot" :class="{ active: viewMode === 'infrared' }" @click="setMode('infrared')">红外伪彩</button>
      <button class="mini-btn" :class="{ active: viewMode === 'enhanced' }" @click="setMode('enhanced')">细节增强</button>
      <button class="mini-btn" :class="{ active: viewMode === 'lowlight' }" @click="setMode('lowlight')">低照度增强</button>
      <button class="mini-btn night" :class="{ active: viewMode === 'night' }" @click="setMode('night')">夜间场景模拟</button>
      <label v-if="viewMode === 'night'" class="night-control">
        黑暗强度
        <input v-model.number="nightStrength" type="range" min="55" max="95" step="5" @input="renderCurrentMode" />
        <b>{{ nightStrength }}%</b>
      </label>
      <span class="tool-title">图层</span>
      <label class="compare-switch"><input v-model="showModelLayer" type="checkbox" /> 模型框</label>
      <label class="compare-switch"><input v-model="showHumanLayer" type="checkbox" /> 人工框</label>
      <span class="tool-title">缩放</span>
      <button class="mini-btn" @click="zoomOut">−</button>
      <button class="mini-btn" @click="resetZoom">{{ Math.round(zoom * 100) }}%</button>
      <button class="mini-btn" @click="zoomIn">＋</button>
    </div>

    <div
      ref="photoRef"
      class="photo"
      :class="{ drawing: drawMode }"
      @pointerdown="onCanvasDown"
      @pointermove="onCanvasMove"
      @pointerup="onCanvasUp"
      @pointerleave="onCanvasLeave"
    >
      <div :class="['image-layer', `mode-${viewMode}`]" :style="photoZoomStyle">
        <img
          ref="sourceImageRef"
          crossorigin="anonymous"
          :src="resolvedImageUrl"
          :alt="store.reviewImage.name"
          draggable="false"
          @load="onImageLoad"
          @error="onImageError"
        />
        <canvas v-show="viewMode !== 'visible'" ref="viewCanvasRef" class="view-canvas" aria-label="当前素材实时转换画布"></canvas>
        <div v-if="imageLoadState === 'error'" class="image-error-panel">
          <b>图片加载失败</b>
          <span>系统已选择素材，但当前地址无法读取。请确认平台 API 已启动，或重新从系统素材库选择。</span>
          <small>{{ resolvedImageUrl }}</small>
        </div>
        <div
          v-for="box in visibleBoxes"
          :key="box.id"
          class="detect-box"
          :class="{
            selected: box.id === store.reviewBox?.id,
            model: box.source === '模型推理',
            human: box.source === '人工补框' || box.source === '人工框定',
            preset: box.source === '待推理',
            incomplete: box.source !== '待推理' && !box.annotationComplete
          }"
          :style="boxStyle(box)"
          @click.stop="store.selectReviewBox(box.id)"
        >
          <span>{{ boxLabel(box) }}</span>
        </div>
        <div v-if="draftBox" class="detect-box draft" :style="draftStyle"><span>人工补框中</span></div>
      </div>
      <div class="caption">{{ store.reviewImage.name }}｜{{ viewModeLabel }}</div>
      <div class="modality-note"><b>采集模态：{{ sourceModality }}</b><span>{{ displayModeNote }}</span></div>
      <div class="meta-card">
        <b>推理证据</b>
        <span>输入哈希：{{ inputHash }}</span>
        <span>模型：{{ modelName }}</span>
        <span>耗时：{{ latencyText }}</span>
      </div>
    </div>

    <div class="ruler">
      <b>三层结果：</b>
      模型原始分数 {{ modelScoreText }}；规则风险 {{ store.ruleRisk.score }}/100（{{ store.ruleRisk.level }}）；人工等级 {{ store.defectLevel }}。
      <span v-if="store.reviewBox">当前框：{{ store.reviewBox.source }}，{{ sizeText }}。</span>
    </div>

    <section class="annotation-editor" aria-label="问题标注说明">
      <div class="annotation-head">
        <div>
          <h4>问题标注与风险说明</h4>
          <p>选中模型框或人工框后，必须说明“哪里有问题、为什么有风险、建议如何处置”。支持自定义问题，不再只有笼统的“风险候选”。</p>
        </div>
        <span class="pill" :class="store.reviewAnnotationStatus.ready ? 'green' : 'yellow'">
          已说明 {{ store.reviewAnnotationStatus.completed }}/{{ store.reviewAnnotationStatus.total }} 个框
        </span>
      </div>

      <div v-if="!store.reviewBox" class="annotation-empty">请先运行推理，或开启人工补框并在图片上拖拽出问题区域。</div>
      <form v-else class="annotation-form" @submit.prevent="saveAnnotation">
        <div class="selected-box-summary">
          <b>{{ store.reviewBox.id }}</b>
          <span>来源：{{ store.reviewBox.source }}</span>
          <span v-if="store.reviewBox.source === '模型推理'">模型原标签：{{ store.reviewBox.label }}｜原始分数 {{ store.reviewBox.confidence }}%</span>
          <span v-else>人工证据框：{{ sizeText }}</span>
        </div>
        <label>
          <span>问题类型 <i>必填</i></span>
          <select v-model="annotationForm.humanIssueType">
            <option value="">请选择问题类型</option>
            <option v-for="item in issueTypeOptions" :key="item" :value="item">{{ item }}</option>
          </select>
        </label>
        <label v-if="annotationForm.humanIssueType === '自定义问题'">
          <span>自定义问题名称 <i>必填</i></span>
          <input v-model.trim="annotationForm.customIssueType" maxlength="40" placeholder="例如：均压环偏移、销钉疑似缺失" />
        </label>
        <label>
          <span>问题部位 <i>必填</i></span>
          <input v-model.trim="annotationForm.issueLocation" list="issue-location-options" maxlength="60" placeholder="例如：绝缘子串第4片伞裙右侧" />
          <datalist id="issue-location-options">
            <option v-for="item in issueLocationOptions" :key="item" :value="item" />
          </datalist>
        </label>
        <label class="wide-field">
          <span>异常现象与风险原因 <i>必填</i></span>
          <textarea v-model.trim="annotationForm.issueReason" rows="3" maxlength="300" placeholder="例如：第4片伞裙边缘出现明显缺口，连续两片存在污秽沉积；雨雾条件下可能增加沿面放电风险。"></textarea>
          <small>{{ annotationForm.issueReason.length }}/300</small>
        </label>
        <label>
          <span>建议处置</span>
          <select v-model="annotationForm.recommendedAction">
            <option value="">请选择建议处置</option>
            <option v-for="item in actionOptions" :key="item" :value="item">{{ item }}</option>
          </select>
        </label>
        <div class="annotation-actions">
          <button class="btn green" type="submit">保存问题说明</button>
          <button class="btn" type="button" @click="fillExampleAnnotation">填入示例说明</button>
          <button class="btn" type="button" @click="clearAnnotationForm">清空表单</button>
        </div>
      </form>

      <div v-if="store.reviewAnnotationStatus.total" class="annotation-list">
        <button
          v-for="box in store.reviewBoxes.filter((item) => item.source !== '待推理')"
          :key="box.id"
          type="button"
          :class="['annotation-chip', { active: box.id === store.reviewBox?.id, complete: box.annotationComplete }]"
          @click="store.selectReviewBox(box.id)"
        >
          <b>{{ box.annotationComplete ? issueName(box) : '待说明问题' }}</b>
          <span>{{ box.annotationComplete ? `${box.issueLocation}｜${box.issueReason}` : `${box.id}｜点击补充原因` }}</span>
        </button>
      </div>
    </section>

    <div class="action-groups">
      <div class="action-group">
        <span>人工证据编辑</span>
        <button :class="['btn', 'yellow', { active: drawMode }]" @click="toggleDraw">{{ drawMode ? '连续补框中' : '开启人工补框' }}</button>
        <button class="btn" :disabled="!store.reviewBox" @click="store.moveReviewBox()">微调选中框</button>
        <button class="btn red" :disabled="!store.reviewBox" @click="store.deleteReviewBox">删除选中框</button>
        <button class="btn red" :disabled="!store.reviewBoxes.length" @click="store.clearReviewBoxes">清空全部框</button>
      </div>
      <div class="action-group">
        <span>模型复算与回流</span>
        <button class="btn" :disabled="!store.reviewBox || store.inferenceStatus === 'running'" @click="store.reRunReviewOnBox">对选中ROI重新推理</button>
        <button class="btn yellow" :disabled="!store.modelOutput" @click="store.markFalsePositive">标记误检</button>
        <button class="btn" @click="store.retakeAtMarkedRegion">退回重拍</button>
      </div>
      <div class="action-group decision">
        <span>人工定级入口</span>
        <button class="btn" :disabled="!store.reviewAnnotationStatus.ready" @click="emitGrade('一般')">定级一般</button>
        <button class="btn yellow" :disabled="!store.reviewAnnotationStatus.ready" @click="emitGrade('严重')">定级严重</button>
        <button class="btn red" :disabled="!store.reviewAnnotationStatus.ready" @click="emitGrade('危急')">定级危急</button>
        <button class="btn green" :disabled="store.defectLevel === '未定级' || !store.reviewAnnotationStatus.ready" @click="store.confirmDefect">确认并进入报告门禁</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useTaskStore } from '../stores/taskStore.js'
import { resolveAssetUrl } from '../services/api.js'

const emit = defineEmits(['grade'])
const store = useTaskStore()
const photoRef = ref(null)
const sourceImageRef = ref(null)
const viewCanvasRef = ref(null)
const viewMode = ref('visible')
const showModelLayer = ref(true)
const showHumanLayer = ref(true)
const zoom = ref(1)
const drawMode = ref(false)
const drawing = ref(false)
const start = ref(null)
const draftBox = ref(null)
const imageLoadState = ref('loading')
const nightStrength = ref(80)
const imageMetrics = ref({ left: 0, top: 0, width: 0, height: 0 })
let resizeObserver

const issueTypeOptions = [
  '绝缘子破损', '绝缘子裂纹', '绝缘子污秽/污闪', '绝缘子掉串/脱落', '金具锈蚀',
  '连接件松动/缺失', '导线异物', '鸟巢/漂浮物', '疑似热斑', '疑似放电',
  '遮挡/模糊/曝光问题', '正常结构/模型误检', '自定义问题'
]
const issueLocationOptions = ['绝缘子串整体', '绝缘子伞裙', '绝缘子钢帽/钢脚', '均压环', '连接金具', '销钉/螺栓', '导线', '横担', '杆塔构件', '背景干扰区域']
const actionOptions = ['继续观察并纳入复检', '补拍可见光近景', '补拍红外热成像', '补拍紫外放电图像', '安排现场人工核验', '生成普通整改工单', '生成优先整改工单', '立即告警并抢修', '标记为模型误检并回流']
const annotationForm = reactive({ humanIssueType: '', customIssueType: '', issueLocation: '', issueReason: '', recommendedAction: '' })

const resolvedImageUrl = computed(() => resolveAssetUrl(store.reviewImage.url))
watch(resolvedImageUrl, () => { imageLoadState.value = 'loading'; resetZoom() })
const clampByte = (value) => Math.max(0, Math.min(255, Math.round(value)))
const hslToRgb = (h, s, l) => {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0, g = 0, b = 0
  if (h < 60) [r, g] = [c, x]
  else if (h < 120) [r, g] = [x, c]
  else if (h < 180) [g, b] = [c, x]
  else if (h < 240) [g, b] = [x, c]
  else if (h < 300) [r, b] = [x, c]
  else [r, b] = [c, x]
  return [clampByte((r + m) * 255), clampByte((g + m) * 255), clampByte((b + m) * 255)]
}

const updateImageMetrics = () => {
  const image = sourceImageRef.value
  const photo = photoRef.value
  if (!image?.naturalWidth || !photo) return
  const rect = photo.getBoundingClientRect()
  const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight)
  const width = image.naturalWidth * scale
  const height = image.naturalHeight * scale
  imageMetrics.value = { left: (rect.width - width) / 2, top: (rect.height - height) / 2, width, height }
}

const renderCurrentMode = async () => {
  if (viewMode.value === 'visible') return
  await nextTick()
  const image = sourceImageRef.value
  const canvas = viewCanvasRef.value
  const photo = photoRef.value
  if (!image?.complete || !image.naturalWidth || !canvas || !photo) return
  const work = document.createElement('canvas')
  work.width = image.naturalWidth
  work.height = image.naturalHeight
  const workCtx = work.getContext('2d', { willReadFrequently: true })
  workCtx.drawImage(image, 0, 0)
  const pixels = workCtx.getImageData(0, 0, work.width, work.height)
  const data = pixels.data
  const strength = nightStrength.value / 100
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    if (viewMode.value === 'infrared') {
      const [nr, ng, nb] = hslToRgb((1 - Math.pow(luminance, .82)) * 240, .96, .5)
      data[i] = nr; data[i + 1] = ng; data[i + 2] = nb
    } else if (viewMode.value === 'enhanced') {
      const contrast = 1.48
      data[i] = clampByte((r - 128) * contrast + 128 + (r - luminance * 255) * .14)
      data[i + 1] = clampByte((g - 128) * contrast + 128 + (g - luminance * 255) * .14)
      data[i + 2] = clampByte((b - 128) * contrast + 128 + (b - luminance * 255) * .14)
    } else if (viewMode.value === 'lowlight') {
      const gamma = .58
      const lift = 18
      data[i] = clampByte(Math.pow(r / 255, gamma) * 235 + lift)
      data[i + 1] = clampByte(Math.pow(g / 255, gamma) * 238 + lift)
      data[i + 2] = clampByte(Math.pow(b / 255, gamma) * 245 + lift)
    } else if (viewMode.value === 'night') {
      const pixel = i / 4
      const x = pixel % work.width
      const y = Math.floor(pixel / work.width)
      const nx = (x / work.width - .5) * 2
      const ny = (y / work.height - .5) * 2
      const vignette = Math.max(.2, 1 - (nx * nx + ny * ny) * (.42 + strength * .38))
      const exposure = .31 - strength * .23
      const sensorNoise = (((x * 17 + y * 29) % 23) - 11) * (1.1 + strength * 1.8)
      const base = luminance * 255 * exposure * vignette
      data[i] = clampByte(base * .52 + sensorNoise)
      data[i + 1] = clampByte(base * .68 + sensorNoise)
      data[i + 2] = clampByte(base * 1.12 + 5 + sensorNoise)
    }
  }
  workCtx.putImageData(pixels, 0, 0)
  const rect = photo.getBoundingClientRect()
  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.max(1, Math.round(rect.width * ratio))
  canvas.height = Math.max(1, Math.round(rect.height * ratio))
  const ctx = canvas.getContext('2d')
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(0, 0, rect.width, rect.height)
  const scale = Math.min(rect.width / work.width, rect.height / work.height)
  const width = work.width * scale, height = work.height * scale
  ctx.drawImage(work, (rect.width - width) / 2, (rect.height - height) / 2, width, height)
}

const onImageLoad = () => {
  imageLoadState.value = 'loaded'
  updateImageMetrics()
  renderCurrentMode()
}
const onImageError = () => { imageLoadState.value = 'error' }
const viewModeLabel = computed(() => ({ visible: '原始图像', infrared: '红外伪彩实时预览', enhanced: '细节增强实时预览', lowlight: '低照度增强实时预览', night: `夜间场景模拟 ${nightStrength.value}%` }[viewMode.value]))
const sourceModality = computed(() => store.reviewImage.modality || '可见光')
const displayModeNote = computed(() => {
  if (viewMode.value === 'infrared') return sourceModality.value.includes('红外') ? '当前素材声明为红外采集；这里只调整显示色阶，不生成或篡改温度值。' : '由当前图像实时生成伪彩预览，非真实红外测温数据。'
  if (viewMode.value === 'enhanced') return '只增强当前素材的对比度与边缘可见性，不替换原图。'
  if (viewMode.value === 'lowlight') return '对当前素材进行亮度提升，呈现低照度增强后的观察效果。'
  if (viewMode.value === 'night') return '把当前素材实时转换为蓝黑夜间效果，并加入暗角与传感器噪声；用于光照鲁棒性检查，不替代真实夜间采集数据。'
  return '显示当前选中或上传素材的原始像素。'
})
const inferenceStatusText = computed(() => ({ idle: '待运行推理', running: '推理中', success: '推理已完成', error: '推理失败' }[store.inferenceStatus] || '待运行推理'))
const visibleBoxes = computed(() => store.reviewBoxes.filter((box) => {
  if (box.source === '模型推理') return showModelLayer.value
  if (['人工补框', '人工框定'].includes(box.source)) return showHumanLayer.value
  return true
}))
const boxStyle = (box) => {
  const m = imageMetrics.value
  if (!m.width || !m.height) return { left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` }
  return {
    left: `${m.left + (Number(box.x) / 100) * m.width}px`,
    top: `${m.top + (Number(box.y) / 100) * m.height}px`,
    width: `${(Number(box.w) / 100) * m.width}px`,
    height: `${(Number(box.h) / 100) * m.height}px`
  }
}
const draftStyle = computed(() => draftBox.value ? boxStyle(draftBox.value) : {})
const photoZoomStyle = computed(() => ({ transform: `scale(${zoom.value})`, transformOrigin: 'center center' }))
const sizeText = computed(() => {
  if (!store.reviewBox) return '未选择'
  const length = Math.max(2, Math.round(Number(store.reviewBox.w || 0) * 1.8))
  const height = Math.max(2, Math.round(Number(store.reviewBox.h || 0) * 1.4))
  return `约 ${length}cm × ${height}cm`
})
const modelScoreText = computed(() => store.modelOutput ? `${store.modelOutput.confidence}%` : '未运行')
const inputHash = computed(() => store.modelOutput?.input?.sha256?.slice(0, 12) || '运行后生成')
const modelName = computed(() => store.modelOutput ? `${store.modelOutput.model} ${store.modelOutput.modelVersion}` : 'CV-Heuristic Fallback 1.0.0')
const latencyText = computed(() => store.modelOutput ? `${store.modelOutput.latencyMs}ms` : '运行后生成')
const issueName = (box) => box.humanIssueType === '自定义问题' ? box.customIssueType : box.humanIssueType
const boxLabel = (box) => {
  if (box.annotationComplete) return `${issueName(box)}｜${box.issueLocation}`
  if (box.source === '模型推理' && box.confidence !== null && box.confidence !== undefined) return `${box.label}｜原始${box.confidence}%｜待人工说明`
  return `${box.label}｜待说明原因`
}
const setMode = (mode) => {
  viewMode.value = mode
  zoom.value = 1
  renderCurrentMode()
}
watch(viewMode, renderCurrentMode)
watch(resolvedImageUrl, () => { if (imageLoadState.value === 'loaded') renderCurrentMode() })
const zoomIn = () => { zoom.value = Math.min(1.5, Number((zoom.value + 0.1).toFixed(1))) }
const zoomOut = () => { zoom.value = Math.max(0.8, Number((zoom.value - 0.1).toFixed(1))) }
const resetZoom = () => { zoom.value = 1 }
const toggleDraw = () => {
  drawMode.value = !drawMode.value
  zoom.value = 1
  draftBox.value = null
  store.notify(drawMode.value ? '人工补框已开启：拖拽新增区域后，请填写问题类型、部位和风险原因' : '已退出人工补框模式')
}
const pointFromEvent = (event) => {
  const rect = photoRef.value.getBoundingClientRect()
  const m = imageMetrics.value
  const px = event.clientX - rect.left
  const py = event.clientY - rect.top
  if (!m.width || px < m.left || px > m.left + m.width || py < m.top || py > m.top + m.height) return null
  return {
    x: Math.max(0, Math.min(100, ((px - m.left) / m.width) * 100)),
    y: Math.max(0, Math.min(100, ((py - m.top) / m.height) * 100))
  }
}
const onCanvasDown = (event) => {
  if (!drawMode.value) return
  const p = pointFromEvent(event)
  if (!p) { store.notify('请在实际图片范围内拖拽标注', 'warn'); return }
  drawing.value = true
  start.value = p
  draftBox.value = { x: p.x, y: p.y, w: 1, h: 1 }
}
const onCanvasMove = (event) => {
  if (!drawing.value || !start.value) return
  const p = pointFromEvent(event)
  if (!p) return
  draftBox.value = { x: Math.min(start.value.x, p.x), y: Math.min(start.value.y, p.y), w: Math.max(2, Math.abs(p.x - start.value.x)), h: Math.max(2, Math.abs(p.y - start.value.y)) }
}
const onCanvasUp = () => {
  if (!drawing.value || !draftBox.value) return
  drawing.value = false
  const index = store.reviewBoxes.filter((box) => ['人工补框', '人工框定'].includes(box.source)).length + 1
  store.setReviewBox({ ...draftBox.value, label: `待补充问题说明-${index}`, source: '人工补框', confidence: null }, '人工拖拽新增证据框；等待补充问题类型、部位和风险原因；不改变模型原始输出')
  draftBox.value = null
  loadAnnotationFromSelected()
}
const onCanvasLeave = () => { if (drawing.value) onCanvasUp() }
const emitGrade = (level) => {
  if (!store.reviewAnnotationStatus.ready) { store.notify('请先补齐所有问题框的问题类型、部位和风险原因', 'warn'); return }
  emit('grade', level)
}

const loadAnnotationFromSelected = () => {
  const box = store.reviewBox
  annotationForm.humanIssueType = box?.humanIssueType || ''
  annotationForm.customIssueType = box?.customIssueType || ''
  annotationForm.issueLocation = box?.issueLocation || ''
  annotationForm.issueReason = box?.issueReason || ''
  annotationForm.recommendedAction = box?.recommendedAction || ''
}
const clearAnnotationForm = () => {
  annotationForm.humanIssueType = ''
  annotationForm.customIssueType = ''
  annotationForm.issueLocation = ''
  annotationForm.issueReason = ''
  annotationForm.recommendedAction = ''
}
const fillExampleAnnotation = () => {
  annotationForm.humanIssueType = '绝缘子破损'
  annotationForm.customIssueType = ''
  annotationForm.issueLocation = '绝缘子串第4片伞裙右侧'
  annotationForm.issueReason = '伞裙边缘存在明显缺口且轮廓不连续；在雨雾条件下可能加剧局部电场畸变和沿面放电风险，建议结合近景复拍确认。'
  annotationForm.recommendedAction = '安排现场人工核验'
}
const saveAnnotation = () => {
  if (!store.reviewBox) return
  store.updateReviewBoxAnnotation(store.reviewBox.id, { ...annotationForm })
}
watch(() => store.reviewBox?.id, loadAnnotationFromSelected)
watch(() => [store.reviewBox?.humanIssueType, store.reviewBox?.customIssueType, store.reviewBox?.issueLocation, store.reviewBox?.issueReason, store.reviewBox?.recommendedAction], loadAnnotationFromSelected)

onMounted(() => {
  resizeObserver = new window.ResizeObserver(() => { updateImageMetrics(); renderCurrentMode() })
  if (photoRef.value) resizeObserver.observe(photoRef.value)
  loadAnnotationFromSelected()
})
onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<style scoped>
.review-canvas{overflow:hidden}.canvas-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.canvas-head h3{margin-bottom:6px}.mode-badges{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.tool-row{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:12px 0}.tool-title{font-size:12px;font-weight:900;color:#475569;background:#f1f5f9;border-radius:999px;padding:7px 10px}.mini-btn{border:0;border-radius:999px;padding:8px 12px;background:#eef4ff;color:#2563eb;font-weight:900;cursor:pointer}.mini-btn.hot{background:#fff7ed;color:#c2410c}.mini-btn.night{background:#172554;color:#dbeafe}.mini-btn.active{box-shadow:inset 0 0 0 2px #2563eb;background:#dbeafe;color:#1d4ed8}.mini-btn.night.active{background:#0f172a;color:#fff;box-shadow:inset 0 0 0 2px #60a5fa}.night-control{display:flex;align-items:center;gap:7px;font-size:12px;font-weight:800;color:#334155;background:#eef2ff;border-radius:999px;padding:6px 10px}.night-control input{width:96px;padding:0}.compare-switch{display:inline-flex;align-items:center;gap:6px;color:#475569;font-size:13px;font-weight:800;background:#f8fafc;border-radius:999px;padding:8px 10px}.photo{position:relative;height:430px;border-radius:18px;overflow:hidden;background:#0f172a;user-select:none}.photo.drawing{cursor:crosshair;box-shadow:inset 0 0 0 3px rgba(245,158,11,.55)}.image-layer{position:absolute;inset:0;transition:transform .18s ease}.image-layer img{position:relative;z-index:0;width:100%;height:100%;object-fit:contain;display:block}.view-canvas{position:absolute;inset:0;z-index:1;width:100%;height:100%;pointer-events:none}.image-error-panel{position:absolute;inset:20px;display:grid;place-content:center;gap:8px;text-align:center;padding:28px;border:1px dashed #fca5a5;border-radius:18px;background:rgba(15,23,42,.96);color:#f8fafc;z-index:6}.image-error-panel b{font-size:22px;color:#fecaca}.image-error-panel span{max-width:560px;color:#cbd5e1}.image-error-panel small{word-break:break-all;color:#93c5fd}.detect-box{z-index:3;position:absolute;border:3px dashed #94a3b8;border-radius:9px;background:rgba(148,163,184,.12);cursor:pointer}.detect-box.model{border-color:#ef4444;background:rgba(239,68,68,.15)}.detect-box.human{border-color:#2563eb;background:rgba(37,99,235,.13)}.detect-box.preset{border-color:#94a3b8}.detect-box.incomplete{border-color:#f59e0b;background:rgba(245,158,11,.13)}.detect-box.selected{box-shadow:0 0 0 4px rgba(255,255,255,.5);border-style:solid}.detect-box.draft{border-color:#f59e0b;background:rgba(251,191,36,.18)}.detect-box span{position:absolute;left:0;top:-30px;background:#0f172a;color:#fff;padding:5px 9px;border-radius:999px;font-weight:900;font-size:12px;white-space:nowrap;max-width:360px;overflow:hidden;text-overflow:ellipsis}.caption{z-index:5;position:absolute;left:0;bottom:0;background:rgba(15,23,42,.88);color:#fff;padding:12px 18px;border-radius:0 18px 0 0;font-weight:800}.modality-note{position:absolute;left:12px;top:12px;z-index:5;display:grid;gap:2px;max-width:440px;background:rgba(15,23,42,.82);color:#fff;padding:9px 12px;border-radius:13px;font-size:12px;backdrop-filter:blur(6px)}.modality-note span{color:#dbeafe}.meta-card{z-index:5;position:absolute;right:12px;bottom:12px;background:rgba(255,255,255,.94);border:1px solid #dbeafe;border-radius:16px;padding:10px 12px;display:grid;gap:3px;color:#475569;font-size:12px;box-shadow:0 10px 24px rgba(15,23,42,.12)}.meta-card b{color:#0f172a}.ruler{margin-top:10px;padding:10px 12px;border-radius:14px;background:#f8fafc;color:#475569;border:1px solid #e2e8f0;line-height:1.7}.annotation-editor{margin-top:14px;padding:15px;border:1px solid #bfdbfe;border-radius:18px;background:linear-gradient(135deg,#f8fbff,#fff)}.annotation-head{display:flex;justify-content:space-between;gap:14px;align-items:flex-start}.annotation-head h4{margin:0 0 5px}.annotation-head p{margin:0;color:#64748b;font-size:13px;line-height:1.6}.annotation-empty{margin-top:12px;padding:18px;border:1px dashed #cbd5e1;border-radius:14px;color:#64748b;text-align:center}.annotation-form{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:11px;margin-top:13px}.annotation-form label{display:grid;gap:6px;color:#334155;font-size:13px;font-weight:800}.annotation-form label span i{color:#b91c1c;font-style:normal}.annotation-form input,.annotation-form select,.annotation-form textarea{width:100%;border:1px solid #cbd5e1;border-radius:11px;padding:9px;background:#fff;color:#0f172a}.annotation-form textarea{resize:vertical}.annotation-form small{text-align:right;color:#94a3b8}.wide-field{grid-column:span 2}.selected-box-summary{grid-column:1/-1;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 12px;border-radius:12px;background:#eff6ff;color:#334155;font-size:12px}.selected-box-summary b{color:#1d4ed8}.annotation-actions{grid-column:1/-1;display:flex;gap:7px;flex-wrap:wrap}.annotation-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-top:12px}.annotation-chip{border:1px solid #fed7aa;background:#fff7ed;border-radius:13px;padding:9px;text-align:left;cursor:pointer}.annotation-chip.complete{border-color:#bbf7d0;background:#f0fdf4}.annotation-chip.active{box-shadow:inset 0 0 0 2px #2563eb}.annotation-chip b,.annotation-chip span{display:block}.annotation-chip span{margin-top:3px;color:#64748b;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.action-groups{display:grid;grid-template-columns:1.2fr 1fr 1.15fr;gap:12px;margin-top:14px}.action-group{border:1px solid #e2e8f0;background:#f8fafc;border-radius:18px;padding:12px}.action-group span{display:block;font-weight:900;font-size:13px;color:#334155;margin-bottom:8px}.action-group .btn.active{box-shadow:inset 0 0 0 2px #f59e0b}@media(max-width:1100px){.action-groups,.annotation-form{grid-template-columns:1fr}.wide-field{grid-column:auto}.annotation-list{grid-template-columns:1fr}.photo{height:360px}.meta-card{position:static;margin:8px}}@media(max-width:720px){.annotation-head{display:grid}}
</style>
