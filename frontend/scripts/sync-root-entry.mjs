import { cpSync, existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const frontendDir = resolve(__dirname, '..')
const projectRoot = resolve(frontendDir, '..')
const distDir = resolve(frontendDir, 'dist')
const distIndex = resolve(distDir, 'index.html')
const distAssets = resolve(distDir, 'assets')
const rootIndex = resolve(projectRoot, 'index.html')
const rootAssets = resolve(projectRoot, 'assets')
const rootPreview = resolve(projectRoot, 'preview.html')

if (!existsSync(distIndex)) {
  throw new Error('缺少 frontend/dist/index.html，请先执行 vite build。')
}

if (existsSync(rootAssets)) rmSync(rootAssets, { recursive: true, force: true })
cpSync(distAssets, rootAssets, { recursive: true })

// 同步 Vite public 目录产物，确保根目录静态入口与开发服务器使用同一套图片和文件。
for (const entry of readdirSync(distDir, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name === 'assets') continue
  const source = resolve(distDir, entry.name)
  const target = resolve(projectRoot, entry.name)
  if (existsSync(target)) rmSync(target, { recursive: true, force: true })
  cpSync(source, target, { recursive: true })
}

cpSync(distIndex, rootIndex)

writeFileSync(rootPreview, `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta http-equiv="refresh" content="0; url=./index.html#/overview" />
  <title>输电巡检智能运营平台｜统一入口</title>
  <script>location.replace('./index.html#/overview')</script>
  <style>body{margin:0;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;background:#f4f7fb;color:#111827;display:grid;place-items:center;min-height:100vh}.card{background:white;border:1px solid #e4e7ec;border-radius:20px;padding:28px;box-shadow:0 16px 40px rgba(15,23,42,.08)}a{color:#2563eb;font-weight:800}</style>
</head>
<body><section class="card"><h1>正在进入输电巡检智能运营平台</h1><p>如果没有自动跳转，请点击 <a href="./index.html#/overview">打开统一入口</a>。</p></section></body>
</html>
`, 'utf8')

console.log('single-entry synced: ./index.html and ./preview.html now point to the same Vue app')
