export const pageGroups = [
  {
    name: '巡检作业',
    items: [
      { id: 'overview', name: '运营总览', desc: '核心指标、风险态势与作业入口' },
      { id: 'tasks', name: '巡检任务', desc: '任务创建、队列处理与状态流转' },
      { id: 'route', name: '航线规划', desc: '航点编排、禁飞校验与补飞任务' },
      { id: 'material', name: '素材与数据资产', desc: '素材接入、质量检查与数据血缘' },
      { id: 'review', name: 'AI复核工作台', desc: '模型证据、人工复核与缺陷定级' },
      { id: 'report', name: '巡检报告', desc: '质量门禁、版本留痕与发布控制' },
      { id: 'mobile', name: '整改工单', desc: '派单、处理、复验与闭环归档' }
    ]
  },
  {
    name: 'AI运营',
    items: [
      { id: 'aicenter', name: '模型与数据验收', desc: '数据版本、实验评测、模型准入与回流' },
      { id: 'rules', name: '规则策略中心', desc: '阈值、SLA、门禁与人工兜底策略' },
      { id: 'governance', name: '模型治理', desc: '模型卡、版本管理、灰度与回滚' },
      { id: 'knowledge', name: '缺陷知识库', desc: '缺陷标准、处置方案与典型案例' }
    ]
  },
  {
    name: '运营治理',
    items: [
      { id: 'assets', name: '设备资产台账', desc: '线路、杆塔、健康度与历史缺陷' },
      { id: 'alerts', name: '统一告警中心', desc: '告警确认、分派、处置与关闭' },
      { id: 'audit', name: '权限与安全审计', desc: '角色权限、高危操作与审计留痕' },
      { id: 'cockpit', name: '运营驾驶舱', desc: '质量、效率、风险与资源指标' },
      { id: 'reports', name: '报表与导出', desc: '日报、周报、月报与数据导出' }
    ]
  },
  {
    name: '平台运行',
    items: [
      { id: 'console', name: '平台控制台', desc: '服务状态、能力接口与运行配置' },
      { id: 'edge', name: '边缘节点管理', desc: '端边云路由、离线补传与算力监控' },
      { id: 'fallback', name: '异常降级中心', desc: '故障隔离、业务降级与恢复预案' }
    ]
  }
]

export const corePageIds = ['overview', 'tasks', 'material', 'review', 'aicenter', 'report', 'mobile', 'audit']
export const pages = pageGroups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.name, scope: corePageIds.includes(item.id) ? '核心流程' : '运营支撑' })))

export const roles = [
  ['一线巡检员', '仅本人任务', '执行任务、上传素材、接收工单并回传整改证据', '不能确认严重缺陷，不能修改规则或模型'],
  ['班组长', '本班组任务', '复核模型结果、确认一般缺陷、派发常规工单', '严重及危急缺陷需主管审批'],
  ['运维主管', '区域任务', '审批高风险缺陷、紧急工单、规则启停与复验结果', '模型发布仅查看'],
  ['AI管理员', '全量AI资产', '管理数据版本、实验评测、模型准入、灰度与回滚', '不能替代业务人员完成缺陷定级'],
  ['安全审计员', '审计与权限全量视图', '查看日志、导出审计、追踪高危操作', '只读，不可修改业务数据']
]

export const workflowSeed = [
  { name: '任务创建', status: '完成', desc: '确定线路范围、资产对象、机型与执行班组', page: 'tasks' },
  { name: '航线规划', status: '完成', desc: '完成航点编排、禁飞校验与采集策略配置', page: 'route' },
  { name: '素材接入', status: '完成', desc: '绑定航点、时间、坐标和采集模态并完成质检', page: 'material' },
  { name: 'AI复核', status: '进行中', desc: '模型输出候选区域，人工补充问题说明并定级', page: 'review' },
  { name: '报告门禁', status: '待处理', desc: '证据、等级和处置建议完整后生成正式报告', page: 'report' },
  { name: '工单派发', status: '待处理', desc: '按缺陷等级和SLA分派责任班组', page: 'mobile' },
  { name: '现场整改', status: '待处理', desc: '提交到场记录、整改前后照片和处理说明', page: 'mobile' },
  { name: '复验归档', status: '待处理', desc: '完成复验、关闭工单并固化全链路证据', page: 'audit' }
]

export const modelVersions = [
  ['GridVision-Risk 1.0', '80.0%', '71.0%', '9', '74.6ms', '受控验证', '跨批次验证集', '图片级风险基线'],
  ['GridVision-Region 1.0', '待优化', '0.0%', '5', '798.8ms', '实验归档', '强框标注测试集', '区域检测基线未通过准入'],
  ['CV-Heuristic 1.0', '90.9%', '62.5%', '6', '90.5ms', '兼容回退', '固定回归集', '用于服务故障时的本地回退']
]

export const droneFleet = [
  { id: 'M350-H30T-01', model: 'DJI Matrice 350 RTK + Zenmuse H30T', endurance: 55, wind: 12, payload: 'H30T广角/变焦/热成像/测距', use: '主网长距离巡检 / 夜间热成像 / 复杂通道', status: '可用', battery: 92, cost: 420 },
  { id: 'M300-H20T-02', model: 'DJI Matrice 300 RTK + Zenmuse H20T', endurance: 55, wind: 12, payload: 'H20T多传感器吊舱', use: '存量主力机型 / 精细化杆塔巡检', status: '可用', battery: 88, cost: 390 },
  { id: 'M30T-03', model: 'DJI Matrice 30T', endurance: 41, wind: 12, payload: '广角/变焦/热成像/激光测距', use: '山区、城市走廊快速巡检', status: '可用', battery: 86, cost: 320 },
  { id: 'M3T-04', model: 'DJI Mavic 3 Thermal', endurance: 45, wind: 10, payload: '热成像 + 56×变焦', use: '轻量补飞 / 临时复核 / 单塔复拍', status: '可用', battery: 78, cost: 180 },
  { id: 'M4T-05', model: 'DJI Matrice 4T', endurance: 49, wind: 12, payload: '热成像/测距/智能识别', use: '精细点检 / 小范围复拍', status: '可用', battery: 84, cost: 240 }
]

export const routeWaypointsSeed = [
  { id: 'WP-27', tower: '#27', x: 12, y: 72, alt: 82, action: '起飞检查 / 建立航线', status: '已规划', mode: '通道巡检', camera: '广角 24mm / 定时触发', safeDistance: 34, angle: '顺线前视 15°' },
  { id: 'WP-28', tower: '#28', x: 28, y: 55, alt: 86, action: '导线通道拍摄', status: '已规划', mode: '通道巡检', camera: '变焦 70mm / 等距触发', safeDistance: 31, angle: '等高平行' },
  { id: 'WP-29', tower: '#29', x: 43, y: 45, alt: 88, action: '绝缘子近景', status: '已规划', mode: '杆塔精细化', camera: '变焦 112mm / 手动触发', safeDistance: 26, angle: '十字交叉 35°' },
  { id: 'WP-30A', tower: '#30A', x: 54, y: 35, alt: 95, action: '绕开施工禁飞区', status: '绕行点', mode: '安全绕行', camera: '广角 24mm / 自动触发', safeDistance: 42, angle: '外扩绕行' },
  { id: 'WP-31', tower: '#31', x: 65, y: 37, alt: 92, action: '缺陷点精细拍摄', status: '需确认', mode: '杆塔精细化', camera: '热成像 + 变焦 / 缺陷触发', safeDistance: 24, angle: '环绕 + 斜视复核' },
  { id: 'WP-32', tower: '#32', x: 82, y: 31, alt: 84, action: '返航前复核', status: '已规划', mode: '通道巡检', camera: '广角 24mm / 返航复核', safeDistance: 36, angle: '逆线复查 10°' }
]

export const noFlyZones = [
  { name: '临时施工吊装区', level: '禁止穿越', x: 51, y: 32, w: 19, h: 17, reason: '吊装作业，半径120m' },
  { name: '变电站保护边界', level: '限高绕行', x: 68, y: 45, w: 15, h: 13, reason: '限高80m，需外扩30m' }
]

export const weatherPreset = {
  wind: '5.6m/s 东北风',
  visibility: '7.8km',
  rain: '小雨概率18%',
  temperature: '28℃',
  warning: '14:30后阵风增强，建议先飞#27-#31段',
  fit: 82
}

export const materialSeed = [
  { name: 'IMG_4821.jpg', type: '可见光', waypoint: 'WP-31', size: '8.2MB', qc: '通过', action: '进入AI推理', locked: true },
  { name: 'IMG_4836.jpg', type: '可见光', waypoint: 'WP-31', size: '7.7MB', qc: '曝光不足', action: '移动端重拍', locked: false },
  { name: 'IR_1208.png', type: '红外', waypoint: 'WP-31', size: '5.1MB', qc: '待热斑校准', action: '人工确认', locked: false }
]

export const assetLedger = [
  { id: 'T-QY-027', line: '青云线', tower: '#27', model: '耐张塔', voltage: '220kV', years: 9, location: '北坡林道 118.32,30.18', defects: 1, health: 92, lastInspection: '2026-06-19', status: '健康', insulator: '复合绝缘子 / 2串×24片', fitting: 'NXJ耐张线夹 / 防振锤4组', conductor: 'JL/G1A-400/35', terrain: '山区', weatherZone: '雷暴区', history: '2025-08 轻微金具锈蚀，已观察' },
  { id: 'T-QY-028', line: '青云线', tower: '#28', model: '直线塔', voltage: '220kV', years: 12, location: '青云谷口 118.35,30.20', defects: 3, health: 78, lastInspection: '2026-06-21', status: '关注', insulator: '玻璃绝缘子 / 3串×28片', fitting: '悬垂线夹 / 间隔棒6组', conductor: 'JL/G1A-400/50', terrain: '山谷风口', weatherZone: '雷暴区', history: '暴雨后绝缘子破损案例，已纳入样本库' },
  { id: 'T-QY-031', line: '青云线', tower: '#31', model: '耐张塔', voltage: '220kV', years: 15, location: '施工便道西侧 118.41,30.23', defects: 6, health: 61, lastInspection: '2026-06-26', status: '风险', insulator: '复合绝缘子 / 2串×30片', fitting: '耐张金具串 / 均压环2组', conductor: 'JL/G1A-500/45', terrain: '施工交叉区', weatherZone: '雷暴区', history: '本次疑似绝缘子破损，需正式定级后派单' },
  { id: 'T-QY-032', line: '青云线', tower: '#32', model: '直线塔', voltage: '220kV', years: 7, location: '变电站外廊 118.44,30.25', defects: 0, health: 96, lastInspection: '2026-06-20', status: '健康', insulator: '瓷绝缘子 / 3串×26片', fitting: '悬垂线夹 / 均压环', conductor: 'JL/G1A-400/35', terrain: '城区边缘', weatherZone: '普通区', history: '无未闭环缺陷' },
  { id: 'T-DL-012', line: '东岭线', tower: '#12', model: '转角塔', voltage: '110kV', years: 14, location: '东岭风口 118.59,30.33', defects: 4, health: 70, lastInspection: '2026-06-24', status: '关注', insulator: '玻璃绝缘子 / 2串×18片', fitting: '转角金具 / 防振锤2组', conductor: 'JL/G1A-240/30', terrain: '山区风口', weatherZone: '覆冰区', history: '大风异物悬挂，整改后复核通过' }
]

export const scenarioApps = [
  { name: '输电线路无人机巡检', status: '运行中', reused: '任务、航线、素材、复核、报告与工单闭环', owner: '输电运检' }
]

export const openCapabilities = [
  { name: '巡检任务API', desc: '创建任务、查询状态、回退节点、归档链路', endpoint: '/api/tasks' },
  { name: 'AI复核SDK', desc: '上传框定区域、重跑识别、提交定级结果', endpoint: '/sdk/review' },
  { name: '低代码规则', desc: '配置阈值、SLA、门禁和高危确认策略', endpoint: '/rules/builder' },
  { name: '报表导出', desc: '按线路、班组、时间导出报告和工单数据', endpoint: '/api/export' }
]

export const reportRows = [
  { id: 'R-DAY-0626', type: '日报', range: '2026-06-26', line: '青云线', coverage: '96%', defectRate: '7.2%', closeRate: '82%', avgDuration: '6.4h' },
  { id: 'R-WEEK-26', type: '周报', range: '第26周', line: '全部线路', coverage: '91%', defectRate: '5.8%', closeRate: '88%', avgDuration: '18.5h' },
  { id: 'R-MON-06', type: '月报', range: '2026-06', line: '全部线路', coverage: '94%', defectRate: '6.3%', closeRate: '90%', avgDuration: '22.1h' }
]

export const defectLevelMatrix = [
  { voltage: '110kV', part: '绝缘子', normal: '表面轻微破损、无放电痕迹', serious: '破损扩大或局部闪络，需24小时闭环', critical: '断裂、脱落或存在立即停运风险，4小时内派单' },
  { voltage: '220kV', part: '绝缘子', normal: '表面轻微裂纹、缺口但未见放电痕迹', serious: '破损面积扩大、伞裙缺损或同部位重复缺陷，需24小时闭环', critical: '断裂、脱落、明显放电痕迹或存在立即停运风险，4小时内派单' },
  { voltage: '220kV', part: '导线/金具', normal: '轻微锈蚀或表面磨损', serious: '承力部位锈蚀、断股数量增加，需现场复核', critical: '耐张段断股、放电痕迹或机械强度明显下降' },
  { voltage: '500kV', part: '绝缘子/导线/通道', normal: '轻微污染或异物远离带电体', serious: '外力破坏接近保护区、通道风险上升', critical: '导线损伤、强热斑、异物接近带电体或跨越物风险' }
]

export const defectStandardBasis = [
  { name: 'DL/T 1482—2023 架空输电线路无人机巡检作业技术导则', desc: '仅用于巡检作业与航线流程设计，不作为缺陷严重等级的直接判定依据。' },
  { name: 'DL/T 2697—2023 架空输电线路无人机巡检数据自动采集及处理规范', desc: '用于素材采集、数据处理与质量控制口径，不直接给出本项目的缺陷SLA。' },
  { name: 'R-INS-GRADE-001 缺陷分级规则模板', desc: '用于承载企业缺陷分级口径；启用前由运检、质量与安全负责人完成审批。' }
]

export const aiThresholdPolicies = [
  { defect: '危急缺陷', model: '可见光 + 红外 + 视频', threshold: '0.60', logic: '宁可误检、不可漏检', cost: '漏检可能导致停电、设备损坏和抢修损失；误检通常增加数分钟人审成本', action: '低阈值召回 + 强制人工复核' },
  { defect: '严重缺陷', model: '可见光主模型', threshold: '0.75', logic: '兼顾召回和人审负荷', cost: '漏检会延误24小时闭环；误检会增加班组复核时间', action: '中阈值进入定级队列' },
  { defect: '一般/轻微缺陷', model: '可见光辅助识别', threshold: '0.92', logic: '优先控制人审成本', cost: '漏检可由周期巡检补偿；误检会显著增加工单噪声', action: '高阈值入报告草稿，低阈值仅抽检' }
]

export const responsibilityBoundaries = [
  { type: '系统定位', content: '输电巡检智能运营平台是辅助决策工具，负责证据组织、规则提醒、风险提示和流程留痕，不替代专业人员最终判断。' },
  { type: '责任主体', content: '缺陷正式定级、报告发布、工单验收、现场作业安全由具备权限的人工角色确认并承担相应责任。' },
  { type: '责任边界', content: '素材质量不合格、人工漏审、现场违规操作、未按作业票执行、设备台账信息录入错误等场景，系统仅保留风险提示和审计记录。' },
  { type: '审计留存', content: '按数据级别和处理活动分层配置：重要数据安全事件处置/溯源日志不少于1年；对外提供、委托或共同处理重要数据的相关日志不少于3年；其他业务记录按企业制度确定。' }
]

export const sampleGovernanceRules = [
  { name: '样本准入', content: '误检、漏检、人工补框、退回重拍后确认缺陷、跨模型冲突样本进入候选库。' },
  { name: '标注质检', content: '一线复核员初标，专家二审；字段包含缺陷部位、等级、电压等级、航点、模型来源。' },
  { name: '数据平衡', content: '控制正负样本比例，危急和罕见缺陷采用增强样本与相似案例补齐。' },
  { name: '迭代节奏', content: '按批次形成训练集，回归用例通过率达到门禁后才进入灰度。' },
  { name: '发布门禁', content: '新模型必须通过固定回归集和高危召回校验，失败则不允许灰度发布。' }
]

export const modelModalities = [
  { name: '可见光缺陷识别', input: '可见光图片', output: '绝缘子、导线、金具、杆塔外观缺陷', priority: 2 },
  { name: '红外热斑检测', input: '红外图片/温度矩阵', output: '异常发热、接头温升、绝缘异常', priority: 1 },
  { name: '视频外力破坏', input: '视频片段/关键帧', output: '施工机械、异物、树障、通道入侵', priority: 3 },
  { name: '铭牌 OCR', input: '铭牌与资产图片', output: '杆塔编号、设备型号、铭牌参数校验', priority: 4 }
]

export const fusionRules = [
  { rule: '同一航点多源合并', detail: '按航点、杆塔、采集时间和GPS对齐，可见光、红外、视频与OCR结果合并为同一证据链。' },
  { rule: '冲突优先级', detail: '红外异常优先于可见光外观判断；危急模型结论优先进入人工复核，不自动覆盖人工定级。' },
  { rule: '低质素材处理', detail: '任一模型标记素材质量不合格时，报告门禁要求补拍或人工说明。' }
]

export const routeInspectionModes = [
  { name: '杆塔精细化巡检', pattern: '环绕 / 十字交叉', use: '绝缘子串、金具、连接点和缺陷复拍', camera: '变焦/热成像组合，按角度触发拍摄' },
  { name: '通道巡检', pattern: '等高平行', use: '导线通道、树障、外力破坏和交叉跨越', camera: '广角/视频，按距离或时间间隔触发' }
]

export const dataSecurityRules = [
  { domain: '分类分级与等保', control: '先识别一般、重要、核心数据；存储处理能源行业重要数据的信息网络落实三级及以上网络安全等级保护要求。' },
  { domain: '传输与存储', control: '素材、报告、工单、审计日志全程加密传输与加密存储，导出文件带水印和权限记录。' },
  { domain: '敏感信息脱敏', control: '地理坐标、设备铭牌、人员账号、IP地址按角色展示精度，外发报表默认脱敏。' },
  { domain: '导出与删除审计', control: '数据导出、样本删除、素材删除和日志查询必须记录操作人、原因、时间与影响范围。' },
  { domain: '分层留存', control: '安全事件处置/溯源日志不少于1年；重要数据对外提供、委托或共同处理的相关日志不少于3年；核心数据安全事件相关日志不少于3年。' }
]

