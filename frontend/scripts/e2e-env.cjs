const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return
  }

  const content = fs.readFileSync(filePath, 'utf8')
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) {
      continue
    }

    const eq = trimmed.indexOf('=')
    if (eq === -1) {
      continue
    }

    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }

    if (process.env[key] === undefined) {
      process.env[key] = value
    }
  }
}

function loadEnv() {
  parseEnvFile(path.join(root, '.env'))
}

function portFromUrl(urlString) {
  const url = new URL(urlString)
  if (url.port) {
    return Number(url.port)
  }

  return url.protocol === 'https:' ? 443 : 80
}

function getMockBackendPort() {
  loadEnv()

  const fromEnv = process.env.MOCK_BACKEND_PORT
  if (fromEnv) {
    return Number(fromEnv)
  }

  const baseUrl = process.env.VITE_BASE_URL
  if (baseUrl) {
    try {
      return portFromUrl(baseUrl)
    } catch {
      // ignore invalid URL
    }
  }

  return 8000
}

function getViteDevPort() {
  loadEnv()

  const fromEnv = process.env.VITE_DEV_PORT
  if (fromEnv) {
    return Number(fromEnv)
  }

  return 5173
}

function getDevServerUrl() {
  return `http://localhost:${getViteDevPort()}`
}

function getMockBackendUrl() {
  return `http://localhost:${getMockBackendPort()}`
}

/** Origin API в e2e: mock-backend (как VITE_BASE_URL у Vite в dev-with-mock.cjs), не dev VITE_BASE_URL. */
function getApiBaseUrl() {
  return getMockBackendUrl()
}

module.exports = {
  loadEnv,
  getMockBackendPort,
  getViteDevPort,
  getDevServerUrl,
  getMockBackendUrl,
  getApiBaseUrl,
}
