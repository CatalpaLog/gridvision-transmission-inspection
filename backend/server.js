const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const { TextDecoder } = require('util');
const { createLifecycleRuntime } = require('./lifecycle');
const { createMaterialLibrary } = require('./material-library');
const { createSecurity, parseEnvFile } = require('./security');

const PROJECT_ROOT = path.resolve(__dirname, '..');
parseEnvFile(path.join(PROJECT_ROOT, '.env'));
const PORT = Number(process.env.PORT || 3001);
const DATA_DIR = path.join(__dirname, 'data');
const AUDIT_FILE = path.join(DATA_DIR, 'audit-log.json');
const EVALUATION_FILE = path.join(DATA_DIR, 'evaluation.json');
const INFER_SCRIPT = path.join(PROJECT_ROOT, 'inference_service', 'infer.py');
const SYSTEM_IMAGE_DIR = path.join(PROJECT_ROOT, 'frontend', 'public', 'system-images');
const DATA_ASSET_DIR = path.join(PROJECT_ROOT, 'data');
const PUBLIC_DATASET_DIR = path.join(DATA_ASSET_DIR, 'insulator-defect-detection-preview-v1');
const PUBLIC_MANIFEST_FILE = path.join(PUBLIC_DATASET_DIR, 'manifest.json');
const EVIDENCE_DATASET_DIR = path.join(DATA_ASSET_DIR, 'power-inspection-evidence-v2');
const EVIDENCE_MANIFEST_FILE = path.join(EVIDENCE_DATASET_DIR, 'manifest.json');
const VERSION = '4.2.2';
const MAX_REQUEST_BODY_BYTES = Math.max(64 * 1024, Number(process.env.MAX_REQUEST_BODY_BYTES || 20 * 1024 * 1024));
const MAX_UPLOAD_BYTES = Math.max(64 * 1024, Number(process.env.MAX_UPLOAD_BYTES || 12 * 1024 * 1024));
fs.mkdirSync(DATA_DIR, { recursive: true });

function loadJson(file, fallback){
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function saveAudit(rows){ fs.writeFileSync(AUDIT_FILE, JSON.stringify(rows, null, 2)); }

const publicManifest = loadJson(PUBLIC_MANIFEST_FILE, []);
const evidenceManifest = loadJson(EVIDENCE_MANIFEST_FILE, []);


const materialLibrary = createMaterialLibrary({
  projectRoot: PROJECT_ROOT,
  evidenceManifest,
  publicManifest,
  systemImageDir: SYSTEM_IMAGE_DIR
});

const security = createSecurity({ projectRoot: PROJECT_ROOT });


const db = {
  tasks: [
    { id:'PI-20260626-001', line:'青云线#27-#32', status:'AI_REVIEW', owner:'班组A', risk:'HIGH', slaHours:4, workflowStep:3 },
    { id:'PI-20260626-002', line:'东岭线#11-#16', status:'MATERIAL_QC', owner:'班组B', risk:'MEDIUM', slaHours:24, workflowStep:2 }
  ],
  workflow: ['任务创建','航线规划','素材上传','AI复核','报告门禁','工单派发','现场整改','审计归档'],
  review: {
    taskId:'PI-20260626-001',
    modelOutput:null,
    humanDecision:'PENDING',
    humanLevel:'未定级',
    ruleRisk:{ score:72, level:'高', reasons:['资产服役15年','同部位历史缺陷6次','雷暴区与施工交叉区'] }
  },
  reports: [{ id:'RPT-20260626-001', taskId:'PI-20260626-001', status:'BLOCKED', version:3, gates:{ advice:false, source:true, modelTrace:false, humanReview:false, audit:false }}],
  workorders: [],
  modelTrend: [
    ['风险分类基线',null,70.97,8.33,77], ['区域检测基线',null,0,100,799], ['YOLO11n基线',0,0,100,97], ['启发式回退',null,62.5,9.09,91]
  ],
  edgeNodes: [
    { id:'M350-H30T-01', type:'drone', status:'online', model:'DJI Matrice 350 RTK + Zenmuse H30T', duty:'主网长距离巡检 / 夜间热成像' },
    { id:'M300-H20T-02', type:'drone', status:'online', model:'DJI Matrice 300 RTK + Zenmuse H20T', duty:'存量主力机型 / 精细化杆塔巡检' },
    { id:'M30T-03', type:'drone', status:'online', model:'DJI Matrice 30T', duty:'山区、城市走廊快速巡检' },
    { id:'M3T-04', type:'drone', status:'online', model:'DJI Mavic 3 Thermal', duty:'轻量补飞 / 临时复核' },
    { id:'M4T-05', type:'drone', status:'online', model:'DJI Matrice 4T', duty:'小范围复拍 / 精细点检' },
    { id:'EDGE-GW-01', type:'edge', status:'planned', model:'边缘推理网关', duty:'现场素材预处理与受控模型推理' },
    { id:'EDGE-GW-02', type:'edge', status:'planned', model:'边缘推理网关', duty:'弱网缓存、断点续传与任务同步' }
  ],
  drones: [
    { id:'M350-H30T-01', model:'DJI Matrice 350 RTK + Zenmuse H30T', endurance:55, wind:12, status:'available', cost:420 },
    { id:'M300-H20T-02', model:'DJI Matrice 300 RTK + Zenmuse H20T', endurance:55, wind:12, status:'available', cost:390 },
    { id:'M30T-03', model:'DJI Matrice 30T', endurance:41, wind:12, status:'available', cost:320 },
    { id:'M3T-04', model:'DJI Mavic 3 Thermal', endurance:45, wind:10, status:'available', cost:180 },
    { id:'M4T-05', model:'DJI Matrice 4T', endurance:49, wind:12, status:'available', cost:240 }
  ],
  route: { version:1, weather:{ wind:'5.6m/s 东北风', visibility:'7.8km', rain:'18%', temperature:'28℃' }, noFlyZones:['临时施工吊装区','变电站保护边界'], waypoints:['WP-27','#28','#29','#30A','#31','#32'] },
  materials: [
    { name:'insulator_damage.jpg', waypoint:'WP-31', qc:'passed', sampleKey:'insulator_damage.jpg' },
    { name:'normal_insulator.jpg', waypoint:'WP-31', qc:'passed', sampleKey:'normal_insulator.jpg' },
    { name:'thermal_hotspot.png', waypoint:'WP-31', qc:'pending', sampleKey:'thermal_hotspot.png' }
  ],
  audit: loadJson(AUDIT_FILE, [])
};

function sendJson(res, code, obj){
  if (!res.headersSent) res.writeHead(code, { 'Content-Type':'application/json; charset=utf-8' });
  if (code === 204) return res.end();
  res.end(JSON.stringify(obj, null, 2));
}
function readBody(req, maxBytes = MAX_REQUEST_BODY_BYTES){
  return new Promise((resolve, reject) => {
    let raw = '';
    let received = 0;
    req.on('data', chunk => {
      received += chunk.length;
      if(received > maxBytes) {
        reject(new Error('payload_too_large'));
        req.destroy();
        return;
      }
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(new Error('invalid_json_body')); }
    });
    req.on('error', reject);
  });
}
function text(value, max = 1000){
  return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}
function actorFromReq(req){
  return req?.user ? { id:req.user.id, displayName:req.user.displayName, roleKey:req.user.roleKey, role:req.user.role } : { id:'SYSTEM', displayName:'SYSTEM', roleKey:'system', role:'系统' };
}
function record(action, module, before='-', after='-', reason='api operation', actor=null, request=null){
  const identity = actor && typeof actor === 'object' ? actor : { id:'SYSTEM', displayName:text(actor || 'SYSTEM', 80), roleKey:'system', role:'系统' };
  const previousHash = db.audit[0]?.chainHash || 'GENESIS';
  const ip = request ? security.clientIp(request) : 'internal';
  const row = {
    auditId:`AUD-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    time:new Date().toISOString(), userId:identity.id || 'SYSTEM', operator:text(identity.displayName || 'SYSTEM', 80),
    role:identity.role || identity.roleKey || '系统', roleKey:identity.roleKey || 'system', module:text(module, 80), action:text(action, 120),
    before:text(before, 1000), after:text(after, 1000), reason:text(reason, 2000),
    ipHash:crypto.createHash('sha256').update(String(ip)).digest('hex').slice(0,16),
    locked:/严重|危急|发布|回滚|派发|关闭|删除|降级|规则|模型|推理|权限/.test(action), previousHash
  };
  const secret = process.env.AUDIT_CHAIN_SECRET || 'local-audit-chain-not-for-production';
  row.chainHash = crypto.createHmac('sha256', secret).update(JSON.stringify(row)).digest('hex');
  db.audit.unshift(row);
  saveAudit(db.audit.slice(0, 1000));
  return row;
}
function permissionResult(req, permission){
  const permissions = Array.isArray(permission) ? permission : [permission];
  if (permissions.some((item) => security.hasPermission(req.user, item))) return null;
  return { ok:false, status:403, error:'permission_denied', permission:permissions };
}
function routePermission(method, pathname){
  const exact = {
    'GET /api/meta/quality-model':'dashboard.read', 'GET /api/system/status':'dashboard.read',
    'GET /api/materials':'material.read', 'POST /api/materials/import':'material.upload', 'POST /api/materials/reset-workspace':'material.reset',
    'POST /api/tasks':'task.create', 'GET /api/tasks':'task.read', 'GET /api/workflow':'task.read',
    'POST /api/ai/infer':'ai.infer', 'GET /api/ai/reasoning':'ai.infer', 'POST /api/review/decision':'review.general',
    'POST /api/report/quality-gate':'report.prepare', 'POST /api/report/publish':'report.publish',
    'POST /api/workorders':'workorder.create', 'GET /api/workorders':'workorder.read',
    'GET /api/governance/trend':'dashboard.read', 'GET /api/evaluation':'ai.lifecycle.read', 'GET /api/ai/model-card':'ai.lifecycle.read',
    'GET /api/drones':'route.read', 'GET /api/route/plan':'route.read', 'POST /api/materials/upload':'material.upload',
    'GET /api/dashboard/live':'dashboard.read', 'GET /api/edge/nodes':'edge.manage', 'GET /api/audit':['audit.read','audit.ai','audit.self'], 'POST /api/audit':'audit.event'
  };
  if (exact[`${method} ${pathname}`]) return exact[`${method} ${pathname}`];
  if (method === 'GET' && /^\/api\/materials\/(?:by-sample\/)?[^/]+$/.test(pathname)) return 'material.read';
  if (method === 'POST' && /^\/api\/tasks\/[^/]+\/advance$/.test(pathname)) return 'task.advance';
  if (method === 'POST' && /^\/api\/materials\/.+/.test(pathname)) return 'material.delete';
  if (pathname.startsWith('/api/lifecycle')) {
    if (method === 'GET' && /\/export\//.test(pathname)) return 'ai.export';
    if (method === 'GET') return 'ai.lifecycle.read';
    if (/\/datasets$/.test(pathname)) return 'ai.dataset.write';
    if (/\/annotations/.test(pathname)) return 'ai.annotation.write';
    if (/\/bad-cases/.test(pathname)) return 'ai.badcase.write';
    if (/\/acceptance$/.test(pathname)) return 'ai.model.accept';
    if (/\/promote$/.test(pathname)) return 'ai.model.promote';
    if (/\/integrations/.test(pathname)) return 'ai.integration.test';
    return 'ai.lifecycle.read';
  }
  return null;
}

function serveDataAsset(res, pathname){
  const relative = decodeURIComponent(pathname.replace(/^\/data\//, ''));
  const target = path.resolve(DATA_ASSET_DIR, relative);
  if(!target.startsWith(path.resolve(DATA_ASSET_DIR) + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) return false;
  const ext = path.extname(target).toLowerCase();
  const types = { '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.json':'application/json; charset=utf-8', '.txt':'text/plain; charset=utf-8', '.yaml':'text/yaml; charset=utf-8', '.yml':'text/yaml; charset=utf-8' };
  res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control':'public, max-age=300' });
  fs.createReadStream(target).pipe(res);
  return true;
}


function serveFileFromRoot(res, pathname, prefix, rootDir){
  const relative = decodeURIComponent(pathname.replace(prefix, ''));
  const target = path.resolve(rootDir, relative);
  const allowedRoot = path.resolve(rootDir) + path.sep;
  if(!target.startsWith(allowedRoot) || !fs.existsSync(target) || !fs.statSync(target).isFile()) return false;
  const ext = path.extname(target).toLowerCase();
  const types = { '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.gif':'image/gif' };
  res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control':'public, max-age=300' });
  fs.createReadStream(target).pipe(res);
  return true;
}

function notFound(res){ sendJson(res, 404, { ok:false, error:'not_found' }); }
function requireField(body, fields){ return fields.filter(f => body[f] === undefined || body[f] === null || body[f] === ''); }
function pythonCandidates(){ return [process.env.PYTHON_BIN, process.platform === 'win32' ? 'python' : 'python3', 'python'].filter(Boolean); }
function decodeChildOutput(value){
  if(typeof value === 'string') return value;
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(value || '');
  const utf8 = new TextDecoder('utf-8', { fatal:false }).decode(buffer);
  const utf8Broken = (utf8.match(/�/g) || []).length;
  if(!utf8Broken) return utf8;
  try {
    const gb = new TextDecoder('gb18030', { fatal:false }).decode(buffer);
    const gbBroken = (gb.match(/�/g) || []).length;
    return gbBroken < utf8Broken ? gb : utf8;
  } catch { return utf8; }
}

function writeDataUrlToTemp(dataUrl){
  const match = /^data:image\/(png|jpeg|jpg);base64,([A-Za-z0-9+/=]+)$/i.exec(String(dataUrl || ''));
  if(!match) throw new Error('invalid_image_data_url');
  const ext = match[1].toLowerCase().replace('jpeg','jpg');
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > MAX_UPLOAD_BYTES) throw new Error('image_size_invalid');
  const isPng = buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  const isJpeg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9;
  if ((ext === 'png' && !isPng) || (ext === 'jpg' && !isJpeg)) throw new Error('image_signature_mismatch');
  const temp = path.join(os.tmpdir(), `power-aios-${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`);
  fs.writeFileSync(temp, buffer, { mode:0o600 });
  return temp;
}

function runLocalInference(imagePath, roi){
  return new Promise((resolve, reject) => {
    const candidates = pythonCandidates();
    const args = [INFER_SCRIPT, imagePath];
    if(Array.isArray(roi) && roi.length === 4) args.push('--roi', roi.join(','));
    let index = 0;
    const attempt = (lastError) => {
      if(index >= candidates.length) return reject(lastError || new Error('python_runtime_not_found'));
      const bin = candidates[index++];
      execFile(bin, args, {
        timeout: 20000,
        maxBuffer: 4 * 1024 * 1024,
        encoding: 'buffer',
        windowsHide: true,
        env: { ...process.env, PYTHONIOENCODING:'utf-8', PYTHONUTF8:'1' }
      }, (error, stdout, stderr) => {
        const stdoutText = decodeChildOutput(stdout).trim();
        const stderrText = decodeChildOutput(stderr).trim();
        if(error){
          if(error.code === 'ENOENT') return attempt(error);
          return reject(new Error(stderrText || error.message));
        }
        try {
          const parsed = JSON.parse(stdoutText);
          if(!parsed.ok) return reject(new Error(parsed.error || 'inference_failed'));
          resolve(parsed.inference);
        } catch (parseError) {
          reject(new Error(`inference_json_decode_failed: ${parseError.message}; stdout=${stdoutText.slice(0,240)}`));
        }
      });
    };
    attempt();
  });
}


const lifecycleRuntime = createLifecycleRuntime({
  dataDir: DATA_DIR,
  record,
  pythonCandidates
});

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const { pathname } = url;
  security.applyHeaders(req, res);
  if (!security.isOriginAllowed(req.headers.origin, req.headers.host)) return sendJson(res, 403, { ok:false, error:'origin_not_allowed' });
  if (!security.rateLimit(req, res, pathname === '/api/auth/login' ? 'login' : pathname === '/api/ai/infer' ? 'inference' : 'api', pathname === '/api/auth/login' ? 10 : pathname === '/api/ai/infer' ? 30 : 240, 60 * 1000)) {
    return sendJson(res, 429, { ok:false, error:'rate_limit_exceeded' });
  }
  if(req.method === 'OPTIONS') return sendJson(res, 204, {});

  try {
    if (req.method === 'GET' && pathname === '/api/auth/demo-accounts') {
      return sendJson(res, 200, { ok:true, ...security.demoAccounts() });
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readBody(req, 64 * 1024);
      const result = security.login(req, res, text(body.username, 80), String(body.password || ''));
      if (!result.ok) return sendJson(res, result.status, { ok:false, error:result.error, retryAfter:result.retryAfter });
      const audit = record('用户登录', '身份认证', '-', 'AUTHENTICATED', '密码验证通过并创建短时会话', result.user, req);
      return sendJson(res, 200, { ...result, auditId:audit.auditId });
    }

    if(req.method === 'GET' && pathname.startsWith('/data/')) { if(serveDataAsset(res, pathname)) return; return notFound(res); }
    if(req.method === 'GET' && pathname.startsWith('/system-images/')) { if(serveFileFromRoot(res, pathname, '/system-images/', SYSTEM_IMAGE_DIR)) return; return notFound(res); }
    if(req.method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { ok:true, system:'输电巡检智能运营平台', version:VERSION, status:'healthy', timestamp:new Date().toISOString() });
    }

    const authResult = security.requireAuth(req);
    if (!authResult.ok) return sendJson(res, authResult.status, { ok:false, error:authResult.error });
    const csrfResult = security.requireCsrf(req);
    if (!csrfResult.ok) return sendJson(res, csrfResult.status, { ok:false, error:csrfResult.error });

    if (req.method === 'GET' && pathname === '/api/auth/me') {
      return sendJson(res, 200, { ok:true, user:security.publicUser(req.user), csrfToken:req.session.csrfToken, expiresAt:new Date(req.session.expiresAt).toISOString() });
    }
    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      record('用户退出', '身份认证', 'AUTHENTICATED', 'LOGGED_OUT', '主动结束会话', actorFromReq(req), req);
      security.logout(req, res);
      return sendJson(res, 200, { ok:true });
    }
    if (req.method === 'POST' && pathname === '/api/auth/change-password') {
      const body = await readBody(req, 64 * 1024);
      const result = security.changePassword(req, String(body.currentPassword || ''), String(body.newPassword || ''));
      if (!result.ok) return sendJson(res, result.status, result);
      record('修改登录密码', '身份认证', 'ACTIVE_SESSION', 'SESSIONS_REVOKED', '用户完成密码更新，现有会话全部撤销', actorFromReq(req), req);
      security.logout(req, res);
      return sendJson(res, 200, { ok:true, message:'密码已更新，请重新登录。' });
    }

    if(req.method === 'GET' && pathname.startsWith('/material-files/')) { if(serveFileFromRoot(res, pathname, '/material-files/', materialLibrary.uploadDir)) return; return notFound(res); }

    const requiredPermission = routePermission(req.method, pathname);
    if (requiredPermission) {
      const denied = permissionResult(req, requiredPermission);
      if (denied) {
        record('越权访问阻断', '权限控制', pathname, req.method, `缺少权限：${(denied.permission || []).join(',')}`, actorFromReq(req), req);
        return sendJson(res, denied.status, { ok:false, error:denied.error, required:denied.permission });
      }
    }

    if(req.method === 'GET' && pathname === '/api/materials') {
      const result = materialLibrary.list({
        keyword: url.searchParams.get('keyword') || '',
        sourceType: url.searchParams.get('sourceType') || '',
        modality: url.searchParams.get('modality') || '',
        risk: url.searchParams.get('risk') || '',
        limit: url.searchParams.get('limit') || 60,
        offset: url.searchParams.get('offset') || 0
      });
      return sendJson(res, 200, { ok:true, storageMode:materialLibrary.storageMode, databaseFile:path.relative(PROJECT_ROOT, materialLibrary.dbFile), ...result });
    }
    const materialMatch = pathname.match(/^\/api\/materials\/([^/]+)$/);
    if(req.method === 'GET' && materialMatch){
      const material = materialLibrary.get(decodeURIComponent(materialMatch[1]));
      return material ? sendJson(res, 200, { ok:true, material }) : notFound(res);
    }
    const materialSampleMatch = pathname.match(/^\/api\/materials\/by-sample\/([^/]+)$/);
    if(req.method === 'GET' && materialSampleMatch){
      const material = materialLibrary.getByDatasetSampleId(decodeURIComponent(materialSampleMatch[1]));
      return material ? sendJson(res, 200, { ok:true, material }) : notFound(res);
    }
    if(req.method === 'POST' && pathname === '/api/materials/import') {
      const body = await readBody(req);
      const missing = requireField(body, ['name','imageDataUrl']);
      if(missing.length) return sendJson(res, 400, { ok:false, error:'missing_fields', fields:missing });
      const material = materialLibrary.importDataUrl({ ...body, operator: req.user.displayName });
      const audit = record('导入素材库', '素材管理', '-', material.id, `素材保存到本机素材库；来源=${material.sourceName}`, actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, material, audit });
    }

    if(req.method === 'POST' && pathname === '/api/materials/reset-workspace') {
      const body = await readBody(req);
      const result = materialLibrary.resetWorkspace();
      const audit = record('恢复标准工作区数据', '素材管理', '当前本机库', '标准素材与索引', body.reason || '恢复标准工作区数据', actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, ...result, storageMode:materialLibrary.storageMode, databaseFile:path.relative(PROJECT_ROOT, materialLibrary.dbFile), audit });
    }

    if(req.method === 'GET' && pathname === '/api/system/status') {
      return sendJson(res, 200, {
        ok:true,
        system:'输电巡检智能运营平台',
        version:VERSION,
        inferenceMode:'gridvision_region_with_fallback',
        humanOversight:'模型原始输出、规则风险、人工结论三层分离',
        materialLibrary:{ storageMode:materialLibrary.storageMode, databaseFile:path.relative(PROJECT_ROOT, materialLibrary.dbFile) },
        timestamp:new Date().toISOString()
      });
    }
    if(req.method === 'GET' && pathname === '/api/meta/quality-model') {
      return sendJson(res, 200, { ok:true, productQuality:['functional_suitability','reliability','performance_efficiency','usability','security','compatibility','maintainability','portability'], aiRiskControls:['govern','map','measure','manage'], humanOversight:'AI建议权，人类最终责任' });
    }
    if(req.method === 'POST' && pathname === '/api/tasks') {
      const body = await readBody(req);
      const id = `PI-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${String(db.tasks.length+1).padStart(3,'0')}`;
      const requestedOwner = text(body.owner || req.user.team || '班组A', 80);
      const owner = req.user.roleKey === 'team_lead' ? (req.user.team || requestedOwner) : requestedOwner;
      const task = { id, line: text(body.line || '新建线路', 120), status:'任务创建', owner, drone: text(body.drone || 'M350-H30T-01', 80), risk: body.priority === '紧急' ? 'HIGH' : 'PENDING', slaHours: body.priority === '紧急' ? 4 : 24, workflowStep:0 };
      db.tasks.unshift(task);
      const audit = record('创建巡检任务', '任务工作台', 'none', id, body.reason || '任务创建', actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, task, audit });
    }
    if(req.method === 'GET' && pathname === '/api/tasks') return sendJson(res, 200, { ok:true, tasks:security.visibleTasks(req.user, db.tasks) });
    if(req.method === 'GET' && pathname === '/api/workflow') return sendJson(res, 200, { ok:true, workflow:db.workflow, tasks:security.visibleTasks(req.user, db.tasks) });

    const advanceMatch = pathname.match(/^\/api\/tasks\/([^/]+)\/advance$/);
    if(req.method === 'POST' && advanceMatch){
      const task = db.tasks.find(t => t.id === advanceMatch[1]);
      if(!task) return notFound(res);
      const before = task.workflowStep;
      task.workflowStep = Math.min(db.workflow.length - 1, task.workflowStep + 1);
      task.status = db.workflow[task.workflowStep];
      const audit = record('推进任务状态', '任务状态机', String(before), String(task.workflowStep), 'API推进主链路', actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, task, audit });
    }

    if(req.method === 'POST' && pathname === '/api/ai/infer') {
      const body = await readBody(req);
      let imagePath = '';
      let temporary = false;
      let datasetContext = null;
      if(body.imageDataUrl){ imagePath = writeDataUrlToTemp(body.imageDataUrl); temporary = true; }
      else if(body.materialId){
        const material = materialLibrary.get(String(body.materialId));
        if(!material) return sendJson(res, 404, { ok:false, error:'material_not_found' });
        imagePath = materialLibrary.resolvePath(material);
        if(!imagePath || !fs.existsSync(imagePath)) return sendJson(res, 404, { ok:false, error:'material_asset_not_found' });
        datasetContext = {
          materialId: material.id,
          sampleId: material.sourceDatasetId || material.id,
          datasetVersion: material.sourceType === 'PUBLIC_DATASET' ? 'v2.0.0-public-evidence' : 'local-material-library',
          split: material.split,
          source: material.sourceName,
          license: material.license,
          labelStrength: material.labelStrength,
          riskLabel: material.riskLabel
        };
        materialLibrary.event(material.id, 'RUN_INFERENCE', req.user.displayName, '从系统素材库送入AI复核');
      }
      else if(body.datasetSampleId){
        const sampleId = String(body.datasetSampleId);
        const sample = evidenceManifest.find((row) => row.id === sampleId) || publicManifest.find((row) => row.id === sampleId);
        if(!sample) return sendJson(res, 404, { ok:false, error:'dataset_sample_not_found' });
        imagePath = path.resolve(PROJECT_ROOT, String(sample.imageUrl).replace(/^\/+/, ''));
        const allowedRoots = [PUBLIC_DATASET_DIR, EVIDENCE_DATASET_DIR].map((root) => path.resolve(root) + path.sep);
        if(!allowedRoots.some((root) => imagePath.startsWith(root)) || !fs.existsSync(imagePath)) return sendJson(res, 404, { ok:false, error:'dataset_asset_not_found' });
        datasetContext = {
          sampleId: sample.id, datasetVersion: sample.source ? 'v2.0.0-public-evidence' : 'v1.0.0-public-preview', split: sample.split,
          sourceImageId: sample.sourceImageId, sourceBatch: sample.source || 'validation_batch', authorizationStatus: sample.license ? '已登记' : '待核验', labelStrength: sample.labelStrength || 'strong_box',
          groundTruthObjectCount: sample.objects?.length || 0, groundTruthDefectClasses: sample.defectClasses || [], riskLabel: sample.riskLabel
        };
      }
      else if(body.sampleKey){
        const safeName = path.basename(String(body.sampleKey));
        imagePath = path.join(SYSTEM_IMAGE_DIR, safeName);
        if(!fs.existsSync(imagePath)) return sendJson(res, 404, { ok:false, error:'sample_not_found' });
      } else return sendJson(res, 400, { ok:false, error:'missing_image', message:'请上传图片、选择系统预置样例或验证数据样本' });

      try {
        const inference = await runLocalInference(imagePath, body.roi);
        if(datasetContext) inference.datasetContext = datasetContext;
        db.review.modelOutput = inference;
        const audit = record('执行本地图片推理', 'AI复核', '-', `${inference.prediction} ${inference.confidence}%`, `输入哈希 ${inference.input.sha256.slice(0,12)}；${datasetContext ? `验证样本 ${datasetContext.sampleId}；` : ''}模型原始分数未混入人工或规则`, actorFromReq(req), req);
        return sendJson(res, 200, { ok:true, inference, ruleRisk:db.review.ruleRisk, audit });
      } finally {
        if(temporary) fs.rmSync(imagePath, { force:true });
      }
    }

    if(req.method === 'GET' && pathname === '/api/ai/reasoning') {
      return sendJson(res, 200, {
        ok:true,
        modelOutput:db.review.modelOutput,
        ruleRisk:db.review.ruleRisk,
        humanDecision:{ decision:db.review.humanDecision, level:db.review.humanLevel },
        separationPolicy:'模型置信度仅来自模型；规则风险独立展示；人工定级单独留痕。'
      });
    }

    if(req.method === 'POST' && pathname === '/api/review/decision') {
      const body = await readBody(req);
      const missing = requireField(body, ['decision','reason']);
      if(missing.length) return sendJson(res, 400, { ok:false, error:'missing_fields', message:`缺少必填字段：${missing.join('、')}`, fields:missing });
      const highRiskLevel = ['严重', '危急'].includes(String(body.level || ''));
      if (highRiskLevel && !security.hasPermission(req.user, 'review.high_risk')) {
        record('高风险定级越权阻断', '权限控制', db.review.humanLevel, body.level, '严重或危急缺陷必须由运维主管确认', actorFromReq(req), req);
        return sendJson(res, 403, { ok:false, error:'high_risk_review_requires_manager', message:'严重或危急缺陷必须由运维主管确认。' });
      }
      const annotations = Array.isArray(body.annotations) ? body.annotations : [];
      if(body.decision === 'CONFIRM_DEFECT') {
        if(!annotations.length) return sendJson(res, 400, { ok:false, error:'missing_annotations', message:'至少需要一个已说明的问题框，才能提交正式人工结论' });
        const invalid = annotations.filter((row) => !String(row.issueType || '').trim() || !String(row.location || '').trim() || !String(row.reason || '').trim());
        if(invalid.length) return sendJson(res, 400, { ok:false, error:'incomplete_annotations', message:`仍有${invalid.length}个问题框缺少问题类型、部位或风险原因` });
      }
      const before = `${db.review.humanDecision}/${db.review.humanLevel}`;
      db.review.humanDecision = body.decision;
      db.review.humanLevel = body.level || db.review.humanLevel;
      db.review.annotations = annotations;
      if(body.decision === 'CONFIRM_DEFECT') db.reports[0].gates.humanReview = true;
      if(db.review.modelOutput) db.reports[0].gates.modelTrace = true;
      const annotationSummary = annotations.map((row) => `${row.issueType}@${row.location}`).join('；');
      const audit = record('人工复核决策', 'AI复核', before, `${db.review.humanDecision}/${db.review.humanLevel}`, `${body.reason}${annotationSummary ? `；问题说明：${annotationSummary}` : ''}`, actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, review:db.review, audit });
    }

    if(req.method === 'POST' && pathname === '/api/report/quality-gate') {
      const body = await readBody(req);
      const report = db.reports.find(r => r.id === (body.reportId || 'RPT-20260626-001'));
      if(!report) return notFound(res);
      if(body.fix === true){
        report.gates.advice = true;
        report.gates.source = true;
        report.gates.modelTrace = Boolean(db.review.modelOutput);
        record('修复报告门禁', '报告质量门禁', 'blocked', 'ready', body.reason || '补全处置建议、来源与模型追踪', actorFromReq(req), req);
      }
      const pass = Object.values(report.gates).every(Boolean);
      report.status = pass ? 'READY_TO_PUBLISH' : 'BLOCKED';
      return sendJson(res, pass ? 200 : 409, { ok:pass, report, message:pass ? '质量门禁通过' : '质量门禁未通过，禁止发布' });
    }

    if(req.method === 'POST' && pathname === '/api/report/publish') {
      const body = await readBody(req);
      const report = db.reports.find(r => r.id === (body.reportId || 'RPT-20260626-001'));
      if(!report) return notFound(res);
      const missing = requireField(body, ['reason']);
      if(missing.length) return sendJson(res, 400, { ok:false, error:'missing_reason_for_audit' });
      report.gates.audit = true;
      const pass = Object.values(report.gates).every(Boolean);
      if(!pass) return sendJson(res, 409, { ok:false, message:'质量门禁未通过，禁止发布', report });
      report.status = 'PUBLISHED';
      report.version += 1;
      const audit = record('发布正式报告', '巡检报告', 'READY_TO_PUBLISH', 'PUBLISHED', body.reason, actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, report, audit });
    }

    if(req.method === 'POST' && pathname === '/api/workorders') {
      const body = await readBody(req);
      const missing = requireField(body, ['taskId','reason']);
      if(missing.length) return sendJson(res, 400, { ok:false, error:'missing_fields', fields:missing });
      if(db.review.humanDecision !== 'CONFIRM_DEFECT') return sendJson(res, 409, { ok:false, message:'缺陷未经人工确认，禁止派单' });
      if (['严重', '危急'].includes(db.review.humanLevel) && !security.hasPermission(req.user, 'review.high_risk')) {
        return sendJson(res, 403, { ok:false, error:'high_risk_workorder_requires_manager', message:'严重或危急缺陷工单必须由运维主管派发。' });
      }
      const order = { id:`WO-${Date.now()}`, taskId:body.taskId, severity:db.review.humanLevel, status:'DISPATCHED', assignee:body.assignee || '现场班组', createdAt:new Date().toISOString() };
      db.workorders.unshift(order);
      const audit = record('派发工单', '移动工单', 'none', order.id, body.reason, actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, order, audit });
    }

    if(req.method === 'GET' && pathname === '/api/workorders') return sendJson(res, 200, { ok:true, workorders:db.workorders });
    if(req.method === 'GET' && pathname === '/api/governance/trend') return sendJson(res, 200, { ok:true, versions:db.modelTrend });
    if(req.method === 'GET' && pathname === '/api/evaluation') return sendJson(res, 200, { ok:true, evaluation:loadJson(EVALUATION_FILE, null) });
    if(req.method === 'GET' && pathname === '/api/ai/model-card') {
      return sendJson(res, 200, {
        ok:true,
        model:'CV-Heuristic Fallback',
        version:'1.0.0',
        provider:'opencv_sklearn_local',
        production:false,
        scope:'绝缘子区域候选识别、人工复核与业务门禁',
        limitations:['当前强标注样本规模有限','跨线路与现场数据覆盖不足','模型结果必须经过人工复核'],
        thresholds:{ review:0.45, highRisk:0.82 },
        governance:['输入哈希','原始分数独立','人工结论分离','困难样本回流','模型版本与验收门禁']
      });
    }
    if(req.method === 'GET' && pathname === '/api/drones') return sendJson(res, 200, { ok:true, drones:db.drones });
    if(req.method === 'GET' && pathname === '/api/route/plan') return sendJson(res, 200, { ok:true, route:db.route });
    if(req.method === 'POST' && pathname === '/api/materials/upload') {
      const body = await readBody(req);
      const rows = Array.isArray(body.files) ? body.files : [{ name: body.name || 'inspection_upload.jpg', waypoint: body.waypoint || 'WP-31', qc:'pending' }];
      db.materials.unshift(...rows);
      const audit = record('上传巡检素材', '素材管理', 'none', `${rows.length} files`, body.reason || '素材上传', actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, materials:db.materials, audit });
    }
    const deleteMaterialMatch = pathname.match(/^\/api\/materials\/(.+)$/);
    if(req.method === 'POST' && deleteMaterialMatch) {
      const name = decodeURIComponent(deleteMaterialMatch[1]);
      const before = db.materials.length;
      db.materials = db.materials.filter(m => m.name !== name || m.qc === 'passed');
      const audit = record('删除异常素材记录', '素材管理', name, `remaining:${db.materials.length}`, '未进入证据链的异常素材清理', actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, deleted: before !== db.materials.length, materials:db.materials, audit });
    }

    if(req.method === 'GET' && pathname === '/api/dashboard/live') {
      return sendJson(res, 200, { ok:true, dashboard:{ sorties:7, materialCount:db.materials.length, estimatedCost:2860 + db.materials.length * 18, manualReviewMinutes:42, reflightRisk:db.materials.filter(m=>m.qc==='rework').length }});
    }
    if(req.method === 'GET' && pathname === '/api/edge/nodes') return sendJson(res, 200, { ok:true, nodes:db.edgeNodes });
    if(req.method === 'GET' && pathname === '/api/audit') return sendJson(res, 200, { ok:true, audit:security.maskAudit(req.user, db.audit) });
    if(req.method === 'POST' && pathname === '/api/audit') {
      const body = await readBody(req);
      const audit = record(text(body.action || '界面操作', 120), text(body.module || '前端交互', 80), text(body.before || '-', 500), text(body.after || '-', 500), text(body.reason || '用户界面操作', 1000), actorFromReq(req), req);
      return sendJson(res, 200, { ok:true, audit });
    }

    if (pathname.startsWith('/api/lifecycle')) {
      await lifecycleRuntime.handle(req, res, pathname, { readBody, sendJson, notFound, actor:actorFromReq(req), request:req });
      return;
    }
    notFound(res);
  } catch (error) {
    const status = error.message === 'payload_too_large' ? 413 : 500;
    sendJson(res, status, { ok:false, error:error.message || 'internal_error' });
  }
});

server.listen(PORT, () => console.log(`Inspection Platform API v${VERSION} running at http://localhost:${PORT}`));

let shuttingDown = false;
function shutdown(){
  if(shuttingDown) return;
  shuttingDown = true;
  server.close(() => {
    try { materialLibrary.close(); } catch {}
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
