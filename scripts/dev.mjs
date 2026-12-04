import { existsSync } from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'

const rootDir = path.resolve(import.meta.dirname, '..')
const backendDir = path.join(rootDir, 'backend')
const frontendDir = path.join(rootDir, 'frontend')

function resolveBackendPython() {
  const candidates = [
    path.join(backendDir, '.venv', 'Scripts', 'python.exe'),
    path.join(backendDir, '.venv', 'bin', 'python'),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate
    }
  }
  return process.platform === 'win32' ? 'python' : 'python3'
}

function spawnFrontend() {
  const viteBin = path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js')
  if (existsSync(viteBin)) {
    return spawn(process.execPath, [viteBin, '--host', 'localhost', '--port', '5173'], {
      cwd: frontendDir,
      stdio: ['inherit', 'pipe', 'pipe'],
    })
  }

  if (process.platform === 'win32') {
    return spawn('cmd.exe', ['/d', '/s', '/c', 'npm run dev'], {
      cwd: frontendDir,
      stdio: ['inherit', 'pipe', 'pipe'],
    })
  }

  return spawn('npm', ['run', 'dev'], {
    cwd: frontendDir,
    stdio: ['inherit', 'pipe', 'pipe'],
  })
}

function prefixStream(stream, label, colorCode, target) {
  let buffer = ''
  stream.on('data', (chunk) => {
    buffer += chunk.toString()
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (line.length > 0) {
        target.write(`\x1b[${colorCode}m[${label}]\x1b[0m ${line}\n`)
      }
    }
  })
  stream.on('end', () => {
    if (buffer.length > 0) {
      target.write(`\x1b[${colorCode}m[${label}]\x1b[0m ${buffer}\n`)
    }
  })
}

const pythonBin = resolveBackendPython()

console.log('Starting PolicyFlow backend (http://localhost:8000) and frontend (http://localhost:5173)...')

const backend = spawn(
  pythonBin,
  ['-m', 'uvicorn', 'app.main:app', '--reload', '--host', '127.0.0.1', '--port', '8000'],
  {
    cwd: backendDir,
    stdio: ['inherit', 'pipe', 'pipe'],
  },
)

const frontend = spawnFrontend()

prefixStream(backend.stdout, 'backend', '35', process.stdout)
prefixStream(backend.stderr, 'backend', '35', process.stderr)
prefixStream(frontend.stdout, 'frontend', '36', process.stdout)
prefixStream(frontend.stderr, 'frontend', '36', process.stderr)

let shuttingDown = false

function shutdown(exitCode = 0) {
  if (shuttingDown) {
    return
  }
  shuttingDown = true

  for (const proc of [backend, frontend]) {
    if (proc && !proc.killed) {
      if (process.platform === 'win32' && proc.pid) {
        spawn('taskkill', ['/pid', String(proc.pid), '/f', '/t'], { stdio: 'ignore' })
      } else {
        proc.kill('SIGTERM')
      }
    }
  }

  setTimeout(() => process.exit(exitCode), 250)
}

backend.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`Backend exited with code ${code ?? 0}`)
    shutdown(code ?? 1)
  }
})

frontend.on('exit', (code) => {
  if (!shuttingDown) {
    console.error(`Frontend exited with code ${code ?? 0}`)
    shutdown(code ?? 1)
  }
})

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
