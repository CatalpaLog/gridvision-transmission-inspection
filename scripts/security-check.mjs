import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const root = path.resolve(import.meta.dirname, '..')
const forbidden = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /ghp_[A-Za-z0-9]{30,}/,
  /github_pat_[A-Za-z0-9_]{50,}/,
  /sk-[A-Za-z0-9]{32,}/,
  /AKIA[0-9A-Z]{16}/
]
const excluded = new Set(['node_modules', '.git', '.venv', 'mlruns', 'runs', '.security'])
const findings = []
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (excluded.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (entry.isFile() && fs.statSync(full).size < 2 * 1024 * 1024) {
      const relative = path.relative(root, full).replaceAll('\\', '/')
      if (['backend/data/auth-users.json', '.env'].includes(relative)) continue
      const text = fs.readFileSync(full, 'utf8')
      for (const pattern of forbidden) if (pattern.test(text)) findings.push(`${relative}: ${pattern}`)
    }
  }
}
walk(root)
const gitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8')
for (const required of ['backend/data/auth-users.json', '.security/', '.env', '.streamlit/secrets.toml', 'app-data/*.db']) {
  if (!gitignore.includes(required)) findings.push(`.gitignore missing ${required}`)
}
if (findings.length) {
  console.error('Security check failed:\n' + findings.join('\n'))
  process.exit(1)
}
console.log('security check passed: no known secret patterns; runtime authentication data and local state are ignored')
