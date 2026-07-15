const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let DatabaseSync = null;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch {
  DatabaseSync = null;
}

function safeJson(value, fallback = null) {
  try { return JSON.parse(value); } catch { return fallback; }
}
function sha256(buffer) { return crypto.createHash('sha256').update(buffer).digest('hex'); }
function nowIso() { return new Date().toISOString(); }
function cleanText(value, max = 180) { return String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max); }
function validImageSignature(buffer, ext) {
  const png = buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));
  const jpeg = buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9;
  const webp = buffer.length > 12 && buffer.subarray(0,4).toString('ascii') === 'RIFF' && buffer.subarray(8,12).toString('ascii') === 'WEBP';
  return (ext === 'png' && png) || (ext === 'jpg' && jpeg) || (ext === 'webp' && webp);
}

function createMaterialLibrary({ projectRoot, evidenceManifest = [], publicManifest = [], systemImageDir }) {
  const maxUploadBytes = Math.max(64 * 1024, Number(process.env.MAX_UPLOAD_BYTES || 12 * 1024 * 1024));
  const appDataDir = path.join(projectRoot, 'app-data');
  const uploadDir = path.join(appDataDir, 'materials', 'uploads');
  const dbFile = path.join(appDataDir, 'power-inspection.db');
  const fallbackFile = path.join(appDataDir, 'materials.json');
  fs.mkdirSync(uploadDir, { recursive: true });

  let db = null;
  if (DatabaseSync) {
    db = new DatabaseSync(dbFile);
    db.exec(`
      PRAGMA journal_mode = DELETE;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS materials (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        image_url TEXT NOT NULL,
        local_path TEXT,
        source_type TEXT NOT NULL,
        source_name TEXT NOT NULL,
        source_dataset_id TEXT,
        source_page TEXT,
        license TEXT,
        split_name TEXT,
        label_strength TEXT,
        modality TEXT NOT NULL DEFAULT '可见光',
        risk_label INTEGER,
        has_defect INTEGER,
        width INTEGER,
        height INTEGER,
        sha256 TEXT,
        task_id TEXT,
        waypoint TEXT,
        qc_status TEXT NOT NULL DEFAULT '已入库',
        lifecycle_status TEXT NOT NULL DEFAULT '可复核',
        review_status TEXT,
        is_featured INTEGER NOT NULL DEFAULT 0,
        metadata_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_materials_source ON materials(source_type, source_dataset_id);
      CREATE INDEX IF NOT EXISTS idx_materials_task ON materials(task_id, waypoint);
      CREATE INDEX IF NOT EXISTS idx_materials_risk ON materials(risk_label, has_defect);
      CREATE TABLE IF NOT EXISTS material_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        material_id TEXT NOT NULL,
        action TEXT NOT NULL,
        operator TEXT,
        detail TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY(material_id) REFERENCES materials(id)
      );
    `);
    const columns = db.prepare('PRAGMA table_info(materials)').all().map((row) => row.name);
    if (!columns.includes('is_featured')) db.exec('ALTER TABLE materials ADD COLUMN is_featured INTEGER NOT NULL DEFAULT 0;');
  }

  const fallbackRows = () => {
    try { return JSON.parse(fs.readFileSync(fallbackFile, 'utf8')); } catch { return []; }
  };
  const writeFallback = (rows) => fs.writeFileSync(fallbackFile, JSON.stringify(rows, null, 2));

  function upsert(row) {
    const normalized = {
      id: String(row.id),
      name: String(row.name || `${row.id}.jpg`),
      imageUrl: String(row.imageUrl),
      localPath: row.localPath ? String(row.localPath) : '',
      sourceType: String(row.sourceType || 'SYSTEM_DATASET'),
      sourceName: String(row.sourceName || '系统内置素材'),
      sourceDatasetId: row.sourceDatasetId ? String(row.sourceDatasetId) : '',
      sourcePage: row.sourcePage ? String(row.sourcePage) : '',
      license: row.license ? String(row.license) : '',
      split: row.split ? String(row.split) : '',
      labelStrength: row.labelStrength ? String(row.labelStrength) : '',
      modality: String(row.modality || '可见光'),
      riskLabel: row.riskLabel === null || row.riskLabel === undefined ? null : Number(row.riskLabel),
      hasDefect: row.hasDefect === null || row.hasDefect === undefined ? null : Boolean(row.hasDefect),
      width: Number(row.width || 0),
      height: Number(row.height || 0),
      sha256: row.sha256 ? String(row.sha256) : '',
      taskId: row.taskId ? String(row.taskId) : '',
      waypoint: row.waypoint ? String(row.waypoint) : '',
      qcStatus: String(row.qcStatus || '已入库'),
      lifecycleStatus: String(row.lifecycleStatus || '可复核'),
      reviewStatus: row.reviewStatus ? String(row.reviewStatus) : '',
      isFeatured: Boolean(row.isFeatured),
      metadata: row.metadata || {},
      createdAt: row.createdAt || nowIso(),
      updatedAt: nowIso()
    };

    if (db) {
      db.prepare(`
        INSERT INTO materials (
          id,name,image_url,local_path,source_type,source_name,source_dataset_id,source_page,license,
          split_name,label_strength,modality,risk_label,has_defect,width,height,sha256,task_id,waypoint,
          qc_status,lifecycle_status,review_status,is_featured,metadata_json,created_at,updated_at
        ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,image_url=excluded.image_url,local_path=excluded.local_path,
          source_type=excluded.source_type,source_name=excluded.source_name,source_dataset_id=excluded.source_dataset_id,
          source_page=excluded.source_page,license=excluded.license,split_name=excluded.split_name,
          label_strength=excluded.label_strength,modality=excluded.modality,risk_label=excluded.risk_label,
          has_defect=excluded.has_defect,width=excluded.width,height=excluded.height,sha256=excluded.sha256,
          task_id=excluded.task_id,waypoint=excluded.waypoint,qc_status=excluded.qc_status,
          lifecycle_status=excluded.lifecycle_status,review_status=excluded.review_status,is_featured=excluded.is_featured,
          metadata_json=excluded.metadata_json,updated_at=excluded.updated_at
      `).run(
        normalized.id, normalized.name, normalized.imageUrl, normalized.localPath, normalized.sourceType,
        normalized.sourceName, normalized.sourceDatasetId, normalized.sourcePage, normalized.license,
        normalized.split, normalized.labelStrength, normalized.modality, normalized.riskLabel,
        normalized.hasDefect === null ? null : Number(normalized.hasDefect), normalized.width, normalized.height,
        normalized.sha256, normalized.taskId, normalized.waypoint, normalized.qcStatus,
        normalized.lifecycleStatus, normalized.reviewStatus, Number(normalized.isFeatured),
        JSON.stringify(normalized.metadata), normalized.createdAt, normalized.updatedAt
      );
    } else {
      const rows = fallbackRows();
      const index = rows.findIndex((item) => item.id === normalized.id);
      if (index >= 0) rows[index] = normalized; else rows.push(normalized);
      writeFallback(rows);
    }
    return normalized;
  }

  function rowToMaterial(row) {
    if (!row) return null;
    if (!db) return row;
    return {
      id: row.id,
      name: row.name,
      imageUrl: row.image_url,
      sourceType: row.source_type,
      sourceName: row.source_name,
      sourceDatasetId: row.source_dataset_id || '',
      sourcePage: row.source_page || '',
      license: row.license || '',
      split: row.split_name || '',
      labelStrength: row.label_strength || '',
      modality: row.modality,
      riskLabel: row.risk_label,
      hasDefect: row.has_defect === null ? null : Boolean(row.has_defect),
      width: row.width || 0,
      height: row.height || 0,
      sha256: row.sha256 || '',
      taskId: row.task_id || '',
      waypoint: row.waypoint || '',
      qcStatus: row.qc_status,
      lifecycleStatus: row.lifecycle_status,
      reviewStatus: row.review_status || '',
      isFeatured: Boolean(row.is_featured),
      metadata: safeJson(row.metadata_json, {}),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  function list({ keyword = '', sourceType = '', modality = '', risk = '', limit = 60, offset = 0 } = {}) {
    const maxLimit = Math.min(200, Math.max(1, Number(limit || 60)));
    const skip = Math.max(0, Number(offset || 0));
    if (!db) {
      let rows = fallbackRows();
      const kw = String(keyword).toLowerCase();
      if (kw) rows = rows.filter((item) => [item.id, item.name, item.sourceName, item.sourceDatasetId].some((v) => String(v || '').toLowerCase().includes(kw)));
      if (sourceType) rows = rows.filter((item) => item.sourceType === sourceType);
      if (modality) rows = rows.filter((item) => item.modality === modality);
      if (risk === 'RISK') rows = rows.filter((item) => item.riskLabel === 1 || item.hasDefect === true);
      if (risk === 'NORMAL') rows = rows.filter((item) => item.riskLabel === 0 || item.hasDefect === false);
      return { total: rows.length, materials: rows.slice(skip, skip + maxLimit) };
    }

    const where = [];
    const params = [];
    if (keyword) {
      where.push('(LOWER(id) LIKE ? OR LOWER(name) LIKE ? OR LOWER(source_name) LIKE ? OR LOWER(source_dataset_id) LIKE ?)');
      const kw = `%${String(keyword).toLowerCase()}%`;
      params.push(kw, kw, kw, kw);
    }
    if (sourceType) { where.push('source_type = ?'); params.push(sourceType); }
    if (modality) { where.push('modality = ?'); params.push(modality); }
    if (risk === 'RISK') where.push('(risk_label = 1 OR has_defect = 1)');
    if (risk === 'NORMAL') where.push('(risk_label = 0 OR has_defect = 0)');
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS count FROM materials ${clause}`).get(...params).count;
    const rows = db.prepare(`SELECT * FROM materials ${clause} ORDER BY is_featured DESC, source_type, id LIMIT ? OFFSET ?`).all(...params, maxLimit, skip);
    return { total, materials: rows.map(rowToMaterial) };
  }

  function get(id) {
    if (!db) return fallbackRows().find((item) => item.id === id) || null;
    return rowToMaterial(db.prepare('SELECT * FROM materials WHERE id = ?').get(String(id)));
  }

  function getByDatasetSampleId(sampleId) {
    if (!db) return fallbackRows().find((item) => item.sourceDatasetId === sampleId) || null;
    return rowToMaterial(db.prepare('SELECT * FROM materials WHERE source_dataset_id = ? ORDER BY is_featured DESC LIMIT 1').get(String(sampleId)));
  }

  function resolvePath(material) {
    if (!material) return '';
    if (material.imageUrl.startsWith('/data/')) return path.resolve(projectRoot, material.imageUrl.replace(/^\/+/, ''));
    if (material.imageUrl.startsWith('/system-images/')) return path.join(systemImageDir, path.basename(material.imageUrl));
    if (material.imageUrl.startsWith('/material-files/')) return path.join(uploadDir, path.basename(material.imageUrl));
    if (material.localPath) return path.resolve(projectRoot, material.localPath);
    return '';
  }

  function importDataUrl({ name, imageDataUrl, taskId = '', waypoint = '', operator = 'USER', modality = '可见光' }) {
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(String(imageDataUrl || ''));
    if (!match) throw new Error('invalid_image_data_url');
    const ext = match[1].toLowerCase().replace('jpeg', 'jpg');
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > maxUploadBytes) throw new Error('image_size_invalid');
    if (!validImageSignature(buffer, ext)) throw new Error('image_signature_mismatch');
    const digest = sha256(buffer);
    const id = `UP-${digest.slice(0, 12)}`;
    const filename = `${id}.${ext}`;
    const filePath = path.join(uploadDir, filename);
    if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, buffer);
    const material = upsert({
      id,
      name: cleanText(name || filename, 180),
      imageUrl: `/material-files/${filename}`,
      localPath: path.relative(projectRoot, filePath),
      sourceType: 'LOCAL_UPLOAD',
      sourceName: '本机导入素材',
      sourceDatasetId: '',
      license: '用户自有/需自行确认',
      labelStrength: 'unlabeled',
      modality: String(modality || '可见光'),
      sha256: digest,
      taskId: cleanText(taskId, 80),
      waypoint: cleanText(waypoint, 80),
      qcStatus: '待质检',
      lifecycleStatus: '已入库',
      reviewStatus: 'PENDING',
      metadata: { importedBy: cleanText(operator, 80), declaredModality: cleanText(modality || '可见光', 40) }
    });
    event(material.id, 'IMPORT_LOCAL_FILE', operator, `保存到 ${path.relative(projectRoot, filePath)}`);
    return material;
  }

  function event(materialId, action, operator = 'SYSTEM', detail = '') {
    if (db) db.prepare('INSERT INTO material_events(material_id,action,operator,detail,created_at) VALUES(?,?,?,?,?)').run(materialId, action, operator, detail, nowIso());
  }

  function seed() {
    const featuredRows = [
      ['SYS-VISIBLE-001', 'insulator_damage.jpg', '可见光异常样例', 1],
      ['SYS-NORMAL-001', 'normal_insulator.jpg', '正常对照样例', 0],
      ['SYS-THERMAL-001', 'thermal_hotspot.png', '红外热斑样例', 1],
      ['SYS-LOWLIGHT-001', 'lowlight_sample.jpg', '低光局限样例', null]
    ];
    for (const [id, filename, name, riskLabel] of featuredRows) {
      const filePath = path.join(systemImageDir, filename);
      const buffer = fs.existsSync(filePath) ? fs.readFileSync(filePath) : Buffer.from('');
      upsert({
        id,
        name,
        imageUrl: `/system-images/${filename}`,
        localPath: path.relative(projectRoot, filePath),
        sourceType: 'SYSTEM_ASSET',
        sourceName: '系统基准素材',
        sourceDatasetId: filename,
        license: '内部运行资产',
        labelStrength: 'system_reference',
        modality: filename.includes('thermal') ? '红外' : '可见光',
        riskLabel,
        hasDefect: riskLabel === null ? null : riskLabel === 1,
        sha256: buffer.length ? sha256(buffer) : '',
        qcStatus: '已通过',
        lifecycleStatus: '可复核',
        reviewStatus: 'VERIFIED',
        isFeatured: true
      });
    }

    for (const sample of evidenceManifest) {
      upsert({
        id: `EVID-${sample.id}`,
        name: `${sample.id}.jpg`,
        imageUrl: sample.imageUrl,
        sourceType: 'PUBLIC_DATASET',
        sourceName: '验证数据资产',
        sourceDatasetId: sample.id,
        sourcePage: sample.sourcePage || '',
        license: sample.license || '需核验',
        split: sample.split || '',
        labelStrength: sample.labelStrength || '',
        modality: '可见光',
        riskLabel: sample.riskLabel,
        hasDefect: sample.hasDefect,
        width: sample.width,
        height: sample.height,
        sha256: sample.sha256,
        qcStatus: '已通过',
        lifecycleStatus: '可复核',
        reviewStatus: sample.reviewStatus || '',
        isFeatured: ['strong_dn_000', 'strong_dn_003', 'strong_dn_005', 'epri_00', 'broken_00', 'mpid_00'].includes(sample.id),
        metadata: { objects: sample.objects || [], businessLabels: sample.businessLabels || {}, parentId: sample.parentId || null }
      });
    }

  }

  function resetWorkspace() {
    if (db) {
      db.exec('DELETE FROM material_events; DELETE FROM materials;');
    } else {
      writeFallback([]);
    }
    for (const name of fs.readdirSync(uploadDir)) {
      const target = path.join(uploadDir, name);
      if (fs.statSync(target).isFile()) fs.rmSync(target, { force: true });
    }
    seed();
    return list({ limit: 12 });
  }

  function close() {
    if (db) db.close();
  }

  seed();

  return {
    dbFile,
    uploadDir,
    storageMode: db ? 'sqlite' : 'json_fallback',
    list,
    get,
    getByDatasetSampleId,
    resolvePath,
    importDataUrl,
    event,
    resetWorkspace,
    close
  };
}

module.exports = { createMaterialLibrary };
