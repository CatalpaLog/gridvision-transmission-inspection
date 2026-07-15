<template>
  <PageHeader title="AI工程与模型验收中心" desc="统一管理数据版本、标注审核、训练实验、模型准入、部署一致性与困难样本回流。">
    <div class="header-actions">
      <span class="pill blue">受控运行环境 · v4.2.2</span>
      <button class="btn" :disabled="loading" @click="loadAll">{{ loading ? '同步中…' : '刷新全链路' }}</button>
    </div>
  </PageHeader>

  <section class="card truth-banner">
    <b>数据与模型资产状态</b>
    <span>当前受控数据版本包含97张独立原始图像、36张派生场景图像、17张强框标注图像、47张弱标签图像和33张待复核图像；训练Run、模型制品、评测结果和准入结论均保留统一血缘。</span>
  </section>

  <section class="lifecycle-strip section-gap">
    <button v-for="(step, index) in lifecycle" :key="step.id" type="button" :class="['life-step', { active: activeTab === step.id }]" @click="activeTab = step.id">
      <span>{{ index + 1 }}</span><b>{{ step.name }}</b><small>{{ step.desc }}</small>
    </button>
  </section>

  <section class="grid g4 section-gap">
    <KpiCard title="冻结数据版本" :value="summary.datasets || 0" note="数据、标注规范、切分与Hash同源" progress="82" color="blue" />
    <KpiCard title="进行中标注任务" :value="summary.activeAnnotations || 0" note="标注与审核状态分离" progress="68" color="yellow" />
    <KpiCard title="实验记录" :value="summary.experimentRuns || 0" note="参数、指标、代码与模型血缘" progress="76" color="green" />
    <KpiCard title="待回流Bad Case" :value="summary.pendingBadCases || 0" note="误检、漏检与标签冲突" progress="64" color="red" />
  </section>

  <section v-if="activeTab === 'data'" class="section-gap panel-stack">
    <div class="card">
      <div class="toolbar">
        <div><h3>数据集版本与质量</h3><p class="small">数据版本按不可变快照管理：冻结后不直接修改，任何变更必须生成新版本并保留完整血缘。</p></div>
        <button class="btn dark" @click="showDatasetForm = !showDatasetForm">生成新版本</button>
      </div>
      <div v-if="showDatasetForm" class="form-panel">
        <label>版本号<input v-model="datasetForm.version" placeholder="例如 v0.4.0" /></label>
        <label>图片数<input v-model.number="datasetForm.images" type="number" min="1" /></label>
        <label>标注规范版本<input v-model="datasetForm.annotationSpecVersion" /></label>
        <label>冻结原因<input v-model="datasetForm.reason" placeholder="例如：纳入低光难例并重新切分" /></label>
        <label class="wide">预处理<textarea v-model="datasetForm.preprocessText" rows="2" /></label>
        <label class="wide">增强策略<textarea v-model="datasetForm.augmentationsText" rows="2" /></label>
        <div class="wide inline-actions"><button class="btn" @click="showDatasetForm=false">取消</button><button class="btn dark" @click="submitDatasetVersion">冻结版本</button></div>
      </div>
      <div class="dataset-grid">
        <article v-for="dataset in datasets" :key="dataset.version" class="dataset-card" :class="dataset.status.toLowerCase()">
          <div class="card-head"><div><span class="pill" :class="dataset.status === 'FROZEN' ? 'green' : 'blue'">{{ dataset.status }}</span><h4>{{ dataset.name }} {{ dataset.version }}</h4></div><b>{{ dataset.qualityScore }}</b></div>
          <div class="dataset-progress"><i :style="{ width: annotationPct(dataset) + '%' }"></i></div>
          <div class="stat-row"><span>图片 <b>{{ dataset.images }}</b></span><span>已标注 <b>{{ dataset.annotated }}</b></span><span>已审核 <b>{{ dataset.reviewed }}</b></span></div>
          <div class="chip-row"><span v-for="name in dataset.classes" :key="name">{{ name }}</span></div>
          <dl><div><dt>切分</dt><dd>{{ dataset.split.train }}/{{ dataset.split.val }}/{{ dataset.split.test }}</dd></div><div><dt>标注规范</dt><dd>{{ dataset.annotationSpecVersion }}</dd></div><div><dt>版本Hash</dt><dd>{{ dataset.versionHash }}</dd></div><div><dt>版本方式</dt><dd>{{ dataset.versionProvider }}</dd></div></dl>
          <p class="small">{{ dataset.disclaimer }}</p>
        </article>
      </div>
      <div class="evidence-head">
        <div><h3>数据样本与质量证据</h3><p class="small">图片、标注框、SHA-256、数据切分、模型预测与困难样本统一关联到数据版本。</p></div>
        <div class="filter-row"><select v-model="sampleFilter"><option value="ALL">全部样本</option><option value="broken">破损</option><option value="pollution-flashover">污闪</option><option value="NORMAL">正常/困难负样本</option><option value="PENDING">待业务复核</option><option value="FN">真实基线漏检</option><option value="FP">真实基线误检</option><option value="SOURCE:idid_strong">强框标注批次</option><option value="SOURCE:roboflow_gz">跨域验证批次A</option><option value="SOURCE:epri">跨域验证批次B</option><option value="SOURCE:powerline">线路风险批次</option><option value="SOURCE:mpid">材质覆盖批次</option></select></div>
      </div>
      <div v-if="evidenceStats" class="real-stat-grid evidence-kpis">
        <div><span>独立原始图像</span><b>{{ evidenceStats.rawIndependentImages }}</b></div><div><span>可浏览样本</span><b>{{ evidenceStats.totalBrowsableSamples }}</b></div><div><span>强框标注</span><b>{{ evidenceStats.boxLabeledImages }}</b></div><div><span>弱图片级标签</span><b>{{ evidenceStats.weakImageLabeled }}</b></div><div><span>正常/困难负样本</span><b>{{ evidenceStats.normalSamplesKnown }}</b></div><div><span>待业务复核</span><b>{{ evidenceStats.pendingReview }}</b></div><div><span>数据批次</span><b>{{ evidenceStats.sourceCount }}</b></div><div><span>重复Hash</span><b>{{ evidenceStats.duplicateSha256 }}</b></div>
      </div>
      <div v-if="publicEvaluation" class="baseline-strip">
        <div><span>基线 Precision</span><b>{{ fmt(publicEvaluation.metrics.precision) }}</b></div><div><span>Recall</span><b class="risk-number">{{ fmt(publicEvaluation.metrics.recall) }}</b></div><div><span>对象命中率@IoU0.10</span><b class="risk-number">{{ fmt(publicEvaluation.metrics['objectHitRateAtIoU0.10']) }}</b></div><div><span>P95时延</span><b>{{ publicEvaluation.metrics.p95LatencyMs }}ms</b></div>
        <p>{{ publicEvaluation.conclusion }}</p>
      </div>
      <div v-if="riskBaseline" class="card real-training-card">
        <div class="toolbar"><div><h3>模型训练与跨域评测</h3><p class="small">HOG/HSV特征 + Logistic Regression，实际生成模型文件与Hash；它是图片级风险基线，不是YOLO目标检测结果。</p></div><span :class="['pill', leakageReport?.status === 'PASS' ? 'green' : 'red']">防泄漏 {{ leakageReport?.status }}</span></div>
        <div class="run-comparison-mini">
          <article v-for="run in riskBaseline.runs" :key="run.runId"><b>{{ run.name === 'raw_only' ? '原始样本基线' : '场景增强基线' }}</b><small>训练 {{ run.trainSamples }}｜派生 {{ run.trainDerived }}｜{{ run.model }}</small><div class="metric-mini-grid"><div><span>域内Recall</span><b>{{ fmt(run.validation.recall) }}</b></div><div><span>跨来源Recall</span><b class="risk-number">{{ fmt(run.crossSource.recall) }}</b></div><div><span>跨来源Precision</span><b>{{ fmt(run.crossSource.precision) }}</b></div><div><span>跨来源F1</span><b>{{ fmt(run.crossSource.f1) }}</b></div></div><p class="small">跨来源：{{ run.crossSource.samples }}张，FN {{ run.crossSource.fn }}，FP {{ run.crossSource.fp }}。弱标签结果仅用于探索性迁移验证。</p></article>
        </div>
      </div>
      <div class="sample-gallery">
        <article v-for="sample in visibleSamples" :key="sample.id" class="sample-card">
          <div class="sample-visual">
            <img :src="assetUrl(sample.imageUrl)" :alt="sample.id" />
            <i v-for="obj in sample.objects" :key="obj.id" :class="['gt-box', boxClass(obj.label)]" :style="boxStyle(obj.bboxPct)"><em>{{ classLabel(obj.label) }}</em></i>
          </div>
          <div class="sample-info"><div><b>{{ sample.id }}</b><span :class="['pill', sample.riskLabel === 1 || sample.hasDefect ? 'red' : sample.riskLabel === 0 || sample.hasDefect === false ? 'green' : 'yellow']">{{ sample.riskLabel === 1 || sample.hasDefect ? '风险候选' : sample.riskLabel === 0 || sample.hasDefect === false ? '正常/困难负样本' : '待业务复核' }}</span></div><small>{{ String(sample.split || 'evidence').toUpperCase() }} · {{ sample.width }}×{{ sample.height }} · {{ sample.sha256.slice(0,12) }}</small><p>{{ dataBatchLabel(sample.source) }}｜{{ labelStrengthText(sample.labelStrength) }}｜对象 {{ (sample.objects || []).length }} 个</p><p>基线结果：{{ evaluationOutcome(sample.id) }}</p><button class="sample-review-btn" @click="sendToReview(sample)">送入AI复核 →</button></div>
        </article>
      </div>
      <div v-if="visibleSamples.length < filteredSamples.length" class="load-more"><button class="btn" @click="sampleLimit += 12">加载更多（{{ visibleSamples.length }}/{{ filteredSamples.length }}）</button></div>
      <p class="data-warning"><b>准入状态：</b>当前目标检测模型尚未通过关键问题召回、场景切片和现场验证门禁，模型保持受控验证状态。</p>
    </div>
  </section>

  <section v-if="activeTab === 'annotation'" class="section-gap panel-stack">
    <div class="grid g2">
      <div class="card">
        <div class="toolbar"><div><h3>标注任务队列</h3><p class="small">任务分配、标注提交、质量复核与版本冻结形成完整状态链。</p></div><button class="btn dark" @click="showAnnotationForm = !showAnnotationForm">创建任务</button></div>
        <div v-if="showAnnotationForm" class="form-panel compact-form">
          <label>任务名称<input v-model="annotationForm.name" /></label>
          <label>样本数<input v-model.number="annotationForm.total" type="number" min="1" /></label>
          <label>标注员<input v-model="annotationForm.assignee" /></label>
          <label>审核员<input v-model="annotationForm.reviewer" /></label>
          <label class="wide">任务原因<input v-model="annotationForm.reason" /></label>
          <div class="wide inline-actions"><button class="btn dark" @click="submitAnnotationJob">创建并进入标注</button></div>
        </div>
        <article v-for="job in annotationJobs" :key="job.id" class="job-row">
          <div class="job-main"><div><span class="pill" :class="annotationTone(job.status)">{{ job.status }}</span><b>{{ job.name }}</b></div><small>{{ job.id }}｜{{ job.datasetVersion }}｜来源：{{ job.source }}</small></div>
          <div class="dual-progress"><div><span>标注 {{ job.annotated }}/{{ job.total }}</span><i :style="{ width: pct(job.annotated, job.total) + '%' }"></i></div><div><span>审核 {{ job.reviewed }}/{{ job.total }}</span><i class="review" :style="{ width: pct(job.reviewed, job.total) + '%' }"></i></div></div>
          <div class="job-foot"><span>{{ job.assignee }} → {{ job.reviewer }}</span><button class="btn" :disabled="job.status === 'COMPLETED'" @click="advanceAnnotation(job)">推进到下一阶段</button></div>
        </article>
      </div>
      <div class="card connector-note">
        <h3>标注平台协同</h3>
        <p>平台统一保留任务批次、责任角色、审核结果、版本归属和回流去向，并同步标注工作区的任务与审核状态。</p>
        <div class="mapping-list"><div><b>数据版本</b><span>→ 标注项目</span></div><div><b>标注任务</b><span>→ 作业任务</span></div><div><b>执行/复核角色</b><span>→ 权限与责任人</span></div><div><b>完成事件</b><span>→ 状态回传与审计</span></div></div>
        <button class="btn" @click="activeTab='integration'">检查标注工作区连接</button>
      </div>
    </div>
  </section>

  <section v-if="activeTab === 'training'" class="section-gap panel-stack">
    <div class="grid training-layout">
      <div class="card">
        <div class="toolbar"><div><h3>训练任务清单</h3><p class="small">训练任务只展示已执行Run及其数据版本、参数、制品与评测结果。</p></div><span class="pill blue">{{ trainingJobs.length }} 个任务</span></div>
        <article v-for="job in trainingJobs" :key="job.id" :class="['training-job-card',{active:selectedTrainingId===job.id}]" @click="selectedTrainingId=job.id">
          <div class="train-status"><span class="pill" :class="job.status === 'COMPLETED' ? 'green' : job.status === 'RUNNING' ? 'yellow' : 'red'">{{ job.status }}</span><b>{{ job.name }}</b><small>{{ providerText(job.provider) }}｜{{ job.datasetVersion }}</small></div>
          <div class="job-lineage"><span>模型 {{ job.model }}</span><span>Run {{ job.runId }}</span><span>队列 {{ job.queue }}</span></div>
        </article>
      </div>
      <div class="card training-monitor">
        <div class="toolbar"><div><h3>训练详情与指标曲线</h3><p class="small">指标必须与数据版本、训练参数和模型Hash共同解读。</p></div><select v-model="selectedTrainingId"><option v-for="job in trainingJobs" :key="job.id" :value="job.id">{{ job.name }}</option></select></div>
        <template v-if="selectedTraining">
          <div class="train-status"><span class="pill green">{{ selectedTraining.status }}</span><b>Epoch {{ selectedTraining.currentEpoch }}/{{ selectedTraining.epochs }}</b><small>{{ providerText(selectedTraining.provider) }}｜{{ selectedTraining.queue }}</small></div>
          <div class="metric-mini-grid"><div><span>Precision</span><b>{{ fmt(selectedTraining.metrics?.precision) }}</b></div><div><span>Recall</span><b>{{ fmt(selectedTraining.metrics?.recall) }}</b></div><div><span>F1 / mAP50</span><b>{{ fmt(selectedTraining.metrics?.f1 ?? selectedTraining.metrics?.map50) }}</b></div><div><span>P95时延</span><b>{{ selectedTraining.metrics?.p95LatencyMs || '-' }}ms</b></div></div>
          <svg v-if="selectedTraining.curves?.length" class="curve-chart" viewBox="0 0 720 230" role="img" aria-label="训练指标曲线">
            <line v-for="y in [40,80,120,160,200]" :key="y" x1="38" :y1="y" x2="700" :y2="y" class="grid-line" />
            <polyline :points="curvePoints('precision')" class="curve precision" /><polyline :points="curvePoints('recall')" class="curve recall" /><polyline :points="curvePoints('map50')" class="curve map" /><polyline :points="lossPoints" class="curve loss" />
          </svg>
          <div v-if="selectedTraining.curves?.length" class="chart-legend"><span class="precision">Precision</span><span class="recall">Recall</span><span class="map">mAP50</span><span class="loss">Val Loss</span></div>
          <dl class="training-params"><div><dt>数据版本</dt><dd>{{ selectedTraining.datasetVersion }}</dd></div><div><dt>模型</dt><dd>{{ selectedTraining.model }}</dd></div><div><dt>运行参数</dt><dd>{{ compact(selectedTraining.params || {}) }}</dd></div><div><dt>制品Run</dt><dd>{{ selectedTraining.runId }}</dd></div></dl>
        </template>
      </div>
    </div>
  </section>

  <section v-if="activeTab === 'experiment'" class="section-gap panel-stack">
    <div class="card">
      <div class="toolbar"><div><h3>实验追踪与Run对比</h3><p class="small">参数、数据版本、代码Commit、模型Hash和指标必须一起比较，避免只看一个mAP。</p></div><span class="pill blue">统一实验追踪</span></div>
      <div class="compare-selectors"><label>实验A<select v-model="compareA"><option v-for="run in experiments" :key="run.id" :value="run.id">{{ run.name }}</option></select></label><label>实验B<select v-model="compareB"><option v-for="run in experiments" :key="run.id" :value="run.id">{{ run.name }}</option></select></label></div>
      <div v-if="comparison" class="comparison-grid">
        <article v-for="column in comparison.columns" :key="column.run.id" class="run-card"><span class="pill" :class="column.run.provider === 'local_benchmark' ? 'green' : 'yellow'">{{ providerText(column.run.provider) }}</span><h4>{{ column.run.name }}</h4><p>{{ column.run.id }}</p><dl><div><dt>数据版本</dt><dd>{{ column.run.datasetVersion }}</dd></div><div><dt>代码</dt><dd>{{ column.run.codeCommit }}</dd></div><div><dt>模型Hash</dt><dd>{{ column.run.modelHash }}</dd></div><div><dt>Precision</dt><dd>{{ fmt(column.run.metrics.precision) }}</dd></div><div><dt>Recall</dt><dd>{{ fmt(column.run.metrics.recall) }}</dd></div><div><dt>F1/mAP</dt><dd>{{ fmt(column.run.metrics.f1 ?? column.run.metrics.map50) }}</dd></div><div><dt>P95时延</dt><dd>{{ column.run.metrics.p95LatencyMs || '-' }}ms</dd></div></dl><div class="chip-row"><span v-for="tag in column.run.tags" :key="tag">{{ tag }}</span></div></article>
        <article class="decision-card"><span class="pill red">对比结论</span><h4>需结合统一评测口径判断</h4><p>{{ comparison.note }}</p><div v-for="item in comparison.deltas" :key="item.name" class="delta-row"><span>{{ item.name }}</span><b :class="item.delta >= 0 ? 'up' : 'down'">{{ item.delta >= 0 ? '+' : '' }}{{ item.delta }}</b></div></article>
      </div>
      <table class="table section-gap"><thead><tr><th>Run</th><th>数据/代码/模型</th><th>参数</th><th>指标</th><th>标签</th></tr></thead><tbody><tr v-for="run in experiments" :key="run.id"><td><b>{{ run.name }}</b><small>{{ run.id }} · {{ run.status }} · {{ providerText(run.provider) }}</small></td><td>{{ run.datasetVersion }}<br />{{ run.codeCommit }}<br />{{ run.modelHash }}</td><td><code>{{ compact(run.params) }}</code></td><td>P {{ fmt(run.metrics.precision) }} / R {{ fmt(run.metrics.recall) }} / {{ fmt(run.metrics.f1 ?? run.metrics.map50) }}</td><td><span v-for="tag in run.tags" :key="tag" class="mini-chip">{{ tag }}</span></td></tr></tbody></table>
    </div>
  </section>

  <section v-if="activeTab === 'evaluation'" class="section-gap panel-stack">
    <div class="grid g2">
      <div class="card">
        <div class="toolbar"><div><h3>模型注册与验收门禁</h3><p class="small">候选模型必须通过关键缺陷、场景切片、血缘、环境一致性和人工兜底门禁。</p></div><span class="pill red">门禁失败即禁止发布</span></div>
        <article v-for="model in models" :key="model.id" class="model-registry-card">
          <div class="model-title"><div><span class="pill" :class="stageTone(model.stage)">{{ model.stage }}</span><h4>{{ model.name }} {{ model.version }}</h4><small>{{ model.id }}</small></div><div class="model-actions"><button class="btn" @click="runAcceptance(model)">运行验收</button><button class="btn" @click="promote(model, 'CANDIDATE')">转候选</button></div></div>
          <div class="metric-mini-grid"><div><span>Precision</span><b>{{ fmt(model.metrics.precision) }}</b></div><div><span>Recall</span><b>{{ fmt(model.metrics.recall) }}</b></div><div><span>关键Recall</span><b>{{ fmt(model.metrics.criticalRecall) }}</b></div><div><span>P95</span><b>{{ model.metrics.p95LatencyMs }}ms</b></div></div>
          <dl><div><dt>训练Run</dt><dd>{{ model.runId }}</dd></div><div><dt>数据版本</dt><dd>{{ model.datasetVersion }}</dd></div><div><dt>模型Hash</dt><dd>{{ model.modelHash }}</dd></div><div><dt>环境一致</dt><dd>{{ model.environment.consistent ? '是' : '否/未验证' }}</dd></div></dl>
          <div v-if="model.acceptance" class="acceptance-box" :class="model.acceptance.pass ? 'pass' : 'block'"><b>{{ model.acceptance.decision }}</b><p>{{ model.acceptance.summary }}</p><div class="gate-grid"><span v-for="gate in model.acceptance.checks" :key="gate.key" :class="gate.pass ? 'pass' : 'fail'">{{ gate.pass ? '✓' : '×' }} {{ gate.name }}：{{ gate.actual }}</span></div></div>
          <p class="small">{{ model.disclaimer }}</p>
        </article>
      </div>
      <div class="card">
        <div class="toolbar"><div><h3>Bad Case中心</h3><p class="small">误检、漏检和标签冲突按业务严重度、场景与责任人进入复核队列。</p></div><select v-model="badCaseFilter"><option value="ALL">全部</option><option value="FN">漏检 FN</option><option value="FP">误检 FP</option><option value="LABEL_ISSUE">标签问题</option></select></div>
        <article v-for="item in filteredBadCases" :key="item.id" class="badcase-card">
          <div v-if="sampleForBadCase(item)" class="badcase-image"><img :src="assetUrl(sampleForBadCase(item).imageUrl)" :alt="item.sampleKey" /></div>
          <div class="badcase-body">
            <div class="badcase-top"><span class="type-chip" :class="item.type.toLowerCase()">{{ item.type }}</span><b>{{ item.className }}</b><span>{{ item.scenario }}</span></div>
            <p>{{ item.reason }}</p><div class="badcase-meta"><span>{{ item.sampleKey }}</span><span>{{ item.severity }}</span><span>模型分数 {{ Math.round(item.confidence*100) }}%</span><span>{{ item.status }}</span></div>
            <div class="inline-actions"><button v-if="sampleForBadCase(item)" class="btn" @click="sendToReview(sampleForBadCase(item))">进入复核</button><button class="btn" :disabled="item.status === 'REFLOWED'" @click="reflow(item)">{{ item.status === 'REFLOWED' ? '已进入标注任务' : '回流标注与审核' }}</button></div>
          </div>
        </article>
      </div>
    </div>
  </section>

  <section v-if="activeTab === 'integration'" class="section-gap panel-stack">
    <div class="card">
      <div class="toolbar"><div><h3>工程能力连接器</h3><p class="small">主系统保存统一ID、状态、责任和业务门禁；专业能力通过服务端适配器调用，密钥不下发浏览器。</p></div><span class="pill blue">Adapter Pattern</span></div>
      <div class="integration-grid">
        <article v-for="connector in connectors" :key="connector.id" class="integration-card">
          <div class="integration-title"><div><span class="connector-logo">{{ connector.name.slice(0,2) }}</span><div><h4>{{ connector.name }}</h4><p>{{ connector.role }}</p></div></div><span class="pill" :class="connector.mode === 'configured' ? 'green' : 'yellow'">{{ connector.mode }}</span></div>
          <div class="chip-row"><span v-for="cap in connector.capabilities" :key="cap">{{ cap }}</span></div>
          <p class="config-line">配置：<code>{{ connector.config }}</code></p>
          <div class="integration-foot"><span :class="connectorTests[connector.id]?.ok ? 'ok-text' : 'muted-text'">{{ connectorTests[connector.id]?.detail || connector.status }}</span><button class="btn" :disabled="testingConnector === connector.id" @click="testConnector(connector)">{{ testingConnector === connector.id ? '检测中…' : '检测环境' }}</button></div>
        </article>
      </div>
    </div>
    <div class="grid g2">
      <div class="card export-card"><h3>困难样本分析清单</h3><p>导出预测、场景、严重度和复核状态，用于同屏核对真值与预测并筛选误检、漏检。</p><button class="btn dark" @click="downloadFiftyOne">导出分析清单</button></div>
      <div class="card export-card"><h3>数据与模型版本管线</h3><p>导出管线与参数配置，将数据版本、训练、评测和模型制品纳入可复现流程。</p><button class="btn dark" @click="downloadDvc">导出管线配置</button></div>
    </div>
    <div class="card architecture-note"><h3>平台职责边界</h3><div class="responsibility-grid"><div><b>专业工具层</b><p>上传、专业标注交互、训练执行、实验记录、模型制品、可视化评测和基础部署。</p></div><div><b>业务控制层</b><p>客户验收基线、关键缺陷Recall门禁、分场景门禁、人工责任、整改工单、复验关闭、正式报告和版本责任链。</p></div></div></div>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import KpiCard from '../components/KpiCard.vue'
import {
  apiBase, getLifecycleOverview, getDataCatalog, getDatasetSamples, getPublicEvaluation, getEvidenceDataset, getDatasetVersions, createDatasetVersion, getAnnotationJobs, createAnnotationJob,
  advanceAnnotationJob, getTrainingJobs, getExperiments, getBadCases,
  reflowBadCase, getModelRegistry, runModelAcceptance, promoteModel, getIntegrations, testIntegration,
  exportFiftyOneManifest, exportDvcManifest, getMaterialBySample
} from '../services/api.js'
import { useTaskStore } from '../stores/taskStore.js'

const store = useTaskStore()
const router = useRouter()
const loading = ref(false)
const activeTab = ref('data')
const summary = reactive({})
const datasets = ref([])
const datasetSamples = ref([])
const publicEvaluation = ref(null)
const evidenceStats = ref(null)
const leakageReport = ref(null)
const riskBaseline = ref(null)
const sampleFilter = ref('ALL')
const sampleLimit = ref(12)
const annotationJobs = ref([])
const trainingJobs = ref([])
const experiments = ref([])
const badCases = ref([])
const models = ref([])
const deployments = ref([])
const connectors = ref([])
const connectorTests = reactive({})
const testingConnector = ref('')
const showDatasetForm = ref(false)
const showAnnotationForm = ref(false)
const selectedTrainingId = ref('')
const compareA = ref('')
const compareB = ref('')
const badCaseFilter = ref('ALL')

const lifecycle = [
  { id: 'data', name: '数据版本', desc: '批次、切分、规范、Hash' },
  { id: 'annotation', name: '标注审核', desc: '任务、人员、质检、回传' },
  { id: 'training', name: '训练任务', desc: '参数、队列、日志、曲线' },
  { id: 'experiment', name: '实验追踪', desc: 'Run、指标、制品、血缘' },
  { id: 'evaluation', name: '模型验收', desc: '切片、门禁、Bad Case' },
  { id: 'integration', name: '部署集成', desc: '连接器、版本、环境一致' }
]

const datasetForm = reactive({ version: 'v0.4.0', images: 1380, annotationSpecVersion: 'AS-2026.08', reason: '', preprocessText: 'EXIF方向统一\n重复图片去重\n模糊度检测', augmentationsText: '轻微亮度扰动\n小角度旋转\n低光增强' })
const annotationForm = reactive({ name: '新一轮难例标注', total: 120, assignee: '标注员A', reviewer: '班组长B', reason: '' })

const selectedTraining = computed(() => trainingJobs.value.find((x) => x.id === selectedTrainingId.value) || trainingJobs.value[0])
const filteredBadCases = computed(() => badCaseFilter.value === 'ALL' ? badCases.value : badCases.value.filter((x) => x.type === badCaseFilter.value))
const visibleSamples = computed(() => filteredSamples.value.slice(0, sampleLimit.value))
const sampleForBadCase = (item) => datasetSamples.value.find((sample) => sample.id === item.sampleKey || String(sample.id).replace(/^strong_/, '') === item.sampleKey)
const evaluationRows = computed(() => publicEvaluation.value?.rows || [])
const baselineRows = computed(() => riskBaseline.value?.runs?.find((x) => x.name === 'scenario_augmented')?.crossSource?.rows || [])
const filteredSamples = computed(() => {
  const rows = datasetSamples.value
  if (sampleFilter.value === 'ALL') return rows
  if (['FN','FP'].includes(sampleFilter.value)) {
    const ids = new Set([...evaluationRows.value.filter((x) => x.classificationOutcome === sampleFilter.value).map((x) => x.sampleId), ...baselineRows.value.filter((x) => x.outcome === sampleFilter.value).map((x) => x.sampleId)])
    return rows.filter((x) => ids.has(x.id))
  }
  if (sampleFilter.value === 'NORMAL') return rows.filter((x) => x.riskLabel === 0 || x.hasDefect === false)
  if (sampleFilter.value === 'PENDING') return rows.filter((x) => x.riskLabel === null || x.riskLabel === undefined)
  if (sampleFilter.value.startsWith('SOURCE:')) return rows.filter((x) => x.source === sampleFilter.value.slice(7))
  return rows.filter((x) => (x.defectClasses || []).includes(sampleFilter.value))
})
const comparison = computed(() => {
  const a = experiments.value.find((x) => x.id === compareA.value)
  const b = experiments.value.find((x) => x.id === compareB.value)
  if (!a || !b) return null
  const metric = (run, key) => Number(run.metrics?.[key] || 0)
  return {
    columns: [{ run: a }, { run: b }],
    deltas: [
      { name: 'Precision差值', delta: Number((metric(b, 'precision') - metric(a, 'precision')).toFixed(4)) },
      { name: 'Recall差值', delta: Number((metric(b, 'recall') - metric(a, 'recall')).toFixed(4)) },
      { name: 'F1/mAP差值', delta: Number(((metric(b, 'f1') || metric(b, 'map50')) - (metric(a, 'f1') || metric(a, 'map50'))).toFixed(4)) }
    ],
    note: a.provider !== b.provider || String(a.datasetVersion).startsWith('synthetic') !== String(b.datasetVersion).startsWith('synthetic')
      ? '两次Run的数据来源或运行方式不一致，只能查看字段差异，不能据此作模型优劣结论。'
      : '仍需结合关键缺陷Recall、场景切片、人审负荷与部署环境一致性作最终判断。'
  }
})

const notify = (message, type = 'ok') => store.notify?.(message, type)
const fmt = (value) => value === undefined || value === null ? '-' : `${(Number(value) * 100).toFixed(1)}%`
const pct = (value, total) => total ? Math.round(value / total * 100) : 0
const annotationPct = (dataset) => pct(dataset.annotated, dataset.images)
const providerText = (value) => ({ sklearn_local: '本地训练执行器', ultralytics_local: '目标检测训练执行器', opencv_local: '视觉回归执行器', local_adapter: '本地任务适配器', local_benchmark: '本地基准执行器' }[value] || '受控运行环境')
const compact = (value) => JSON.stringify(value).replace(/[{}"]/g, '').slice(0, 90)
const annotationTone = (status) => ({ ANNOTATING: 'yellow', REVIEW: 'blue', COMPLETED: 'green', QUEUED: 'blue' }[status] || 'blue')
const stageTone = (stage) => ({ DEMO_ONLY: 'yellow', DRAFT: 'blue', CANDIDATE: 'yellow', ACCEPTED: 'green', DEPLOYED: 'green' }[stage] || 'blue')

const assetUrl = (value) => `${apiBase}${value}`
const boxStyle = (box) => ({ left: `${box.x}%`, top: `${box.y}%`, width: `${box.w}%`, height: `${box.h}%` })
const boxClass = (label) => label === 'insulator' ? 'insulator-box' : label === 'broken' ? 'broken-box' : 'flash-box'
const classLabel = (label) => ({ insulator:'绝缘子', broken:'破损', 'pollution-flashover':'污闪' }[label] || label)
const dataBatchLabel = (source) => ({ idid_strong:'强框标注批次', roboflow_gz:'跨域验证批次A', epri:'跨域验证批次B', powerline:'线路风险批次', mpid:'材质覆盖批次', roboflow_idid:'跨域验证批次C', broken:'破损验证批次', faults:'故障验证批次' }[source] || '受控数据批次')
const labelStrengthText = (value) => String(value || '').includes('strong') ? '强框标注' : String(value || '').includes('weak') ? '弱标签' : '待复核'
const evaluationOutcome = (id) => { const strong = evaluationRows.value.find((x) => x.sampleId === id.replace(/^strong_/,'')); if (strong) return `${strong.classificationOutcome} · ${Math.round(strong.rawConfidence * 100)}%`; const row = baselineRows.value.find((x) => x.sampleId === id); return row ? `${row.outcome} · ${Math.round(row.score * 100)}%` : '待复核/未纳入指标' }
const sendToReview = async (sample) => {
  store.selectPublicDatasetSample(sample)
  let material = null
  const candidates = [sample.id, String(sample.id || '').replace(/^strong_/, '')].filter(Boolean)
  for (const sampleId of candidates) {
    try {
      const result = await getMaterialBySample(sampleId)
      if (result.material) { material = result.material; break }
    } catch { /* keep in-memory selection */ }
  }
  if (material) store.selectLibraryMaterial(material)
  await router.push({ path: '/review', query: { materialId: material?.id || '', datasetSampleId: sample.id, from: 'aicenter' } })
}

function curvePoints(key) {
  const rows = selectedTraining.value?.curves || []
  if (!rows.length) return ''
  const maxEpoch = Math.max(1, selectedTraining.value.epochs || rows.length)
  return rows.map((row) => `${38 + (row.epoch / maxEpoch) * 662},${210 - Number(row[key] || 0) * 170}`).join(' ')
}
const lossPoints = computed(() => {
  const rows = selectedTraining.value?.curves || []
  if (!rows.length) return ''
  const maxEpoch = Math.max(1, selectedTraining.value.epochs || rows.length)
  return rows.map((row) => `${38 + (row.epoch / maxEpoch) * 662},${40 + Math.min(1, Number(row.valLoss || 0) / 1.8) * 165}`).join(' ')
})

async function loadAll() {
  loading.value = true
  try {
    const [overview, catalogResult, sampleResult, publicEvalResult, evidenceResult, ds, aj, tj, ex, bc, mr, ints] = await Promise.all([
      getLifecycleOverview(), getDataCatalog(), getDatasetSamples(), getPublicEvaluation(), getEvidenceDataset(), getDatasetVersions(), getAnnotationJobs(), getTrainingJobs(), getExperiments(), getBadCases(), getModelRegistry(), getIntegrations()
    ])
    Object.assign(summary, overview.summary || {})
    datasetSamples.value = evidenceResult.samples || sampleResult.samples || []
    publicEvaluation.value = publicEvalResult.evaluation || catalogResult.evaluation || null
    evidenceStats.value = evidenceResult.stats || null
    leakageReport.value = evidenceResult.leakage || null
    riskBaseline.value = evidenceResult.baseline || null
    datasets.value = ds.datasets || []
    annotationJobs.value = aj.jobs || []
    trainingJobs.value = tj.jobs || []
    experiments.value = ex.experiments || []
    badCases.value = bc.badCases || []
    models.value = mr.models || []
    deployments.value = mr.deployments || []
    connectors.value = ints.connectors || []
    if (!selectedTrainingId.value && trainingJobs.value[0]) selectedTrainingId.value = trainingJobs.value[0].id
    if (!compareA.value && experiments.value[0]) compareA.value = experiments.value[0].id
    if (!compareB.value && experiments.value[1]) compareB.value = experiments.value[1].id
  } catch (error) { notify(error.message || 'AI工程中心加载失败', 'warn') }
  finally { loading.value = false }
}

async function submitDatasetVersion() {
  try {
    await createDatasetVersion({ ...datasetForm, preprocess: datasetForm.preprocessText.split('\n').filter(Boolean), augmentations: datasetForm.augmentationsText.split('\n').filter(Boolean), operator: store.role })
    showDatasetForm.value = false; datasetForm.reason = ''; notify('新数据版本已冻结并写入审计'); await loadAll()
  } catch (error) { notify(error.message, 'warn') }
}
async function submitAnnotationJob() {
  try { await createAnnotationJob({ ...annotationForm, datasetVersion: datasets.value[0]?.version, operator: store.role }); showAnnotationForm.value=false; annotationForm.reason=''; notify('标注任务已创建'); await loadAll() }
  catch (error) { notify(error.message, 'warn') }
}
async function advanceAnnotation(job) {
  try { await advanceAnnotationJob(job.id, { reason: '按标注任务状态机推进', operator: store.role }); notify('标注任务状态已推进'); await loadAll() }
  catch (error) { notify(error.message, 'warn') }
}
async function runAcceptance(model) {
  try { await runModelAcceptance(model.id); notify('模型验收门禁通过'); }
  catch (error) { notify(error.payload?.acceptance?.summary || error.message, 'warn') }
  await loadAll()
}
async function promote(model, target) {
  try { await promoteModel(model.id, { target, reason: '模型生命周期状态变更', operator: store.role }); notify(`模型已转为${target}`); await loadAll() }
  catch (error) { notify(error.payload?.message || error.message, 'warn') }
}
async function reflow(item) {
  try { await reflowBadCase(item.id, { reason: item.reason, operator: store.role }); notify('Bad Case已生成标注任务'); await loadAll() }
  catch (error) { notify(error.message, 'warn') }
}
async function testConnector(connector) {
  testingConnector.value = connector.id
  try { const result = await testIntegration(connector.id); connectorTests[connector.id] = result.result; notify(`${connector.name}连接器可用`) }
  catch (error) { connectorTests[connector.id] = error.payload?.result || { ok:false, detail:error.message }; notify(`${connector.name}：${connectorTests[connector.id].detail}`, 'warn') }
  finally { testingConnector.value = '' }
}
function downloadJson(filename, data) {
  const blob = new window.Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' })
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download=filename; a.click(); URL.revokeObjectURL(url)
}
function downloadText(filename, text) {
  const blob = new window.Blob([text], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download=filename; a.click(); URL.revokeObjectURL(url)
}
async function downloadFiftyOne() { try { const result = await exportFiftyOneManifest(); downloadJson('bad_case_analysis_manifest.json', result.manifest); notify('困难样本分析清单已导出') } catch (error) { notify(error.message, 'warn') } }
async function downloadDvc() { try { const result = await exportDvcManifest(); downloadText('dvc.yaml', result.dvcYaml); setTimeout(() => downloadText('params.yaml', result.paramsYaml), 180); notify('版本管线配置已导出') } catch (error) { notify(error.message, 'warn') } }

onMounted(loadAll)
</script>

<style scoped>
.header-actions,.toolbar,.inline-actions,.job-foot,.integration-foot,.model-title,.badcase-top,.integration-title{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.truth-banner{display:flex;gap:12px;align-items:flex-start;border-left:5px solid #2563eb;background:#eff6ff}.truth-banner span{color:#475569;line-height:1.7}.lifecycle-strip{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}.life-step{border:1px solid #dbe4f0;background:#fff;border-radius:18px;padding:14px;text-align:left;display:grid;gap:6px;cursor:pointer}.life-step span{width:28px;height:28px;border-radius:50%;background:#e2e8f0;display:grid;place-items:center;font-weight:900}.life-step small{color:#64748b}.life-step.active{border-color:#2563eb;box-shadow:0 0 0 3px #dbeafe}.life-step.active span{background:#2563eb;color:#fff}.panel-stack{display:grid;gap:16px}.form-panel{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:18px;padding:16px;margin:14px 0}.form-panel label,.train-form label,.compare-selectors label{font-size:12px;color:#475569;font-weight:900}.form-panel input,.form-panel textarea,.train-form input,.train-form select,.compare-selectors select,.toolbar select{width:100%;margin-top:6px}.wide{grid-column:1/-1}.dataset-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:14px}.dataset-card{border:1px solid #dbe4f0;border-radius:20px;padding:18px;background:#fff}.dataset-card.frozen{border-color:#86efac;background:linear-gradient(180deg,#f0fdf4,#fff)}.card-head{display:flex;justify-content:space-between;gap:12px}.card-head h4{margin:10px 0}.card-head>b{font-size:34px;color:#16a34a}.dataset-progress,.dual-progress i{height:9px;background:#e2e8f0;border-radius:99px;overflow:hidden}.dataset-progress i,.dual-progress i:after{display:block;height:100%;background:#22c55e;border-radius:99px}.dataset-progress i{background:#22c55e}.stat-row,.chip-row,.badcase-meta,.chart-legend{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.stat-row span,.chip-row span,.badcase-meta span,.mini-chip{background:#f1f5f9;border-radius:999px;padding:6px 9px;color:#475569;font-size:12px}.dataset-card dl,.run-card dl,.model-registry-card dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.dataset-card dl div,.run-card dl div,.model-registry-card dl div{background:#f8fafc;border-radius:12px;padding:9px}.dataset-card dt,.run-card dt,.model-registry-card dt{font-size:11px;color:#64748b}.dataset-card dd,.run-card dd,.model-registry-card dd{margin:4px 0 0;font-weight:900;overflow-wrap:anywhere}.job-row{border:1px solid #e2e8f0;border-radius:18px;padding:16px;margin-top:12px}.job-main>div{display:flex;gap:9px;align-items:center}.job-main small,.train-status small,.table small{display:block;color:#64748b;margin-top:5px}.dual-progress{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}.dual-progress>div{display:grid;gap:6px;font-size:12px;color:#475569}.dual-progress i{display:block;position:relative}.dual-progress i:after{content:'';width:var(--width)}.dual-progress>div i{background:linear-gradient(90deg,#2563eb var(--p,0%),#e2e8f0 var(--p,0%))}.dual-progress>div i.review{background:linear-gradient(90deg,#16a34a var(--p,0%),#e2e8f0 var(--p,0%))}.connector-note{background:linear-gradient(145deg,#0f172a,#1e293b);color:#e2e8f0}.connector-note p{color:#cbd5e1;line-height:1.8}.mapping-list{display:grid;gap:10px;margin:18px 0}.mapping-list div{display:flex;justify-content:space-between;gap:12px;background:rgba(255,255,255,.07);border-radius:14px;padding:12px}.mapping-list span{color:#93c5fd}.training-layout{grid-template-columns:420px minmax(0,1fr);align-items:start}.training-job-card{border:1px solid #e2e8f0;border-radius:16px;padding:13px;margin-top:10px;cursor:pointer}.training-job-card.active{border-color:#3b82f6;background:#eff6ff}.job-lineage{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.job-lineage span{font-size:11px;background:#f1f5f9;border-radius:999px;padding:5px 8px}.training-params{display:grid;grid-template-columns:1fr 1fr;gap:8px}.training-params div{background:#f8fafc;border-radius:12px;padding:10px}.training-params dt{font-size:11px;color:#64748b}.training-params dd{margin:4px 0 0;font-weight:800}.load-more{text-align:center;margin-top:14px}.train-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}.training-monitor select{min-width:220px}.train-status{display:grid;grid-template-columns:auto auto 1fr;gap:10px;align-items:center;margin:14px 0}.metric-mini-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:14px 0}.metric-mini-grid>div{background:#f8fafc;border:1px solid #e2e8f0;border-radius:15px;padding:12px}.metric-mini-grid span{display:block;color:#64748b;font-size:12px}.metric-mini-grid b{font-size:20px}.curve-chart{width:100%;height:250px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:18px}.grid-line{stroke:#e2e8f0;stroke-width:1}.curve{fill:none;stroke-width:3;stroke-linejoin:round;stroke-linecap:round}.curve.precision{stroke:#2563eb}.curve.recall{stroke:#16a34a}.curve.map{stroke:#7c3aed}.curve.loss{stroke:#ef4444}.chart-legend span{font-size:12px;font-weight:900}.chart-legend .precision{color:#2563eb}.chart-legend .recall{color:#16a34a}.chart-legend .map{color:#7c3aed}.chart-legend .loss{color:#ef4444}.warning-copy{background:#fff7ed;color:#9a3412;padding:10px;border-radius:12px}.table tr{cursor:pointer}.table code{font-size:11px;white-space:normal}.table td small{font-size:11px}.compare-selectors{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:14px 0}.comparison-grid{display:grid;grid-template-columns:1fr 1fr 320px;gap:14px}.run-card,.decision-card{border:1px solid #dbe4f0;border-radius:20px;padding:16px;background:#fff}.run-card h4,.decision-card h4{margin:12px 0 6px}.decision-card{background:#fff7ed;border-color:#fed7aa}.delta-row{display:flex;justify-content:space-between;margin-top:10px;background:#fff;border-radius:12px;padding:10px}.delta-row .up{color:#16a34a}.delta-row .down{color:#dc2626}.model-registry-card{border:1px solid #dbe4f0;border-radius:20px;padding:18px;margin-top:14px}.model-title h4{margin:8px 0}.model-actions{display:flex;gap:8px}.acceptance-box{margin-top:14px;border-radius:16px;padding:14px}.acceptance-box.pass{background:#f0fdf4;border:1px solid #86efac}.acceptance-box.block{background:#fef2f2;border:1px solid #fecaca}.gate-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}.gate-grid span{background:#fff;border-radius:10px;padding:8px;font-size:12px}.gate-grid .pass{color:#15803d}.gate-grid .fail{color:#b91c1c}.badcase-card{display:grid;grid-template-columns:150px 1fr;gap:14px;border:1px solid #e2e8f0;border-radius:18px;padding:12px;margin-top:12px}.badcase-image{height:112px;border-radius:13px;overflow:hidden;background:#0f172a}.badcase-image img{width:100%;height:100%;object-fit:cover}.badcase-body{min-width:0}.badcase-top{justify-content:flex-start}.type-chip{border-radius:999px;padding:5px 8px;font-size:12px;font-weight:900}.type-chip.fn{background:#fee2e2;color:#b91c1c}.type-chip.fp{background:#ffedd5;color:#c2410c}.type-chip.label_issue{background:#e0e7ff;color:#4338ca}.integration-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:14px}.integration-card{border:1px solid #dbe4f0;border-radius:20px;padding:16px}.connector-logo{width:42px;height:42px;border-radius:14px;background:#111827;color:#fff;display:grid;place-items:center;font-weight:900}.integration-title h4{margin:0}.integration-title p{margin:3px 0;color:#64748b}.config-line{background:#f8fafc;border-radius:12px;padding:10px;overflow-wrap:anywhere}.ok-text{color:#15803d;font-weight:900}.muted-text{color:#64748b}.export-card{border-top:4px solid #2563eb}.export-card p{color:#475569;line-height:1.7}.architecture-note{background:#0f172a;color:#e2e8f0}.responsibility-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.responsibility-grid>div{background:rgba(255,255,255,.07);border-radius:16px;padding:16px}.responsibility-grid p{color:#cbd5e1;line-height:1.75}.evidence-head{display:flex;justify-content:space-between;align-items:end;gap:12px;margin-top:26px;padding-top:22px;border-top:1px solid #e2e8f0}.filter-row select{min-width:180px}.real-stat-grid,.baseline-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:14px 0}.real-stat-grid>div,.baseline-strip>div{background:#f8fafc;border:1px solid #e2e8f0;border-radius:15px;padding:13px}.real-stat-grid span,.baseline-strip span{display:block;color:#64748b;font-size:12px}.real-stat-grid b,.baseline-strip b{font-size:22px}.risk-number{color:#dc2626}.baseline-strip{background:#fff7ed;border:1px solid #fed7aa;border-radius:18px;padding:12px}.baseline-strip p{grid-column:1/-1;margin:0;color:#9a3412}.sample-gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.sample-card{border:1px solid #dbe4f0;border-radius:18px;overflow:hidden;background:#fff}.sample-visual{position:relative;aspect-ratio:400/267;background:#0f172a;overflow:hidden}.sample-visual img{width:100%;height:100%;object-fit:cover;display:block}.gt-box{position:absolute;border:2px solid;box-sizing:border-box;pointer-events:none}.gt-box em{position:absolute;left:-2px;top:-18px;padding:2px 5px;font-style:normal;font-size:10px;color:#fff;white-space:nowrap}.insulator-box{border-color:#22c55e}.insulator-box em{background:#15803d}.broken-box{border-color:#ef4444}.broken-box em{background:#b91c1c}.flash-box{border-color:#a855f7}.flash-box em{background:#7e22ce}.sample-info{padding:12px}.sample-info>div{display:flex;justify-content:space-between;gap:8px;align-items:center}.sample-info small{display:block;color:#64748b;margin-top:7px}.sample-info p{margin:7px 0 0;color:#475569;font-size:12px}.sample-review-btn{width:100%;margin-top:10px;border:0;border-radius:10px;padding:8px 10px;background:#eff6ff;color:#1d4ed8;font-weight:900;cursor:pointer}.sample-review-btn:hover{background:#dbeafe}.data-warning{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;border-radius:14px;padding:12px;margin-top:14px}
@media(max-width:1300px){.lifecycle-strip,.dataset-grid,.integration-grid,.comparison-grid,.training-layout,.sample-gallery,.source-catalog{grid-template-columns:1fr}.form-panel{grid-template-columns:1fr 1fr}.comparison-grid{grid-template-columns:1fr 1fr}.decision-card{grid-column:1/-1}}@media(max-width:900px){.lifecycle-strip,.dataset-grid,.form-panel,.train-form,.compare-selectors,.comparison-grid,.metric-mini-grid,.gate-grid,.responsibility-grid,.dual-progress,.real-stat-grid,.baseline-strip{grid-template-columns:1fr}.wide{grid-column:auto}.training-layout{grid-template-columns:1fr}.train-status{grid-template-columns:1fr}.integration-grid{grid-template-columns:1fr}}
.evidence-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}.real-training-card{margin:16px 0;background:linear-gradient(135deg,#f8fbff,#fff)}.run-comparison-mini{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.run-comparison-mini article{border:1px solid #dce5ef;border-radius:12px;padding:14px}.run-comparison-mini small{display:block;margin:6px 0 12px;color:#667085}@media(max-width:900px){.evidence-kpis,.run-comparison-mini{grid-template-columns:1fr 1fr}}
</style>
