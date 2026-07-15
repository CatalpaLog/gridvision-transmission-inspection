import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { hashPassword } = require('../backend/security.js')
const root = path.resolve(import.meta.dirname, '..')
const usersFile = path.join(root, 'backend', 'data', 'auth-users.json')
const securityDir = path.join(root, '.security')
const envFile = path.join(root, '.env')
const demoConfigFile = path.join(root, 'config', 'demo-accounts.json')

const demoConfig = JSON.parse(fs.readFileSync(demoConfigFile, 'utf8'))
const accounts = demoConfig.accounts
const fixedPassword = String(demoConfig.commonPassword)



fs.mkdirSync(path.dirname(usersFile), { recursive: true })
fs.mkdirSync(securityDir, { recursive: true })
const users = accounts.map((account) => ({
  ...account,
  active: true,
  password: hashPassword(fixedPassword),
  createdAt: new Date().toISOString(),
  mustChangePassword: false,
  credentialProfile: 'public-demo'
}))
fs.writeFileSync(usersFile, JSON.stringify(users, null, 2), { mode: 0o600 })

let envText = fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8') : ''
const additions = []
if (!/^AUTH_USERS_FILE=/m.test(envText)) additions.push('AUTH_USERS_FILE=backend/data/auth-users.json')
if (!/^AUTH_SESSION_MINUTES=/m.test(envText)) additions.push('AUTH_SESSION_MINUTES=30')
if (!/^CORS_ALLOWED_ORIGINS=/m.test(envText)) additions.push('CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173')
if (!/^COOKIE_SECURE=/m.test(envText)) additions.push('COOKIE_SECURE=0')
if (!/^TRUST_PROXY=/m.test(envText)) additions.push('TRUST_PROXY=0')
if (!/^AUDIT_CHAIN_SECRET=/m.test(envText)) additions.push(`AUDIT_CHAIN_SECRET=${crypto.randomBytes(32).toString('hex')}`)
if (!/^MAX_REQUEST_BODY_BYTES=/m.test(envText)) additions.push('MAX_REQUEST_BODY_BYTES=20971520')
if (!/^MAX_UPLOAD_BYTES=/m.test(envText)) additions.push('MAX_UPLOAD_BYTES=12582912')
if (additions.length) {
  envText = `${envText.trim()}\n\n# Security\n${additions.join('\n')}\n`.replace(/^\n+/, '')
  fs.writeFileSync(envFile, envText, { mode: 0o600 })
}

console.log('[SECURITY] Fixed demo accounts are ready.')
console.log(`[SECURITY] Account profile: ${demoConfig.mode}; users: ${accounts.map((item) => item.username).join(', ')}`)
