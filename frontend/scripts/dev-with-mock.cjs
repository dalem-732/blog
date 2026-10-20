const { spawn } = require('node:child_process')
const http = require('node:http')
const { getDevServerUrl, getMockBackendUrl, getViteDevPort, loadEnv } = require('./e2e-env.cjs')

loadEnv()

function spawnProcess(cmd, args, name, env = process.env) {
  const p = spawn(cmd, args, { stdio: 'inherit', shell: true, env })
  p.on('exit', (code) => {
    console.log(`${name} exited with ${code}`)
    process.exit(code)
  })
  return p
}

function waitForUrl(url, timeout = 120_000, interval = 250) {
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const check = () => {
      http
        .get(url, (res) => {
          res.destroy()
          resolve()
        })
        .on('error', (err) => {
          if (Date.now() - start > timeout) {
            reject(new Error(`Timeout waiting for ${url}: ${err.message}`))
          } else {
            setTimeout(check, interval)
          }
        })
    }
    check()
  })
}

const vitePort = getViteDevPort()
const devServerUrl = getDevServerUrl()
const mockBackendUrl = getMockBackendUrl()

const mock = spawnProcess('node', ['scripts/mock-backend.cjs'], 'mock-backend')
const vite = spawnProcess(
  'npm',
  ['run', 'dev', '--', '--host', 'localhost', '--port', String(vitePort)],
  'vite',
	{ ...process.env, VITE_BASE_URL: mockBackendUrl, VITE_USE_CHAT_MOCK: 'true' },
)

Promise.all([waitForUrl(devServerUrl), waitForUrl(mockBackendUrl)])
  .then(() => {
    console.log(`Vite (${devServerUrl}) and mock backend (${mockBackendUrl}) are ready`)
  })
  .catch((error) => {
    console.error('Failed waiting for servers:', error)
    process.exit(1)
  })

process.on('SIGINT', () => {
  mock.kill('SIGINT')
  vite.kill('SIGINT')
  process.exit()
})

process.on('exit', () => {
  mock.kill()
  vite.kill()
})
