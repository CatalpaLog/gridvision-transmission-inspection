const fs = require('fs');
const path = require('path');
const { createMaterialLibrary } = require('../backend/material-library');

const root = path.resolve(__dirname, '..');
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const library = createMaterialLibrary({
  projectRoot: root,
  evidenceManifest: readJson('data/power-inspection-evidence-v2/manifest.json'),
  publicManifest: readJson('data/insulator-defect-detection-preview-v1/manifest.json'),
  systemImageDir: path.join(root, 'frontend', 'public', 'system-images')
});

if (process.argv.includes('--reset')) library.resetWorkspace();
const result = library.list({ limit: 1 });
console.log(JSON.stringify({
  ok: true,
  storageMode: library.storageMode,
  databaseFile: path.relative(root, library.dbFile),
  total: result.total
}, null, 2));
library.close();
