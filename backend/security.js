const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROLE_LABELS = {
  inspector: '一线巡检员',
  team_lead: '班组长',
  operations_manager: '运维主管',
  ai_admin: 'AI管理员',
  auditor: '安全审计员'
};

const ROLE_PERMISSIONS = {
  inspector: new Set([
    'task.read', 'task.advance', 'route.read', 'material.read', 'material.upload',
    'workorder.read', 'workorder.update', 'dashboard.read', 'asset.read', 'knowledge.read', 'audit.event'
  ]),
  team_lead: new Set([
    'task.read', 'task.create', 'task.advance', 'route.read', 'route.edit',
    'material.read', 'material.upload', 'material.delete', 'ai.infer', 'review.general',
    'report.read', 'report.prepare', 'workorder.read', 'workorder.create', 'workorder.update',
    'dashboard.read', 'asset.read', 'alert.read', 'alert.update', 'knowledge.read', 'audit.self', 'audit.event'
  ]),
  operations_manager: new Set([
    'task.read', 'task.create', 'task.advance', 'route.read', 'route.edit',
    'material.read', 'material.upload', 'material.delete', 'material.reset', 'ai.infer',
    'review.general', 'review.high_risk', 'report.read', 'report.prepare', 'report.publish',
    'workorder.read', 'workorder.create', 'workorder.update', 'workorder.close',
    'dashboard.read', 'asset.read', 'alert.read', 'alert.update', 'rule.approve',
    'knowledge.read', 'audit.read', 'permission.approve', 'export.business', 'audit.event'
  ]),
  ai_admin: new Set([
    'dashboard.read', 'material.read', 'ai.infer', 'ai.lifecycle.read', 'ai.dataset.write',
    'ai.annotation.write', 'ai.badcase.write', 'ai.model.accept', 'ai.model.promote',
    'ai.integration.test', 'ai.export', 'rule.write', 'governance.write', 'edge.manage',
    'knowledge.read', 'audit.ai', 'audit.event'
  ]),
  auditor: new Set([
    'dashboard.read', 'audit.read', 'permission.read', 'report.read', 'export.audit', 'audit.event'
  ])
};

const PAGE_ACCESS = {
  inspector: ['overview', 'tasks', 'route', 'material', 'mobile', 'knowledge'],
  team_lead: ['overview', 'tasks', 'route', 'material', 'review', 'report', 'mobile', 'knowledge', 'assets', 'alerts'],
  operations_manager: ['overview', 'tasks', 'route', 'material', 'review', 'report', 'mobile', 'rules', 'knowledge', 'assets', 'alerts', 'audit', 'cockpit', 'reports'],
  ai_admin: ['overview', 'material', 'review', 'aicenter', 'rules', 'governance', 'knowledge', 'audit', 'console', 'edge', 'fallback'],
  auditor: ['overview', 'audit', 'reports']
};

function parseEnvFile(file) {
  if (!fs.existsSync(file)) return;
  const rows = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const row of rows) {
    const line = row.trim();
    if (!line || line.startsWith('#')) continue;
    const index = line.indexOf('=');
    if (index <= 0) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex'), iterations = 210000) {
  const hash = crypto.pbkdf2Sync(String(password), salt, iterations, 32, 'sha256').toString('hex');
  return { algorithm: 'pbkdf2-sha256', iterations, salt, hash };
}

function verifyPassword(password, passwordRecord = {}) {
  if (passwordRecord.algorithm !== 'pbkdf2-sha256') return false;
  const expected = Buffer.from(String(passwordRecord.hash || ''), 'hex');
  if (!expected.length) return false;
  const actual = crypto.pbkdf2Sync(String(password), String(passwordRecord.salt || ''), Number(passwordRecord.iterations || 210000), expected.length, 'sha256');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function safeJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function saveJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.renameSync(temp, file);
}

function clientIp(req) {
  const trustProxy = process.env.TRUST_PROXY === '1';
  if (trustProxy) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket?.remoteAddress || 'unknown';
}

function parseCookies(header = '') {
  return String(header).split(';').reduce((acc, item) => {
    const index = item.indexOf('=');
    if (index > 0) acc[item.slice(0, index).trim()] = decodeURIComponent(item.slice(index + 1).trim());
    return acc;
  }, {});
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    roleKey: user.roleKey,
    role: ROLE_LABELS[user.roleKey] || user.roleKey,
    team: user.team || '',
    region: user.region || '',
    dataScope: user.dataScope || '',
    pages: PAGE_ACCESS[user.roleKey] || [],
    permissions: [...(ROLE_PERMISSIONS[user.roleKey] || [])]
  };
}

function createSecurity({ projectRoot }) {
  parseEnvFile(path.join(projectRoot, '.env'));
  const usersFile = path.resolve(projectRoot, process.env.AUTH_USERS_FILE || 'backend/data/auth-users.json');
  const demoConfig = safeJson(path.join(projectRoot, 'config', 'demo-accounts.json'), { mode: 'private', accounts: [] });
  const storedUsers = safeJson(usersFile, []);
  const users = demoConfig.mode === 'public-demo'
    ? (demoConfig.accounts || []).map((account) => ({
        ...account,
        active: true,
        password: hashPassword(String(demoConfig.commonPassword || '')),
        createdAt: new Date().toISOString(),
        mustChangePassword: false,
        credentialProfile: 'public-demo'
      }))
    : storedUsers;
  if (!Array.isArray(users) || !users.length) {
    throw new Error('security_users_missing: run node scripts/bootstrap-security.mjs before starting the API');
  }
  if (demoConfig.mode === 'public-demo') saveJsonAtomic(usersFile, users);

  const sessionTtlMs = Math.max(5, Number(process.env.AUTH_SESSION_MINUTES || 30)) * 60 * 1000;
  const cookieSecure = process.env.COOKIE_SECURE === '1';
  const allowedOrigins = new Set(String(process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((x) => x.trim()).filter(Boolean));
  const sessions = new Map();
  const loginAttempts = new Map();
  const requestBuckets = new Map();

  function cleanup() {
    const now = Date.now();
    for (const [token, session] of sessions) if (session.expiresAt <= now) sessions.delete(token);
    for (const [key, value] of loginAttempts) if (value.resetAt <= now && value.lockUntil <= now) loginAttempts.delete(key);
    for (const [key, value] of requestBuckets) if (value.resetAt <= now) requestBuckets.delete(key);
  }

  function rateLimit(req, res, key, limit, windowMs) {
    cleanup();
    const bucketKey = `${key}:${clientIp(req)}`;
    const now = Date.now();
    let bucket = requestBuckets.get(bucketKey);
    if (!bucket || bucket.resetAt <= now) bucket = { count: 0, resetAt: now + windowMs };
    bucket.count += 1;
    requestBuckets.set(bucketKey, bucket);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limit - bucket.count)));
    if (bucket.count > limit) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return false;
    }
    return true;
  }

  function applyHeaders(req, res) {
    const origin = String(req.headers.origin || '');
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    }
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('Cache-Control', 'no-store');
  }

  function sessionFromRequest(req) {
    cleanup();
    const cookies = parseCookies(req.headers.cookie || '');
    const token = cookies.transmission_session;
    if (!token) return null;
    const session = sessions.get(token);
    if (!session || session.expiresAt <= Date.now()) {
      if (token) sessions.delete(token);
      return null;
    }
    const user = users.find((item) => item.id === session.userId && item.active !== false);
    if (!user) return null;
    return { token, session, user };
  }

  function setSessionCookie(res, token, maxAgeSeconds) {
    const attrs = [
      `transmission_session=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Strict',
      `Max-Age=${Math.max(0, maxAgeSeconds)}`
    ];
    if (cookieSecure) attrs.push('Secure');
    res.setHeader('Set-Cookie', attrs.join('; '));
  }

  function login(req, res, username, password) {
    const ip = clientIp(req);
    const key = `${ip}:${String(username).toLowerCase()}`;
    const now = Date.now();
    const attempt = loginAttempts.get(key) || { count: 0, resetAt: now + 10 * 60 * 1000, lockUntil: 0 };
    if (attempt.lockUntil > now) return { ok: false, status: 429, error: 'account_temporarily_locked', retryAfter: Math.ceil((attempt.lockUntil - now) / 1000) };
    const user = users.find((item) => item.username.toLowerCase() === String(username).trim().toLowerCase() && item.active !== false);
    const valid = user && verifyPassword(password, user.password);
    if (!valid) {
      attempt.count += 1;
      if (demoConfig.mode !== 'public-demo' && attempt.count >= 5) attempt.lockUntil = now + 15 * 60 * 1000;
      loginAttempts.set(key, attempt);
      return { ok: false, status: 401, error: 'invalid_credentials' };
    }
    loginAttempts.delete(key);
    const token = crypto.randomBytes(32).toString('base64url');
    const csrfToken = crypto.randomBytes(24).toString('base64url');
    const session = { userId: user.id, csrfToken, createdAt: now, expiresAt: now + sessionTtlMs, ipHash: crypto.createHash('sha256').update(ip).digest('hex').slice(0, 16) };
    sessions.set(token, session);
    setSessionCookie(res, token, Math.floor(sessionTtlMs / 1000));
    return { ok: true, user: publicUser(user), csrfToken, expiresAt: new Date(session.expiresAt).toISOString() };
  }

  function logout(req, res) {
    const auth = sessionFromRequest(req);
    if (auth) sessions.delete(auth.token);
    setSessionCookie(res, '', 0);
  }

  function requireAuth(req) {
    const auth = sessionFromRequest(req);
    if (!auth) return { ok: false, status: 401, error: 'authentication_required' };
    req.user = auth.user;
    req.session = auth.session;
    req.sessionToken = auth.token;
    return { ok: true, auth };
  }

  function requireCsrf(req) {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return { ok: true };
    const provided = String(req.headers['x-csrf-token'] || '');
    if (!req.session || !provided || provided.length !== req.session.csrfToken.length) return { ok: false, status: 403, error: 'csrf_validation_failed' };
    const valid = crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(req.session.csrfToken));
    return valid ? { ok: true } : { ok: false, status: 403, error: 'csrf_validation_failed' };
  }

  function hasPermission(user, permission) {
    return Boolean(user && ROLE_PERMISSIONS[user.roleKey]?.has(permission));
  }

  function requirePermission(req, permission) {
    if (!hasPermission(req.user, permission)) return { ok: false, status: 403, error: 'permission_denied', permission };
    return { ok: true };
  }

  function changePassword(req, currentPassword, newPassword) {
    if (demoConfig.mode === 'public-demo') return { ok: false, status: 403, error: 'demo_credentials_immutable', message: '公开体验账号使用固定凭据，不能修改密码。' };
    const user = users.find((item) => item.id === req.user?.id);
    if (!user || !verifyPassword(currentPassword, user.password)) return { ok: false, status: 400, error: 'current_password_invalid' };
    const value = String(newPassword || '');
    if (value.length < 12 || !/[A-Z]/.test(value) || !/[a-z]/.test(value) || !/\d/.test(value) || !/[^A-Za-z0-9]/.test(value)) {
      return { ok: false, status: 400, error: 'weak_password', message: '密码至少12位，且包含大小写字母、数字和特殊字符。' };
    }
    user.password = hashPassword(value);
    user.passwordChangedAt = new Date().toISOString();
    saveJsonAtomic(usersFile, users);
    for (const [token, session] of sessions) if (session.userId === user.id) sessions.delete(token);
    return { ok: true };
  }

  function visibleTasks(user, tasks) {
    if (!user) return [];
    if (['operations_manager', 'auditor'].includes(user.roleKey)) return tasks;
    if (user.roleKey === 'ai_admin') return tasks.map((task) => ({ id: task.id, line: task.line, status: task.status, risk: task.risk, workflowStep: task.workflowStep }));
    if (user.roleKey === 'team_lead') return tasks.filter((task) => !user.team || task.owner === user.team);
    return tasks.filter((task) => !user.team || task.owner === user.team).map((task) => ({ ...task, owner: user.team }));
  }

  function maskAudit(user, rows) {
    if (['auditor', 'operations_manager'].includes(user?.roleKey)) return rows;
    if (user?.roleKey === 'ai_admin') return rows.filter((row) => ['AI工程中心', 'AI复核', '模型治理', '规则策略中心'].includes(row.module));
    return rows.filter((row) => row.userId === user?.id || row.operator === user?.displayName).map((row) => ({ ...row, ip: '***', ipHash: row.ipHash ? `${row.ipHash.slice(0, 6)}…` : '' }));
  }

  function isOriginAllowed(origin, requestHost = '') {
    if (!origin || allowedOrigins.has(String(origin))) return true;
    try { return new URL(String(origin)).host === String(requestHost); } catch { return false; }
  }

  return {
    ROLE_LABELS,
    PAGE_ACCESS,
    usersFile,
    users,
    applyHeaders,
    isOriginAllowed,
    rateLimit,
    login,
    logout,
    requireAuth,
    requireCsrf,
    requirePermission,
    hasPermission,
    publicUser,
    changePassword,
    visibleTasks,
    maskAudit,
    clientIp,
    demoAccounts: () => ({
      mode: demoConfig.mode,
      commonPassword: demoConfig.commonPassword || '',
      accounts: (demoConfig.accounts || []).map((item) => ({ username: item.username, displayName: item.displayName, roleKey: item.roleKey, role: ROLE_LABELS[item.roleKey] || item.roleKey }))
    })
  };
}

module.exports = { createSecurity, hashPassword, verifyPassword, ROLE_LABELS, ROLE_PERMISSIONS, PAGE_ACCESS, parseEnvFile };
