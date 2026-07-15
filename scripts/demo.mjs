import net from 'node:net'
import { spawn, spawnSync } from 'node:child_process'
import process from 'node:process'

const requiredPorts = [3001, 5173]

function portIsFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => server.close(() => resolve(true)))
    server.listen(port, '127.0.0.1')
  })
}

const unavailable = []
for (const port of requiredPorts) {
  if (!(await portIsFree(port))) unavailable.push(port)
}

if (unavailable.length) {
  console.error(`[平台] 端口 ${unavailable.join('、')} 已被占用。请关闭旧服务后重新执行 npm run demo。`)
  process.exit(1)
}

const seed = spawnSync(process.execPath, ['scripts/seed-material-library.cjs'], {
  stdio: 'inherit',
  env: process.env,
})
if (seed.status !== 0) process.exit(seed.status || 1)

const child = spawn(process.execPath, ['scripts/dev.mjs'], {
  stdio: 'inherit',
  env: process.env,
})
child.on('exit', (code) => process.exit(code || 0))
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal))
}
