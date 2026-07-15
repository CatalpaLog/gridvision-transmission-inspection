import { spawn } from 'node:child_process'

const children = []

function attach(name, child) {
  children.push(child)

  if (child.stdout) {
    child.stdout.on('data', (data) => process.stdout.write(`[${name}] ${data}`))
  }
  if (child.stderr) {
    child.stderr.on('data', (data) => process.stderr.write(`[${name}] ${data}`))
  }

  child.on('error', (error) => {
    console.error(`[${name}] failed to start: ${error.message}`)
    shutdown(1)
  })

  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${name}] exited with code ${code}`)
      shutdown(code)
    }
  })
}

function startNode(name, scriptPath) {
  const child = spawn(process.execPath, [scriptPath], {
    stdio: ['inherit', 'pipe', 'pipe'],
    env: process.env,
  })
  attach(name, child)
}

function startFrontend() {
  const options = {
    stdio: ['inherit', 'pipe', 'pipe'],
    env: process.env,
  }

  // On Windows npm is a .cmd launcher. Node.js documentation requires .cmd
  // files to be run through cmd.exe (or a shell), otherwise spawn can throw
  // EINVAL on recent Node.js releases.
  const child = process.platform === 'win32'
    ? spawn(process.env.ComSpec || 'cmd.exe', [
        '/d',
        '/s',
        '/c',
        'npm --workspace frontend run dev',
      ], options)
    : spawn('npm', ['--workspace', 'frontend', 'run', 'dev'], options)

  attach('web', child)
}

function shutdown(code = 0) {
  for (const child of children) {
    if (!child.killed) child.kill()
  }
  setTimeout(() => process.exit(code), 200)
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))

startNode('api', 'backend/server.js')
startFrontend()

console.log('Transmission Inspection Operations Platform v4.2.2 starting...')
console.log('Web: http://localhost:5173  API: http://localhost:3001/api/health')
