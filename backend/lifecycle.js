const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

function createLifecycleRuntime({ dataDir, record, pythonCandidates }) {
  const projectRoot = path.resolve(dataDir, '..', '..');
  const stateFile = path.join(dataDir, 'lifecycle-state.json');
  const ephemeral = process.env.TRANSMISSION_PLATFORM_EPHEMERAL === '1';
  const now = () => new Date().toISOString();
  const readJson = (file, fallback = null) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } };
  const sha256 = (value) => crypto.createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
  const datasetRoot = path.join(projectRoot, 'data');
  const evidenceRoot = path.join(datasetRoot, 'power-inspection-evidence-v2');
  const strongRoot = path.join(datasetRoot, 'insulator-defect-detection-preview-v1');
  const evidenceStats = readJson(path.join(evidenceRoot, 'stats.json'), {});
  const evidenceManifest = readJson(path.join(evidenceRoot, 'manifest.json'), []);
  const evidenceSources = readJson(path.join(evidenceRoot, 'source_registry.json'), { sources: {} });
  const leakageReport = readJson(path.join(evidenceRoot, 'leakage_report.json'), {});
  const strongStats = readJson(path.join(strongRoot, 'stats.json'), {});
  const strongManifest = readJson(path.join(strongRoot, 'manifest.json'), []);
  const publicEvaluation = readJson(path.join(dataDir, 'public-preview-evaluation.json'), {});
  const riskBaseline = readJson(path.join(dataDir, 'risk-baseline-report.json'), { runs: [] });
  const regionReport = readJson(path.join(projectRoot, 'mlops', 'artifacts', 'region-detector', 'training_report.json'), {});
  const yoloReport = readJson(path.join(projectRoot, 'mlops', 'artifacts', 'yolo-detector', 'training_report.json'), {});
  const dataCatalog = readJson(path.join(datasetRoot, 'catalog.json'), { sources: [] });

  const pct = (n, d) => d ? Number((n / d * 100).toFixed(1)) : 0;
  const evidenceVersionHash = sha256(evidenceManifest.map((x) => x.sha256 || x.id)).slice(0, 16);
  const strongVersionHash = sha256(strongManifest.map((x) => x.sha256 || x.id)).slice(0, 16);

  const datasetSeed = [
    {
      id: 'DS-PI-EVIDENCE', name: '巡检视觉证据集', version: 'v2.0.0', status: 'FROZEN',
      images: Number(evidenceStats.totalBrowsableSamples || 0), annotated: Number(evidenceStats.boxLabeledImages || 0) + Number(evidenceStats.weakImageLabeled || 0),
      reviewed: Number(evidenceStats.boxLabeledImages || 0), classes: ['绝缘子本体', '污闪区域', '破损区域', '风险图像'],
      split: { train: 42, val: 16, test: 42 }, qualityScore: 72, sourceBatches: Number(evidenceStats.sourceCount || 0),
      annotationSpecVersion: 'AS-INS-1.0', preprocess: ['方向校正', '格式统一', 'SHA-256去重', '父子样本绑定'],
      augmentations: ['低照度', '模糊', '高亮反光'], versionHash: evidenceVersionHash, versionProvider: 'manifest+dvc',
      createdAt: '2026-07-14T08:00:00.000Z', dataTier: '验证资产', summary: `${evidenceStats.rawIndependentImages || 0}张独立图像，${evidenceStats.derivedScenarioImages || 0}张场景派生图，${evidenceStats.pendingReview || 0}张待复核。`
    },
    {
      id: 'DS-INS-STRONG', name: '绝缘子强标注检测集', version: 'v1.0.0', status: 'FROZEN',
      images: Number(strongStats.images || 17), annotated: Number(strongStats.annotatedImages || 17), reviewed: Number(strongStats.reviewedInPlatform || 17),
      classes: ['绝缘子', '污闪区域', '破损区域'], split: { train: 70.6, val: 17.6, test: 11.8 }, qualityScore: 78, sourceBatches: 1,
      annotationSpecVersion: 'AS-INS-BOX-1.0', preprocess: ['图像格式统一', '边界框转换', '切分隔离'], augmentations: [],
      versionHash: strongVersionHash, versionProvider: 'yolo+coco+manifest', createdAt: '2026-07-14T07:30:00.000Z', dataTier: '强标注资产',
      summary: `${strongStats.images || 17}张强标注图像，${strongStats.objects || 65}个目标对象。`
    }
  ];

  const riskExperiments = (riskBaseline.runs || []).map((run, index) => ({
    id: run.runId, name: index === 0 ? '图像风险分类基线' : '场景增强风险分类基线', provider: 'sklearn_local', status: 'FINISHED',
    task: 'image_classification', datasetVersion: 'v2.0.0', codeCommit: 'aios-4.2.2', modelHash: run.modelHash,
    params: { model: run.model, trainSamples: run.trainSamples, derivedSamples: run.trainDerived, threshold: 0.5 },
    metrics: { precision: run.crossSource?.precision || 0, recall: run.crossSource?.recall || 0, f1: run.crossSource?.f1 || 0, map50: null, p95LatencyMs: run.crossSource?.p95LatencyMs || 0 },
    scope: '跨来源弱标签风险分类', createdAt: riskBaseline.generatedAt || '2026-07-14'
  }));

  const experimentsSeed = [
    ...riskExperiments,
    {
      id: regionReport.runId || 'RUN-GRIDVISION-REGION-001', name: '区域候选检测基线', provider: 'sklearn_local', status: 'FINISHED', task: 'object_detection',
      datasetVersion: 'v1.0.0', codeCommit: 'aios-4.2.2', modelHash: regionReport.modelHash ? `sha256:${regionReport.modelHash}` : 'missing',
      params: { model: 'HOG/HSV Patch Classifier', trainImages: regionReport.training?.images || 12, scoreThreshold: regionReport.test?.scoreThreshold || 0.7 },
      metrics: { precision: regionReport.test?.precision || 0, recall: regionReport.test?.recall || 0, f1: regionReport.test?.f1 || 0, map50: null, p95LatencyMs: regionReport.test?.p95LatencyMs || 0 },
      scope: '强标注小样本区域检测', createdAt: '2026-07-14'
    },
    {
      id: yoloReport.runId || 'RUN-GRIDVISION-YOLO11N-002', name: 'YOLO11n目标检测基线', provider: 'ultralytics_local', status: 'FINISHED', task: 'object_detection',
      datasetVersion: yoloReport.datasetVersion || 'v1.0.0', codeCommit: 'aios-4.2.2', modelHash: yoloReport.modelHash ? `sha256:${yoloReport.modelHash}` : 'missing',
      params: yoloReport.training || { epochs: 2, imgsz: 320, batch: 4, pretrained: false },
      metrics: { precision: yoloReport.test?.precision || 0, recall: yoloReport.test?.recall || 0, f1: 0, map50: yoloReport.test?.map50 || 0, map5095: yoloReport.test?.map5095 || 0, p95LatencyMs: yoloReport.test?.inferenceMsPerImage || 0 },
      scope: '强标注目标检测', createdAt: '2026-07-14'
    },
    {
      id: publicEvaluation.runId || 'RUN-CV-HEURISTIC-001', name: '视觉启发式回归基线', provider: 'opencv_local', status: 'FINISHED', task: 'object_detection',
      datasetVersion: 'v1.0.0', codeCommit: 'aios-4.2.2', modelHash: 'sha256:cv-heuristic-fallback-1.0',
      params: { threshold: 0.45 }, metrics: { precision: publicEvaluation.metrics?.precision || 0, recall: publicEvaluation.metrics?.recall || 0, f1: publicEvaluation.metrics?.f1 || 0, map50: null, p95LatencyMs: publicEvaluation.metrics?.p95LatencyMs || 0 },
      scope: '规则回归与接口可用性检查', createdAt: publicEvaluation.generatedAt || '2026-07-14'
    }
  ];

  const crossRows = riskBaseline.runs?.[0]?.crossSource?.rows || [];
  const badCaseSeed = crossRows.filter((x) => ['FN', 'FP'].includes(x.outcome)).map((x, index) => ({
    id: `BC-CROSS-${String(index + 1).padStart(3, '0')}`, type: x.outcome, scenario: '跨来源验证', severity: x.outcome === 'FN' ? '严重候选' : '一般',
    className: x.outcome === 'FN' ? '风险图像漏检' : '正常图像误报', confidence: Number(x.score || 0), status: 'TO_REVIEW', source: '跨来源验证集',
    reason: x.outcome === 'FN' ? '模型未检出已标记风险图像，需要复核场景差异与标签质量。' : '模型将正常图像判为风险，需要补充困难负样本。',
    sampleKey: x.sampleId, modelVersion: 'GridVision Risk 1.0.0'
  }));

  const seed = {
    datasets: datasetSeed,
    annotationJobs: [{
      id: 'AJ-EVIDENCE-REVIEW-001', datasetId: 'DS-PI-EVIDENCE', datasetVersion: 'v2.0.0', name: '跨来源样本复核与问题归因', status: 'REVIEW',
      total: Number(evidenceStats.weakImageLabeled || 0) + Number(evidenceStats.pendingReview || 0), annotated: Number(evidenceStats.weakImageLabeled || 0), reviewed: Number(evidenceStats.boxLabeledImages || 0),
      assignee: '数据标注角色', reviewer: '运检复核角色', priority: 'HIGH', dueAt: null, source: '模型评测与数据质检', externalTaskId: null,
      provider: 'local_adapter', instructions: '核对资产类型、问题部位、风险原因和处置建议；不确定样本标记为待专家复核。'
    }],
    trainingJobs: [
      { id: 'TR-RISK-001', name: '图像风险分类基线', provider: 'sklearn_local', status: 'COMPLETED', datasetId: 'DS-PI-EVIDENCE', datasetVersion: 'v2.0.0', model: 'HOG+HSV+LogisticRegression', epochs: 1, currentEpoch: 1, params: { seed: 20260714 }, queue: 'local-cpu', createdAt: '2026-07-14T08:10:00.000Z', finishedAt: '2026-07-14T08:12:00.000Z', runId: riskExperiments[0]?.id || 'RUN-RISK-RAW-ONLY-001', metrics: riskExperiments[0]?.metrics || {} },
      { id: 'TR-REGION-001', name: '区域候选检测基线', provider: 'sklearn_local', status: 'COMPLETED', datasetId: 'DS-INS-STRONG', datasetVersion: 'v1.0.0', model: 'PatchClassifier', epochs: 1, currentEpoch: 1, params: { scoreThreshold: 0.7 }, queue: 'local-cpu', createdAt: '2026-07-14T09:00:00.000Z', finishedAt: '2026-07-14T09:05:00.000Z', runId: regionReport.runId || 'RUN-GRIDVISION-REGION-001', metrics: experimentsSeed.find((x) => x.id === (regionReport.runId || 'RUN-GRIDVISION-REGION-001'))?.metrics || {} },
      { id: 'TR-YOLO-001', name: 'YOLO11n目标检测基线', provider: 'ultralytics_local', status: 'COMPLETED', datasetId: 'DS-INS-STRONG', datasetVersion: 'v1.0.0', model: 'YOLO11n', epochs: yoloReport.training?.epochs || 2, currentEpoch: yoloReport.training?.epochs || 2, params: yoloReport.training || {}, queue: 'local-cpu', createdAt: '2026-07-14T10:00:00.000Z', finishedAt: '2026-07-14T10:08:00.000Z', runId: yoloReport.runId || 'RUN-GRIDVISION-YOLO11N-002', metrics: experimentsSeed.find((x) => x.id === (yoloReport.runId || 'RUN-GRIDVISION-YOLO11N-002'))?.metrics || {}, curves: (yoloReport.epochMetrics || []).map((row) => ({ epoch: Number(row.epoch || 0), precision: Number(row['metrics/precision(B)'] || 0), recall: Number(row['metrics/recall(B)'] || 0), map50: Number(row['metrics/mAP50(B)'] || 0), valLoss: Number(row['val/box_loss'] || 0) + Number(row['val/cls_loss'] || 0) + Number(row['val/dfl_loss'] || 0) })) }
    ],
    experiments: experimentsSeed,
    badCases: badCaseSeed,
    models: [
      {
        id: 'MODEL-GRIDVISION-RISK-1.0.0', name: 'GridVision Risk', version: '1.0.0', stage: 'DRAFT', task: 'image_classification', runId: riskExperiments[0]?.id || 'RUN-RISK-RAW-ONLY-001',
        datasetVersion: 'v2.0.0', modelHash: riskExperiments[0]?.modelHash || 'missing', format: 'scikit-learn/pickle', metrics: { precision: riskExperiments[0]?.metrics?.precision || 0, recall: riskExperiments[0]?.metrics?.recall || 0, criticalRecall: riskExperiments[0]?.metrics?.recall || 0, p95LatencyMs: riskExperiments[0]?.metrics?.p95LatencyMs || 0 },
        environment: { train: 'Python/scikit-learn', acceptance: 'Python/scikit-learn', deploy: '未部署', consistent: false }, acceptance: null, publicLicensedDataValidated: true, customerFieldDataValidated: false
      },
      {
        id: 'MODEL-GRIDVISION-REGION-1.0.0', name: 'GridVision Region Detector', version: '1.0.0', stage: 'DRAFT', task: 'object_detection', runId: regionReport.runId || 'RUN-GRIDVISION-REGION-001',
        datasetVersion: 'v1.0.0', modelHash: regionReport.modelHash ? `sha256:${regionReport.modelHash}` : 'missing', format: 'scikit-learn/pickle', metrics: { precision: regionReport.test?.precision || 0, recall: regionReport.test?.recall || 0, criticalRecall: regionReport.test?.recall || 0, p95LatencyMs: regionReport.test?.p95LatencyMs || 0 },
        environment: { train: 'Python/scikit-learn', acceptance: 'Python/scikit-learn', deploy: '本地推理服务', consistent: true }, acceptance: null, publicLicensedDataValidated: true, customerFieldDataValidated: false
      },
      {
        id: 'MODEL-GRIDVISION-YOLO-0.1.0', name: 'GridVision YOLO11n', version: '0.1.0', stage: 'ARCHIVED', task: 'object_detection', runId: yoloReport.runId || 'RUN-GRIDVISION-YOLO11N-002',
        datasetVersion: yoloReport.datasetVersion || 'v1.0.0', modelHash: yoloReport.modelHash ? `sha256:${yoloReport.modelHash}` : 'missing', format: 'PyTorch/Ultralytics', metrics: { precision: yoloReport.test?.precision || 0, recall: yoloReport.test?.recall || 0, criticalRecall: yoloReport.test?.recall || 0, p95LatencyMs: yoloReport.test?.inferenceMsPerImage || 0 },
        environment: { train: 'PyTorch CPU', acceptance: 'PyTorch CPU', deploy: '未部署', consistent: true }, acceptance: null, publicLicensedDataValidated: true, customerFieldDataValidated: false
      },
      {
        id: 'MODEL-CV-HEURISTIC-1.0.0', name: 'CV Heuristic Fallback', version: '1.0.0', stage: 'DEVELOPMENT', task: 'object_detection', runId: publicEvaluation.runId || 'RUN-CV-HEURISTIC-001',
        datasetVersion: 'v1.0.0', modelHash: 'sha256:cv-heuristic-fallback-1.0', format: 'Python/OpenCV', metrics: { precision: publicEvaluation.metrics?.precision || 0, recall: publicEvaluation.metrics?.recall || 0, criticalRecall: publicEvaluation.metrics?.recall || 0, p95LatencyMs: publicEvaluation.metrics?.p95LatencyMs || 0 },
        environment: { train: '无训练', acceptance: 'Python/OpenCV', deploy: '本地回退', consistent: true }, acceptance: null, publicLicensedDataValidated: true, customerFieldDataValidated: false
      }
    ],
    deployments: [
      { id: 'DEP-LOCAL-001', environment: '本地验收环境', runtime: 'Node 22+ / Python 3.10+', device: 'local', modelId: 'MODEL-GRIDVISION-REGION-1.0.0', modelHash: regionReport.modelHash ? `sha256:${regionReport.modelHash}` : 'missing', status: 'READY', lastCheck: '启动时健康检查', consistent: true },
      { id: 'DEP-EDGE-001', environment: '边缘推理环境', runtime: 'ONNX Runtime', device: '待配置', modelId: null, modelHash: null, status: 'PLANNED', lastCheck: '未执行', consistent: false }
    ]
  };

  let state = ephemeral ? structuredClone(seed) : readJson(stateFile, structuredClone(seed));
  const requiredKeys = ['datasets', 'annotationJobs', 'trainingJobs', 'experiments', 'badCases', 'models', 'deployments'];
  if (!requiredKeys.every((key) => Array.isArray(state?.[key]))) state = structuredClone(seed);
  const save = () => { if (!ephemeral) fs.writeFileSync(stateFile, JSON.stringify(state, null, 2)); };

  function summarize() {
    return {
      datasets: state.datasets.filter((x) => x.status === 'FROZEN').length,
      frozenDataset: state.datasets.find((x) => x.status === 'FROZEN') || state.datasets[0],
      activeAnnotations: state.annotationJobs.filter((x) => x.status !== 'COMPLETED').length,
      runningTraining: state.trainingJobs.filter((x) => x.status === 'RUNNING').length,
      experimentRuns: state.experiments.length,
      registeredModels: state.models.length,
      pendingBadCases: state.badCases.filter((x) => !['CLOSED', 'REFLOWED'].includes(x.status)).length,
      embeddedRealSamples: Number(evidenceStats.totalBrowsableSamples || 0),
      lifecycle: ['数据版本', '标注与审核', '训练与实验', '模型注册', '验收门禁', '部署一致性', 'Bad Case回流']
    };
  }

  function acceptanceFor(model) {
    const requiredSlices = ['低照度', '遮挡', '反光', '小目标'];
    const checks = [
      { key: 'task', name: '任务类型匹配', pass: model.task === 'object_detection', actual: model.task, threshold: 'object_detection' },
      { key: 'criticalRecall', name: '关键问题Recall', pass: Number(model.metrics?.criticalRecall || 0) >= 0.95, actual: Number(model.metrics?.criticalRecall || 0), threshold: '≥0.95' },
      { key: 'generalRecall', name: '整体Recall', pass: Number(model.metrics?.recall || 0) >= 0.90, actual: Number(model.metrics?.recall || 0), threshold: '≥0.90' },
      { key: 'precision', name: '整体Precision', pass: Number(model.metrics?.precision || 0) >= 0.85, actual: Number(model.metrics?.precision || 0), threshold: '≥0.85' },
      { key: 'latency', name: 'P95推理时延', pass: Number(model.metrics?.p95LatencyMs || 9999) <= 300, actual: `${model.metrics?.p95LatencyMs || '-'}ms`, threshold: '≤300ms' },
      { key: 'slices', name: '场景切片覆盖', pass: false, actual: `0/${requiredSlices.length}已完成独立强标注验收`, threshold: requiredSlices.join('、') },
      { key: 'lineage', name: '数据/代码/模型血缘', pass: Boolean(model.datasetVersion && model.runId && model.modelHash), actual: model.datasetVersion || '缺失', threshold: '三者齐全' },
      { key: 'environment', name: '验收与部署环境一致性', pass: Boolean(model.environment?.consistent), actual: model.environment?.consistent ? '一致' : '未验证', threshold: '必须一致' },
      { key: 'humanFallback', name: '人工复核与回退', pass: true, actual: '已配置', threshold: '必须配置' },
      { key: 'fieldData', name: '现场数据独立验收', pass: Boolean(model.customerFieldDataValidated), actual: model.customerFieldDataValidated ? '已完成' : '未完成', threshold: '发布前完成' }
    ];
    const pass = checks.every((x) => x.pass);
    return { modelId: model.id, generatedAt: now(), pass, checks, decision: pass ? 'ACCEPTED' : 'BLOCKED', summary: pass ? '满足模型准入要求，可进入受控部署审批。' : '模型能力、场景覆盖或现场验收未达到准入要求，保持阻断状态。' };
  }

  function commandCheck(command, args = ['--version']) {
    return new Promise((resolve) => execFile(command, args, { timeout: 5000 }, (error, stdout, stderr) => resolve({ ok: !error, detail: String(stdout || stderr || error?.message || '').trim().split('\n')[0] })));
  }
  async function pythonImport(packageName) {
    for (const bin of pythonCandidates()) {
      const result = await commandCheck(bin, ['-c', `import ${packageName}; print(getattr(${packageName}, '__version__', 'installed'))`]);
      if (result.ok) return result;
    }
    return { ok: false, detail: `${packageName} 未安装` };
  }
  function connectors() {
    return [
      { id: 'cvat', name: '标注工作区', role: '在线标注与审核', mode: process.env.CVAT_BASE_URL ? 'configured' : 'adapter_ready', status: process.env.CVAT_BASE_URL ? '待连通测试' : '适配器已就绪', config: '标注服务地址 / 访问凭据', capabilities: ['任务创建', '进度同步', '审核回传', 'YOLO/COCO交换'] },
      { id: 'ultralytics', name: '目标检测执行器', role: '目标检测训练、验证与导出', mode: 'local_optional', status: '可检测本机环境', config: '目标检测运行环境 / 计算资源', capabilities: ['train', 'val', 'predict', 'export'] },
      { id: 'mlflow', name: '实验与模型注册中心', role: '实验追踪与模型注册', mode: process.env.MLFLOW_TRACKING_URI ? 'configured' : 'adapter_ready', status: process.env.MLFLOW_TRACKING_URI ? '待连通测试' : '适配器已就绪', config: '实验追踪服务地址 / 制品存储', capabilities: ['Run指标', '制品血缘', '模型版本', 'Alias/Tag'] },
      { id: 'fiftyone', name: '困难样本分析器', role: '评测分析与困难样本筛选', mode: 'local_optional', status: '可检测本机环境', config: '评测分析运行环境 / 样本索引', capabilities: ['真值/预测同屏', 'FP/FN过滤', '场景切片', '数据策展'] },
      { id: 'dvc', name: '版本管线', role: '数据与模型版本', mode: 'local_optional', status: '可检测本机环境', config: '版本存储 / 远端数据仓库', capabilities: ['数据Hash', '远端存储', '可复现Pipeline', 'Git协同'] }
    ];
  }
  async function testConnector(id) {
    if (id === 'dvc') return { id, ...(await commandCheck('dvc')) };
    if (id === 'ultralytics') return { id, ...(await pythonImport('ultralytics')) };
    if (id === 'fiftyone') return { id, ...(await pythonImport('fiftyone')) };
    if (id === 'cvat' || id === 'mlflow') {
      const base = String(id === 'cvat' ? process.env.CVAT_BASE_URL || '' : process.env.MLFLOW_TRACKING_URI || '').replace(/\/$/, '');
      if (!base) return { id, ok: false, detail: '未配置服务地址' };
      try {
        const target = id === 'cvat' ? `${base}/api/server/about` : `${base}/health`;
        const headers = id === 'cvat' && process.env.CVAT_TOKEN ? { Authorization: `Token ${process.env.CVAT_TOKEN}` } : {};
        const response = await fetch(target, { headers, signal: AbortSignal.timeout(5000) });
        return { id, ok: response.ok, detail: `HTTP ${response.status}` };
      } catch (error) { return { id, ok: false, detail: error.message }; }
    }
    return { id, ok: false, detail: '未知连接器' };
  }

  async function handle(req, res, pathname, helpers) {
    const { readBody, sendJson, notFound, actor = { id:'SYSTEM', displayName:'SYSTEM', roleKey:'system', role:'系统' }, request = req } = helpers;
    const audit = (action, module, before, after, reason) => record(action, module, before, after, reason, actor, request);
    if (!pathname.startsWith('/api/lifecycle')) return false;
    if (req.method === 'GET' && pathname === '/api/lifecycle/overview') return sendJson(res, 200, { ok: true, summary: summarize() });
    if (req.method === 'GET' && pathname === '/api/lifecycle/data-catalog') return sendJson(res, 200, { ok: true, catalog: dataCatalog, stats: strongStats, evaluation: publicEvaluation });
    if (req.method === 'GET' && pathname === '/api/lifecycle/dataset-samples') return sendJson(res, 200, { ok: true, samples: strongManifest });
    if (req.method === 'GET' && pathname === '/api/lifecycle/public-evaluation') return sendJson(res, 200, { ok: true, evaluation: publicEvaluation });
    if (req.method === 'GET' && pathname === '/api/lifecycle/evidence') return sendJson(res, 200, { ok: true, stats: evidenceStats, samples: evidenceManifest, sources: evidenceSources, leakage: leakageReport, baseline: riskBaseline, regionDetector: regionReport, yoloDetector: yoloReport });
    if (req.method === 'GET' && pathname === '/api/lifecycle/datasets') return sendJson(res, 200, { ok: true, datasets: state.datasets });
    if (req.method === 'POST' && pathname === '/api/lifecycle/datasets') {
      const body = await readBody(req);
      if (!body.version || !body.reason) return sendJson(res, 400, { ok: false, message: '版本号和冻结原因不能为空' });
      const dataset = { id: body.id || `DS-${Date.now()}`, name: body.name || '巡检视觉数据集', version: body.version, status: 'FROZEN', images: Number(body.images || 0), annotated: Number(body.annotated || 0), reviewed: Number(body.reviewed || 0), classes: body.classes || [], split: body.split || { train: 70, val: 15, test: 15 }, qualityScore: Number(body.qualityScore || 0), sourceBatches: Number(body.sourceBatches || 1), annotationSpecVersion: body.annotationSpecVersion || 'AS-INS-1.0', preprocess: body.preprocess || [], augmentations: body.augmentations || [], versionHash: sha256(body).slice(0, 16), versionProvider: body.versionProvider || 'manifest', createdAt: now(), dataTier: '受控版本', summary: body.reason };
      state.datasets.unshift(dataset); save();
      return sendJson(res, 200, { ok: true, dataset, audit: audit('冻结数据版本', 'AI工程中心', '-', dataset.version, body.reason) });
    }
    if (req.method === 'GET' && pathname === '/api/lifecycle/annotations') return sendJson(res, 200, { ok: true, jobs: state.annotationJobs });
    if (req.method === 'POST' && pathname === '/api/lifecycle/annotations') {
      const body = await readBody(req);
      if (!body.reason) return sendJson(res, 400, { ok: false, message: '创建标注任务必须填写来源与目的' });
      const job = { id: `AJ-${Date.now()}`, datasetId: body.datasetId || state.datasets[0].id, datasetVersion: body.datasetVersion || state.datasets[0].version, name: body.name || '新建标注任务', status: 'ANNOTATING', total: Number(body.total || 1), annotated: 0, reviewed: 0, assignee: body.assignee || '待分配', reviewer: body.reviewer || '待分配', priority: body.priority || 'MEDIUM', dueAt: body.dueAt || null, source: body.source || '人工创建', externalTaskId: null, provider: body.provider || 'local_adapter', instructions: body.instructions || '遵循当前标注规范。' };
      state.annotationJobs.unshift(job); save();
      return sendJson(res, 200, { ok: true, job, audit: audit('创建标注任务', 'AI工程中心', '-', job.id, body.reason) });
    }
    const annotationMatch = pathname.match(/^\/api\/lifecycle\/annotations\/([^/]+)\/advance$/);
    if (req.method === 'POST' && annotationMatch) {
      const body = await readBody(req); const job = state.annotationJobs.find((x) => x.id === annotationMatch[1]); if (!job) return notFound(res);
      const before = job.status; const next = { ANNOTATING: 'REVIEW', REVIEW: 'COMPLETED', QUEUED: 'ANNOTATING' }[job.status] || job.status;
      if (next === 'REVIEW') job.annotated = job.total; if (next === 'COMPLETED') { job.annotated = job.total; job.reviewed = job.total; } job.status = next; save();
      return sendJson(res, 200, { ok: true, job, audit: audit('推进标注任务', 'AI工程中心', before, next, body.reason || '任务状态推进') });
    }
    if (req.method === 'GET' && pathname === '/api/lifecycle/training') return sendJson(res, 200, { ok: true, jobs: state.trainingJobs });
    if (req.method === 'POST' && pathname === '/api/lifecycle/training') return sendJson(res, 409, { ok: false, message: '训练任务由受控脚本或外部训练平台执行；请在工程配置中选择已注册Pipeline。' });
    const trainingAction = pathname.match(/^\/api\/lifecycle\/training\/([^/]+)\/action$/);
    if (req.method === 'POST' && trainingAction) return sendJson(res, 409, { ok: false, message: '已完成的训练记录不可修改；新实验需创建新的Run。' });
    if (req.method === 'GET' && pathname === '/api/lifecycle/experiments') return sendJson(res, 200, { ok: true, experiments: state.experiments });
    if (req.method === 'GET' && pathname === '/api/lifecycle/bad-cases') return sendJson(res, 200, { ok: true, badCases: state.badCases });
    const reflowMatch = pathname.match(/^\/api\/lifecycle\/bad-cases\/([^/]+)\/reflow$/);
    if (req.method === 'POST' && reflowMatch) {
      const body = await readBody(req); const item = state.badCases.find((x) => x.id === reflowMatch[1]); if (!item) return notFound(res);
      const job = { id: `AJ-${Date.now()}`, datasetId: 'DS-PI-EVIDENCE', datasetVersion: 'v2.0.0', name: `困难样本复核-${item.id}`, status: 'ANNOTATING', total: 1, annotated: 0, reviewed: 0, assignee: body.assignee || '数据标注角色', reviewer: body.reviewer || '运检复核角色', priority: item.severity.includes('严重') ? 'HIGH' : 'MEDIUM', dueAt: null, source: item.id, externalTaskId: null, provider: 'local_adapter', instructions: `核对${item.type}：${item.reason}` };
      item.status = 'REFLOWED'; item.annotationJobId = job.id; state.annotationJobs.unshift(job); save();
      return sendJson(res, 200, { ok: true, badCase: item, job, audit: audit('困难样本回流', 'AI工程中心', item.id, job.id, body.reason || item.reason) });
    }
    if (req.method === 'GET' && pathname === '/api/lifecycle/models') return sendJson(res, 200, { ok: true, models: state.models, deployments: state.deployments });
    const acceptMatch = pathname.match(/^\/api\/lifecycle\/models\/([^/]+)\/acceptance$/);
    if ((req.method === 'POST' || req.method === 'GET') && acceptMatch) {
      const model = state.models.find((x) => x.id === acceptMatch[1]); if (!model) return notFound(res);
      const acceptance = acceptanceFor(model); model.acceptance = acceptance; save();
      if (req.method === 'POST') audit('执行模型验收门禁', 'AI工程中心', model.stage, acceptance.decision, acceptance.summary);
      return sendJson(res, acceptance.pass ? 200 : 409, { ok: acceptance.pass, acceptance, model });
    }
    const promoteMatch = pathname.match(/^\/api\/lifecycle\/models\/([^/]+)\/promote$/);
    if (req.method === 'POST' && promoteMatch) {
      const body = await readBody(req); const model = state.models.find((x) => x.id === promoteMatch[1]); if (!model) return notFound(res);
      const target = body.target || 'CANDIDATE'; const before = model.stage;
      if (['CANDIDATE', 'ACCEPTED', 'DEPLOYED'].includes(target)) { const acceptance = acceptanceFor(model); model.acceptance = acceptance; if (!acceptance.pass) { save(); return sendJson(res, 409, { ok: false, message: '验收门禁未通过，禁止晋级。', acceptance }); } }
      model.stage = target; save();
      return sendJson(res, 200, { ok: true, model, audit: audit('模型生命周期晋级', 'AI工程中心', before, target, body.reason || '生命周期操作') });
    }
    if (req.method === 'GET' && pathname === '/api/lifecycle/integrations') return sendJson(res, 200, { ok: true, connectors: connectors() });
    const testMatch = pathname.match(/^\/api\/lifecycle\/integrations\/([^/]+)\/test$/);
    if (req.method === 'POST' && testMatch) { const result = await testConnector(testMatch[1]); audit('连接器连通性检测', 'AI工程中心', testMatch[1], result.ok ? 'PASS' : 'FAIL', result.detail); return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, result }); }
    if (req.method === 'GET' && pathname === '/api/lifecycle/export/fiftyone') return sendJson(res, 200, { ok: true, manifest: { name: 'power-inspection-bad-cases', generatedAt: now(), fields: ['filepath', 'predictions', 'scenario', 'severity', 'review_status'], samples: state.badCases.map((x) => ({ filepath: x.imageUrl || x.sampleKey, scenario: x.scenario, severity: x.severity, review_status: x.status, predictions: [{ label: x.className, confidence: x.confidence, type: x.type }] })) } });
    if (req.method === 'GET' && pathname === '/api/lifecycle/export/dvc') {
      const dataset = state.datasets[0];
      const dvcYaml = `stages:\n  train:\n    cmd: python inference_service/train_yolo.py --data data/insulator-defect-detection-preview-v1/dataset.yaml --epochs 50\n    deps:\n      - inference_service/train_yolo.py\n      - data/insulator-defect-detection-preview-v1\n    outs:\n      - mlops/artifacts/model\n  evaluate:\n    cmd: python inference_service/evaluate_yolo.py\n    deps:\n      - mlops/artifacts/model\n    metrics:\n      - mlops/artifacts/metrics.json\n`;
      const paramsYaml = `data:\n  version: ${dataset.version}\n  version_hash: ${dataset.versionHash}\ntrain:\n  model: yolo11n.pt\n  epochs: 50\n  imgsz: 640\nacceptance:\n  critical_recall: 0.95\n  p95_latency_ms: 300\n`;
      return sendJson(res, 200, { ok: true, dvcYaml, paramsYaml, dataset });
    }
    return notFound(res);
  }
  return { handle, summarize, state };
}

module.exports = { createLifecycleRuntime };
