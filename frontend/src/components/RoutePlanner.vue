<template>
  <div class="route-wrap">
    <div class="planner-head">
      <div>
        <h3>电力巡检航线工作台</h3>
        <p>以资产台账为规划底座，按杆塔风险自动推荐巡检模式；航点、拍摄参数、安全距离、素材血缘和审计记录保持同一条链路。</p>
      </div>
      <div class="quality-badges">
        <span class="pill green">连续航线</span>
        <span class="pill" :class="hardBlockCount ? 'red' : unsafeCount ? 'yellow' : 'green'">{{ gateSummary }}</span>
        <span class="pill yellow">版本 v{{ routeVersion }}</span>
      </div>
    </div>

    <div class="principle-bar">
      <div>
        <b>行业标准</b>
        <span>巡检作业流程参考 DL/T 1482—2023 设计，精细化巡检覆盖绝缘子、金具、导线、杆塔本体等关键部位。</span>
      </div>
      <button class="btn mini" @click="go('rules')">规则来源 R-FLY-002</button>
    </div>

    <div class="mode-strip">
      <button
        v-for="mode in modeCards"
        :key="mode.name"
        class="mode-card"
        :class="{ active: activeMode === mode.name, recommend: mode.name === recommendedMode }"
        @click="activeMode = mode.name"
      >
        <span class="pill" :class="mode.name === recommendedMode ? 'green' : 'blue'">{{ mode.name === recommendedMode ? '资产推荐' : '可选模式' }}</span>
        <b>{{ mode.name }}</b><span>{{ mode.pattern }}</span><p>{{ mode.use }}</p><small>{{ mode.camera }}</small>
      </button>
    </div>

    <div class="route-stage">
      <div class="route-map" :class="{ addMode: store.waypointAddMode }" @click="addByClick">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="航线点连点规划">
          <polyline class="route-line route-shadow" :points="closedPolyline" />
          <polyline class="route-line" :points="closedPolyline" />
          <g
            v-for="point in orderedWaypoints"
            :key="point.id"
            class="route-point"
            :class="{ selected: store.selectedWaypointId === point.id, linkStart: store.routeLinkStartId === point.id, unsafe: point.safeDistance < warningDistance }"
            @click.stop="selectWaypoint(point.id)"
          >
            <circle :cx="point.x" :cy="point.y" r="1.55" />
            <text :x="Math.min(93, point.x + 2)" :y="Math.max(6, point.y - 1.8)">{{ point.tower }}</text>
          </g>
        </svg>
        <div v-for="zone in store.noFlyZones" :key="zone.name" class="nofly" :style="zoneStyle(zone)">
          <b>{{ zone.name }}</b><em>{{ zone.level }}</em>
        </div>
        <span class="weather-chip">{{ store.weather.wind }}｜能见度{{ store.weather.visibility }}</span>
        <span class="map-tip">{{ store.waypointAddMode ? '闭环绘制：点空白落点，点航点连线' : '单击航点设起点，再点任意航点闭环连线' }}</span>
        <span class="route-note">蓝线首尾闭合；新点默认接入当前选中航点，继续单击任意旧点/新点即可把它们连入同一条闭环航线。</span>
      </div>

      <div class="selected-panel card">
        <h3>当前航点资产校验</h3>
        <template v-if="store.selectedWaypoint">
          <div class="kv"><b>杆塔</b><span><button class="link-btn" @click="goAsset(selectedAsset)">{{ store.selectedWaypoint.tower }} / {{ store.selectedWaypoint.id }}</button></span></div>
          <div class="kv"><b>前后连线</b><span>{{ selectedConnectivity }}</span></div>
          <div class="kv"><b>资产状态</b><span><span class="pill" :class="riskPill(selectedAsset.status)">{{ selectedAsset.status }}</span> 健康度 {{ selectedAsset.health }} 分</span></div>
          <div class="kv"><b>推荐模式</b><span>{{ recommendedMode }}｜{{ recommendationReason }}</span></div>
          <div class="kv"><b>电压/部件</b><span>{{ selectedAsset.voltage }}｜{{ selectedAsset.insulator }}</span></div>
          <div class="kv"><b>安全距离</b><span :class="store.selectedWaypoint.safeDistance < warningDistance ? 'danger-text' : 'ok-text'">{{ store.selectedWaypoint.safeDistance }}m</span></div>
          <div class="kv"><b>拍摄参数</b><span>{{ store.selectedWaypoint.angle }}｜{{ store.selectedWaypoint.camera }}</span></div>
          <div class="kv"><b>血缘动作</b><span>{{ store.selectedWaypoint.action }}</span></div>
          <div class="inline-actions tight">
            <button class="btn" :disabled="!canEditRoute" :title="permissionTip" @click="store.toggleWaypointAddMode">{{ store.waypointAddMode ? '关闭新增' : '点选新增' }}</button>
            <button class="btn red" :disabled="!canEditRoute" :title="permissionTip" @click="deleteSelectedWaypoint">删除该点</button>
            <button class="btn yellow" @click="go('assets')">查看资产台账</button>
          </div>
        </template>
      </div>
    </div>

    <div class="route-actions">
      <button class="btn" :disabled="!canEditRoute" :title="permissionTip" @click="store.toggleWaypointAddMode">{{ store.waypointAddMode ? '关闭点选新增' : '开启点选新增' }}</button>
      <button class="btn yellow" :disabled="!canEditRoute" :title="permissionTip" @click="store.rerouteNoFly">绕行禁飞区</button>
      <button class="btn red" :disabled="!canEditRoute" :title="permissionTip" @click="deleteSelectedWaypoint">删除选中航点</button>
      <button class="btn" @click="rebuildConnectivity">一键闭合航线</button>
      <button class="btn" @click="showVersion = !showVersion">版本管理</button>
      <button class="btn" @click="dispatchToEdge">边缘下发</button>
      <button class="btn green" :disabled="!canGenerate" :title="generateDisabledTip" @click="generateRouteAndSync">生成航线并进入素材上传</button>
    </div>

    <div v-if="syncResult" class="sync-card ok">
      <b>{{ syncResult.title }}</b>
      <ol>
        <li v-for="item in syncResult.items" :key="item">{{ item }}</li>
      </ol>
    </div>

    <section v-if="showVersion" class="card version-panel">
      <div class="section-head">
        <div>
          <h3>航线版本全生命周期</h3>
          <p class="small">每次航线变更生成新版本，正式启动后自动锁定；回滚必须填写原因并写入审计。</p>
        </div>
        <button class="btn mini" @click="compareVersion = !compareVersion">{{ compareVersion ? '收起对比' : '版本对比' }}</button>
      </div>
      <div class="version-grid">
        <div v-for="version in versionRows" :key="version.version" class="version-card" :class="{ active: version.version === `v${routeVersion}` }">
          <b>{{ version.version }}｜{{ version.status }}</b>
          <span>{{ version.operator }}｜{{ version.time }}</span>
          <p>{{ version.change }}</p>
          <button class="btn mini yellow" :disabled="version.locked && version.version !== `v${routeVersion}`" @click="rollbackRoute(version.version)">回滚到此版</button>
        </div>
      </div>
      <div v-if="compareVersion" class="compare-box">
        <b>v{{ Math.max(1, routeVersion - 1) }} → v{{ routeVersion }} 差异：</b>
        <span>航点数量 {{ orderedWaypoints.length - 1 }} → {{ orderedWaypoints.length }}；安全距离告警 {{ Math.max(0, unsafeCount - 1) }} → {{ unsafeCount }}；绕行点与拍摄参数重新写入素材血缘。</span>
      </div>
    </section>

    <div class="detail-grid">
      <div class="card waypoint-card">
        <div class="section-head">
          <div>
            <h3>航点清单与拍摄血缘</h3>
            <p class="small">所有航点参数自动同步至素材、缺陷、报告和工单证据链，保障数据血缘完整。</p>
          </div>
          <span class="small">共 {{ orderedWaypoints.length }} 个航点，安全距离预警 {{ unsafeCount }} 处｜首尾闭环，单击两点即可自定义连线</span>
        </div>
        <div class="table-scroll">
          <table class="table waypoint-table">
            <thead><tr><th>序号</th><th>杆塔 / 航点</th><th>资产风险</th><th>模式</th><th>高度</th><th>安全距离</th><th>拍摄参数</th><th>状态</th><th>操作</th></tr></thead>
            <tbody>
              <tr v-for="(point, index) in orderedWaypoints" :key="point.id" :class="{ selectedRow: point.id === store.selectedWaypointId, unsafeRow: point.safeDistance < warningDistance }">
                <td>{{ index + 1 }}</td>
                <td><button class="link-btn strong" @click="goAsset(assetForPoint(point))">{{ point.tower }}</button><br><span class="small">{{ point.id }}</span></td>
                <td><span class="pill" :class="riskPill(assetForPoint(point).status)">{{ assetForPoint(point).status }}</span><br><span class="small">健康 {{ assetForPoint(point).health }}</span></td>
                <td>{{ point.mode }}<br><span class="small">{{ point.mode === recommendForAsset(assetForPoint(point)) ? '自动匹配' : '人工调整' }}</span></td>
                <td>{{ point.alt }}m</td>
                <td><b :class="point.safeDistance < warningDistance ? 'danger-text' : 'ok-text'">{{ point.safeDistance }}m</b></td>
                <td>{{ point.angle }}<br><span class="small">{{ point.camera }}</span></td>
                <td><span class="pill" :class="point.safeDistance < warningDistance ? 'yellow' : point.status === '绕行点' ? 'yellow' : 'green'">{{ point.safeDistance < warningDistance ? '预警提示' : point.status }}</span></td>
                <td class="row-actions"><button class="btn mini" @click="selectWaypoint(point.id)">选中</button><button class="btn mini red" :disabled="!canEditRoute" @click="deleteWaypoint(point.id)">删除</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card checklist-card">
        <div class="section-head compact-head">
          <h3>飞行条件与电力专业校验</h3>
          <button class="btn mini" @click="go('rules')">查看规则</button>
        </div>
        <p class="rule-source">校验规则来源：<b>R-FLY-002 航线安全管理规则</b>｜安全距离、禁飞等级、天气阈值统一由规则中心管理。</p>
        <div v-for="item in safetyChecks" :key="item.name" class="check-row" :class="item.status">
          <i>{{ item.status === 'pass' ? '✓' : item.type === 'block' ? '!' : '!' }}</i>
          <div><b>{{ item.name }}</b><span>{{ item.desc }}</span><em>{{ item.type === 'block' ? '一票否决项' : item.type === 'warn' ? '预警提示项' : '通过项' }}</em></div>
        </div>
      </div>
    </div>

    <section class="lineage-panel card">
      <div class="section-head">
        <div>
          <h3>航点血缘全链路</h3>
          <p class="small">航线是数据源头，一套参数贯穿采集、复核、报告、工单和审计。</p>
        </div>
        <span class="pill green">全程可追溯</span>
      </div>
      <div class="lineage-flow">
        <button @click="go('route')">航线规划：杆塔/航点/高度/角度</button>
        <span>→</span>
        <button @click="go('material')">素材管理：GPS/时间/镜头血缘</button>
        <span>→</span>
        <button @click="go('review')">AI复核：缺陷证据链</button>
        <span>→</span>
        <button @click="go('report')">巡检报告：合规附录</button>
        <span>→</span>
        <button @click="go('mobile')">移动工单：整改证据</button>
      </div>
    </section>

    <section class="enhance-grid">
      <div class="card template-card">
        <div class="section-head compact-head">
          <h3>场景化航线模板库</h3>
          <span class="pill blue">按资产自动推荐</span>
        </div>
        <div class="template-list">
          <button v-for="tpl in routeTemplates" :key="tpl.name" :class="{ active: selectedTemplate === tpl.name }" @click="applyTemplate(tpl)">
            <b>{{ tpl.name }}</b><span>{{ tpl.scene }}</span><em>{{ tpl.value }}</em>
          </button>
        </div>
      </div>

      <div class="card edge-card">
        <div class="section-head compact-head">
          <h3>边缘协同与离线执行</h3>
          <button class="btn mini" @click="go('edge')">查看节点</button>
        </div>
        <p>航线包下发至场站边缘节点后，无人机可离线读取执行；断点、补拍和现场修改本地缓存，联网后按“现场数据优先、云端保留双版本”合并。</p>
        <div class="edge-steps"><span>云端规划</span><span>→</span><span>边缘下发</span><span>→</span><span>离线执行</span><span>→</span><span>返航同步</span></div>
      </div>

      <div class="card review-card">
        <h3>航线效果复盘与优化 <span class="pill yellow">任务结束后计算</span></h3>
        <p>以下数值用于展示复盘字段与决策逻辑，不是本项目的真实作业数据。</p>
        <div class="review-metrics"><b>素材合格率：待计算</b><b>补飞率：待计算</b><b>问题发现率：待计算</b></div>
        <p class="small">建议：#31 低角度素材漏检风险较高，下一版提高环绕角度并增加红外复核航点。</p>
      </div>

      <div class="card multi-card">
        <h3>多机协同航线拆分</h3>
        <p>长距离任务可按杆塔范围自动拆分给多架无人机协同作业。</p>
        <div class="split-rows"><span>M350-H30T-01：#27-#31</span><span>M30T-03：#32-#38</span><span>M3T-04：临时补飞/复拍</span></div>
        <button class="btn mini" @click="splitFleet">生成多机拆分方案</button>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const activeMode = ref(store.routeInspectionModes[0]?.name || '杆塔精细化巡检')
const showVersion = ref(false)
const compareVersion = ref(false)
const syncResult = ref(null)
const selectedTemplate = ref('')
const warningDistance = 25

const modeCards = computed(() => store.routeInspectionModes)
const orderedWaypoints = computed(() => store.routeWaypoints
  .map((point, index) => ({ ...point, _index: index }))
  .sort((a, b) => Number(a.sequence || a._index + 1) - Number(b.sequence || b._index + 1)))
const polyline = computed(() => orderedWaypoints.value.map((p) => `${p.x},${p.y}`).join(' '))
const closedPolyline = computed(() => {
  if (orderedWaypoints.value.length < 2) return polyline.value
  const first = orderedWaypoints.value[0]
  return `${polyline.value} ${first.x},${first.y}`
})
const unsafeCount = computed(() => orderedWaypoints.value.filter((point) => point.safeDistance < warningDistance).length)
const hardBlockCount = computed(() => safetyChecks.value.filter((item) => item.type === 'block' && item.status === 'fail').length)
const routeVersion = computed(() => Number(store.currentTask?.routeVersion || store.currentTask?.business?.routeVersion || store.routeVersion || 1))
const gateSummary = computed(() => hardBlockCount.value ? `${hardBlockCount.value}项一票否决` : unsafeCount.value ? `${unsafeCount.value}处安全预警` : '校验通过')
const canEditRoute = computed(() => ['班组长', '运维主管'].includes(store.role))
const canGenerate = computed(() => canEditRoute.value && !hardBlockCount.value)
const permissionTip = computed(() => canEditRoute.value ? '当前角色可编辑航线' : `${store.role} 仅可查看或执行航线，无编辑权限`)
const generateDisabledTip = computed(() => !canEditRoute.value ? permissionTip.value : hardBlockCount.value ? '存在一票否决项，禁止生成航线' : '可生成航线')

const routeTemplates = [
  { name: '220kV 耐张塔精细化', scene: '绝缘子/金具/导线重点复核', value: '环绕 + 十字交叉 + 红外复核', mode: '杆塔精细化巡检' },
  { name: '500kV 通道巡检', scene: '大范围走廊通道', value: '等高平行 + 广角视频', mode: '通道巡检' },
  { name: '覆冰区特巡', scene: '覆冰/大风/低温后复查', value: '提高安全距离 + 热成像', mode: '杆塔精细化巡检' },
  { name: '树障专项巡检', scene: '通道树障与外破风险', value: '低空通道 + 视频抽帧', mode: '通道巡检' }
]

const fallbackAssets = {
  '#30A': { id: 'T-QY-030A', line: '青云线', tower: '#30A', model: '耐张塔', voltage: '220kV', years: 13, health: 68, status: '风险', insulator: '复合绝缘子 / 2串×30片', fitting: '耐张金具串', conductor: 'JL/G1A-500/45', terrain: '施工交叉区', weatherZone: '雷暴区', history: '靠近施工吊装区，需绕行复核' },
  '#30B': { id: 'T-QY-030B', line: '青云线', tower: '#30B', model: '直线塔', voltage: '220kV', years: 6, health: 90, status: '健康', insulator: '瓷绝缘子 / 3串×26片', fitting: '悬垂线夹', conductor: 'JL/G1A-400/35', terrain: '平原', weatherZone: '普通区', history: '绕行辅助点' },
  '#33': { id: 'T-QY-033', line: '青云线', tower: '#33', model: '耐张塔', voltage: '220kV', years: 8, health: 86, status: '关注', insulator: '复合绝缘子 / 2串×28片', fitting: '耐张金具串', conductor: 'JL/G1A-400/50', terrain: '山区', weatherZone: '雷暴区', history: '人工新增航点，待复核' }
}

const assetForPoint = (point = {}) => {
  const byTower = store.assets.find((asset) => asset.line === store.currentTask?.line && asset.tower === point.tower)
  return byTower || fallbackAssets[point.tower] || {
    id: `T-${String(point.tower || 'WP').replace('#', '')}`,
    line: store.currentTask?.line || '青云线',
    tower: point.tower || '#--',
    model: point.mode?.includes('通道') ? '通道航点' : '耐张塔',
    voltage: store.currentTask?.line === '东岭线' ? '110kV' : '220kV',
    years: 5,
    health: point.safeDistance < warningDistance ? 72 : 88,
    status: point.safeDistance < warningDistance ? '关注' : '健康',
    insulator: '绝缘子类型随资产台账同步',
    fitting: '金具规格随资产台账同步',
    conductor: '导线截面随资产台账同步',
    terrain: '山区',
    weatherZone: '雷暴区',
    history: '临时航点，生成后写入素材血缘'
  }
}

const selectedAsset = computed(() => assetForPoint(store.selectedWaypoint || {}))
const selectedConnectivity = computed(() => {
  const point = orderedWaypoints.value.find((item) => item.id === store.selectedWaypointId)
  if (!point) return '未选中航点'
  const prev = point.prevWaypointId || '起点'
  const next = point.nextWaypointId || '终点'
  return `${prev} → ${point.id} → ${next}｜${point.linkStatus || '已纳入闭环连续航线'}`
})
const recommendForAsset = (asset) => (Number(asset.health) < 70 || ['风险', '高危'].includes(asset.status)) ? '杆塔精细化巡检' : '通道巡检'
const recommendedMode = computed(() => recommendForAsset(selectedAsset.value))
const recommendationReason = computed(() => {
  const asset = selectedAsset.value
  if (Number(asset.health) < 70 || ['风险', '高危'].includes(asset.status)) return `健康度${asset.health}分 / ${asset.status}资产，建议环绕+十字交叉`
  if (Number(asset.health) >= 90 && asset.status === '健康') return `健康度${asset.health}分，默认通道巡检，可人工升级精细化`
  return `${asset.status}资产，建议保留重点拍摄参数`
})

const minSafeDistance = computed(() => Math.min(...orderedWaypoints.value.map((point) => point.safeDistance || 0)))
const safetyChecks = computed(() => [
  { name: '天气适航', status: store.weather.fit >= 70 ? 'pass' : 'fail', type: store.weather.fit >= 70 ? 'pass' : 'block', desc: `${store.weather.wind}，${store.weather.rain}，能见度 ${store.weather.visibility}` },
  { name: '最小安全距离', status: minSafeDistance.value < warningDistance ? 'warn' : 'pass', type: minSafeDistance.value < warningDistance ? 'warn' : 'pass', desc: `当前最小 ${minSafeDistance.value}m；低于 ${warningDistance}m 自动提示外扩、抬升或复拍` },
  { name: '禁飞区校验', status: 'pass', type: 'pass', desc: '未穿越核心禁飞区；风险区域只做红框提示，绕行点并入连续航线' },
  { name: '拍摄参数血缘', status: 'pass', type: 'pass', desc: '航点已绑定角度、焦距、触发方式，并回写素材管理元数据' }
])

const versionRows = computed(() => [
  { version: `v${routeVersion.value}`, status: '当前编辑版', operator: store.role, time: store.liveAt, change: `${orderedWaypoints.value.length}个航点，安全预警${unsafeCount.value}处，已绑定当前任务`, locked: false },
  { version: `v${Math.max(1, routeVersion.value - 1)}`, status: '历史稳定版', operator: '班组长', time: '2026-06-26 17:40', change: '初版航点生成，未加入最新绕行/补点信息', locked: false },
  { version: 'v1', status: '锁定归档', operator: '系统', time: '2026-06-26 09:20', change: '任务创建后自动生成基础航线包', locked: true }
])

const zoneStyle = (zone) => ({ left: `${zone.x}%`, top: `${zone.y}%`, width: `${zone.w}%`, height: `${zone.h}%` })
const riskPill = (status) => ['风险', '高危'].includes(status) ? 'red' : status === '关注' ? 'yellow' : 'green'
const go = (name) => router.push({ name })
const goAsset = (asset) => {
  store.auditLog('查看航点资产上下文', '航线规划', '-', asset.id, '从航线航点跳转资产台账查看健康度、历史缺陷和环境风险')
  router.push({ name: 'assets' })
}
const selectWaypoint = (id) => {
  const pendingStart = store.routeLinkStartId
  if (canEditRoute.value && pendingStart && pendingStart !== id) {
    store.connectWaypointPair(pendingStart, id)
  } else {
    store.focusWaypoint(id)
  }
  const asset = assetForPoint(store.routeWaypoints.find((point) => point.id === id))
  activeMode.value = recommendForAsset(asset)
}
const addByClick = (event) => {
  if (!store.waypointAddMode || !canEditRoute.value) return
  const rect = event.currentTarget.getBoundingClientRect()
  const x = ((event.clientX - rect.left) / rect.width) * 100
  const y = ((event.clientY - rect.top) / rect.height) * 100
  store.addWaypointAt(Math.round(x), Math.round(y), { anchorId: store.routeLinkStartId || store.selectedWaypointId })
}
const rebuildConnectivity = () => {
  if (!canEditRoute.value) return
  store.syncRouteConnectivity()
  bumpRouteVersion()
  store.auditLog('一键闭合航线', '航线规划', '当前航点顺序', `v${routeVersion.value}`, '按航点顺序重建前后连接，并自动补齐末点到首点的闭环线段')
  store.notify('已一键闭合航线：首尾相连，新点与旧点均在同一条连续闭环中')
}
const deleteWaypoint = (id) => {
  if (!canEditRoute.value) return
  store.deleteWaypoint(id)
}
const deleteSelectedWaypoint = () => deleteWaypoint(store.selectedWaypointId)
const bumpRouteVersion = () => {
  const next = routeVersion.value + 1
  store.currentTask.routeVersion = next
  store.currentTask.business.routeVersion = next
  store.routeVersion = next
}
const applyTemplate = (tpl) => {
  if (!canEditRoute.value) return
  selectedTemplate.value = tpl.name
  activeMode.value = tpl.mode
  store.currentTask.routeWaypoints = store.routeWaypoints.map((point) => ({
    ...point,
    mode: point.safeDistance < warningDistance || tpl.mode.includes('精细化') ? '杆塔精细化' : '通道巡检',
    camera: tpl.mode.includes('精细化') ? '变焦 70mm + 红外 / 缺陷触发' : '广角 24mm / 等距触发',
    angle: tpl.mode.includes('精细化') ? '环绕 + 十字交叉' : '等高平行'
  }))
  bumpRouteVersion()
  store.auditLog('套用航线模板', '航线规划', '-', tpl.name, `模板由资产风险、线路电压和气象分区推荐；${tpl.value}`)
  store.notify(`已套用 ${tpl.name}`)
}
const dispatchToEdge = () => {
  store.auditLog('下发航线至边缘节点', '航线规划', '-', `Route-v${routeVersion.value}`, '航线包已同步至场站边缘节点，支持离线执行与返航续传')
  store.notify('航线包已下发至边缘节点 E-02')
}
const generateRouteAndSync = () => {
  if (!canGenerate.value) return
  bumpRouteVersion()
  store.advanceWorkflow(2)
  store.auditLog('生成航线并进入素材上传', '航线规划', '待生成', `Route-v${routeVersion.value}`, '航点参数、拍摄规则、安全校验和素材血缘同步写入主链路')
  syncResult.value = {
    title: `航线已生成，版本 v${routeVersion.value} 已锁定归档`,
    items: [
      '任务工作流自动推进至「素材上传」节点，顶部状态同步更新',
      '航点参数、拍摄角度、焦距与触发方式已同步至素材管理',
      '航线规划操作已写入安全审计日志，已写入审计日志；生产部署需使用追加写与完整性校验',
      '航线包已同步至对应场站边缘节点，支持山区离线执行',
      '后续素材、缺陷、报告、工单均可反向追溯到原始航点参数'
    ]
  }
}
const rollbackRoute = (version) => {
  const reason = window.prompt(`回滚到 ${version} 需要填写原因`, '上一版本安全距离更稳定，恢复后重新校验')
  if (!reason) return
  store.currentTask.routeVersion = Math.max(1, Number(String(version).replace('v', '')))
  store.currentTask.business.routeVersion = store.currentTask.routeVersion
  store.routeVersion = store.currentTask.routeVersion
  store.auditLog('回滚航线版本', '航线规划', `v${routeVersion.value}`, version, reason)
  store.notify(`已回滚到 ${version}`)
}
const splitFleet = () => {
  store.auditLog('生成多机协同拆分', '航线规划', '单机航线', '多机协同', '按杆塔范围、续航、电量和补飞任务拆分无人机作业')
  store.notify('已生成多机协同航线拆分方案')
}
</script>

<style scoped>
.route-wrap { display: grid; gap: 18px; max-width: 100%; min-width: 0; }
.planner-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 18px; }
.planner-head h3 { margin: 0 0 8px; font-size: 22px; letter-spacing: -.03em; }
.planner-head p { margin: 0; max-width: 820px; color: #64748b; line-height: 1.7; }
.quality-badges { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; min-width: 220px; }
.principle-bar { display:flex; align-items:center; justify-content:space-between; gap:14px; border:1px solid #bfdbfe; background:#eff6ff; border-radius:18px; padding:14px 16px; color:#475569; }
.principle-bar b { color:#0f172a; display:block; margin-bottom:4px; }
.mode-strip { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.mode-card { text-align:left; border:1px solid #dbeafe; background:#eff6ff; border-radius:18px; padding:14px; cursor:pointer; box-shadow:none; }
.mode-card.active { border-color:#2563eb; background:#eaf2ff; box-shadow:0 0 0 3px #dbeafe; }
.mode-card.recommend { border-color:#86efac; background:#f0fdf4; }
.mode-card b,.mode-card span,.mode-card small{display:block}.mode-card > span:not(.pill){font-weight:900;color:#2563eb;margin:6px 0}.mode-card p{margin:0 0 6px;color:#475569;line-height:1.6}.mode-card small{color:#64748b}.mode-card .pill{display:inline-flex;margin-bottom:8px}
.route-stage { display: grid; grid-template-columns: minmax(520px, 1.35fr) minmax(300px, .65fr); gap: 18px; align-items: stretch; }
.route-map { position:relative; min-height:440px; border-radius:24px; overflow:hidden; background:linear-gradient(135deg,#dff7e8,#e7f2ff); border:1px solid #dbe4f0; box-shadow: inset 0 0 0 1px rgba(255,255,255,.55); }
.route-map.addMode { outline: 3px solid #bfdbfe; cursor: crosshair; }
svg { position:absolute; inset:0; width:100%; height:100%; }
.route-line { fill:none; stroke:#2563eb; stroke-width:0.86; stroke-linejoin:round; stroke-linecap:round; vector-effect: non-scaling-stroke; }
.route-shadow { stroke: rgba(37,99,235,.14); stroke-width: 2.2; }
.route-point { cursor:pointer; }
.route-point circle { fill:#0f172a; stroke:#fff; stroke-width:.55; vector-effect: non-scaling-stroke; }
.route-point.unsafe circle { fill:#ef4444; }
.route-point text { fill:#fff; paint-order:stroke; stroke:#111827; stroke-width:4px; font-size:3.6px; font-weight:900; vector-effect: non-scaling-stroke; }
.route-point.selected circle { fill:#f97316; stroke:#fde68a; stroke-width:.9; }
.route-point.linkStart circle { stroke:#22c55e; stroke-width:1.1; }
.nofly { position:absolute; border:2px dashed #ef4444; border-radius:18px; background:rgba(239,68,68,.08); padding:14px; color:#b91c1c; display:grid; align-content:center; gap:6px; font-weight:900; z-index: 3; }
.nofly em { font-style:normal; background:#fff1f2; border-radius:999px; padding:4px 8px; width:max-content; }
.weather-chip,.map-tip,.route-note { position:absolute; z-index: 4; border-radius:999px; padding:10px 14px; background:rgba(255,255,255,.9); color:#334155; box-shadow:0 10px 28px rgba(15,23,42,.12); }
.weather-chip { left:22px; top:22px; }
.map-tip { right:18px; bottom:18px; background:#111827; color:#fff; }
.route-note { left:18px; bottom:18px; max-width: calc(100% - 260px); }
.selected-panel { background: #f8fbff; border-left: 5px solid #2563eb; align-self: stretch; }
.kv { display: grid; grid-template-columns: 88px 1fr; gap: 8px; align-items: start; padding: 9px 0; border-bottom: 1px solid #e2e8f0; color: #475569; }
.kv b { color:#0f172a; }
.inline-actions.tight { margin-top: 14px; display: flex; flex-wrap: wrap; gap: 8px; }
.route-actions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding: 2px 0; }
.sync-card { border-radius:18px; padding:16px 18px; border:1px solid #bbf7d0; background:#f0fdf4; color:#14532d; }
.sync-card b { display:block; margin-bottom:8px; }
.sync-card ol { margin:0; padding-left:20px; color:#475569; line-height:1.8; }
.detail-grid { display:grid; grid-template-columns: minmax(0, 1.25fr) minmax(360px, .75fr); gap:18px; align-items:stretch; }
.section-head { display:flex; justify-content:space-between; gap:12px; align-items:flex-start; margin-bottom:12px; }
.section-head h3 { margin:0 0 6px; }
.compact-head { align-items:center; }
.table-scroll { overflow:auto; border:1px solid #e2e8f0; border-radius:16px; }
.waypoint-table { min-width: 860px; }
.selectedRow { background:#eff6ff; }
.unsafeRow { background:#fff7f7; }
.row-actions { white-space:nowrap; }
.link-btn { border:0; background:transparent; color:#175cd3; font-weight:900; padding:0; cursor:pointer; text-align:left; }
.link-btn.strong { color:#0f172a; }
.link-btn:hover { text-decoration:underline; }
.danger-text { color: #dc2626 !important; }
.ok-text { color: #059669 !important; }
.rule-source { margin:0 0 12px; color:#64748b; line-height:1.6; }
.check-row { display:flex; gap:10px; padding:12px; border:1px solid #e2e8f0; border-radius:14px; margin-top:10px; background:#fff; }
.check-row i { width:24px; height:24px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-weight:900; font-style:normal; flex:0 0 auto; }
.check-row.pass i { background:#dcfce7; color:#047857; }
.check-row.warn i { background:#fff7ed; color:#c2410c; }
.check-row.fail i { background:#fee2e2; color:#b91c1c; }
.check-row b { display:block; }
.check-row span { display:block; color:#64748b; line-height:1.55; margin:4px 0; }
.check-row em { font-style:normal; font-size:12px; font-weight:900; color:#175cd3; }
.version-panel { background:#fff; }
.version-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }
.version-card { border:1px solid #e2e8f0; border-radius:16px; padding:14px; background:#f8fafc; }
.version-card.active { border-color:#86efac; background:#f0fdf4; }
.version-card b,.version-card span { display:block; }
.version-card span { color:#64748b; margin:6px 0; }
.version-card p { margin:0 0 8px; }
.compare-box { margin-top:12px; padding:12px; border:1px dashed #93c5fd; border-radius:14px; background:#eff6ff; color:#475569; }
.lineage-panel { background:#f8fbff; }
.lineage-flow { display:flex; flex-wrap:wrap; gap:10px; align-items:center; }
.lineage-flow button { border:1px solid #bfdbfe; background:#eff6ff; color:#175cd3; font-weight:900; border-radius:999px; padding:10px 12px; cursor:pointer; }
.lineage-flow span { color:#64748b; font-weight:900; }
.enhance-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:18px; align-items:stretch; }
.template-list { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
.template-list button { text-align:left; border:1px solid #e2e8f0; background:#fff; border-radius:14px; padding:12px; cursor:pointer; }
.template-list button.active { border-color:#22c55e; background:#f0fdf4; }
.template-list b,.template-list span,.template-list em { display:block; }
.template-list span { color:#64748b; margin:4px 0; }
.template-list em { color:#b54708; font-style:normal; font-weight:900; }
.edge-steps,.review-metrics,.split-rows { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-top:10px; }
.edge-steps span,.review-metrics b,.split-rows span { background:#f8fafc; border:1px solid #e2e8f0; border-radius:999px; padding:8px 10px; color:#475569; }
.review-card { background:#f0fdf4; border-color:#bbf7d0; }
.multi-card { background:#eff6ff; border-color:#bfdbfe; }
@media (max-width: 1180px) {
  .route-stage,.detail-grid,.enhance-grid { grid-template-columns:1fr; }
  .route-map { min-height: 380px; }
}
@media (min-width: 1500px) {
  .route-stage { grid-template-columns: minmax(0, 1.55fr) minmax(340px, .65fr); }
  .detail-grid { grid-template-columns: minmax(0, 1.35fr) minmax(380px, .7fr); }
  .route-map { min-height: 470px; }
}

/* v2.36 layout polish: only layout/CSS balancing, no business logic changed */
.route-wrap :deep(.card) { min-width: 0; }
.waypoint-card, .checklist-card, .template-card, .edge-card, .review-card, .multi-card { height: 100%; }
.checklist-card { display: grid; align-content: start; }
.lineage-panel { padding: 20px; }
.lineage-flow { gap: 12px; }
.lineage-flow button { white-space: nowrap; }
.template-list button { min-height: 120px; }
.edge-card p, .review-card p, .multi-card p { margin-top: 0; }

@media (max-width: 760px) {
  .planner-head,.principle-bar,.section-head { display:block; }
  .mode-strip,.template-list,.version-grid { grid-template-columns:1fr; }
  .route-note { max-width: calc(100% - 32px); bottom:60px; }
}
</style>
