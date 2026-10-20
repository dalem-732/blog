// scripts/mock-backend.cjs
const express = require('express')
const cors = require('cors')
const { getDevServerUrl, getMockBackendPort, loadEnv } = require('./e2e-env.cjs')

loadEnv()

const app = express()
app.disable('x-powered-by')
app.use(express.json())
app.use(express.urlencoded({ extended: true })) // <-- ДОБАВЛЯЕМ для парсинга form-urlencoded
app.use(cors({ origin: getDevServerUrl(), credentials: true }))

const PORT = getMockBackendPort()

// --- Тестовые пользователи ---
const userA = {
  id: '00000000-0000-0000-0000-0000000000a1',
  email: 'user-a@example.com',
  username: 'user-a',
  role: 'user',
}

const userB = {
  id: '00000000-0000-0000-0000-0000000000b2',
  email: 'user-b@example.com',
  username: 'user-b',
  role: 'user',
}

// Хранилище для сессий (для /auth/refresh)
const sessions = new Map() // key: token, value: user

// --- Данные постов ---
const posts = [
  {
    id: 'post-b',
    title: 'Post by user B',
    preview: 'Preview content for B',
    published_at: '2026-04-22T16:34:06.388242Z',
    author_username: userB.username,
    author_avatar: 'https://placehold.co/40x40',
    comments_count: 2,
    image_urls: [],
    author_id: userB.id,
  },
]

// --- Вспомогательные функции ---
function getUserFromAuth(req) {
  const auth = req.headers.authorization || ''
  if (auth.includes('e2e-token')) return userB
  if (auth.includes('user-a-token')) return userA
  return null
}

function paginatePosts(items, req) {
  const skip = Number(req.query.skip || 0)
  const limit = Number(req.query.limit || 20)
  return {
    items: items.slice(skip, skip + limit),
    total: items.length,
  }
}

// --- Эндпоинты постов ---
app.get('/posts', (req, res) => {
  const items = posts.map(({ author_id, ...rest }) => rest)
  res.json(paginatePosts(items, req))
})

app.get('/posts/:id', (req, res) => {
  const p = posts.find((x) => x.id === req.params.id)
  if (!p) return res.status(404).json({ detail: 'Not found' })
  res.json(p)
})

app.put('/posts/:id', (req, res) => {
  const u = getUserFromAuth(req)
  const p = posts.find((x) => x.id === req.params.id)
  if (!p) return res.status(404).json({ detail: 'Not found' })
  if (u?.id !== p.author_id) return res.status(403).json({ detail: 'Forbidden' })
  p.title = req.body.title ?? p.title
  p.preview = req.body.preview ?? p.preview
  res.json(p)
})

// --- Эндпоинты пользователя ---
app.get('/users/me', (req, res) => {
  const u = getUserFromAuth(req)
  if (!u) return res.status(401).json({ detail: 'Unauthorized' })
  res.json(u)
})

// --- Социальная аутентификация (OAuth) ---
// Заглушка для старта OAuth – возвращаем HTML, чтобы браузер остался на этом URL
app.get('/auth/oauth/:provider/start', (req, res) => {
  res.send('<html><body><h1>OAuth provider login page</h1></body></html>')
})

// Колбэк от провайдера (заглушка)
app.get('/auth/oauth/:provider/callback', (req, res) => {
  const { code, state } = req.query
  if (!code || !state) {
    return res.redirect(302, `${getDevServerUrl()}/auth/social/callback?status=error`)
  }
  // Имитируем успешный вход – редиректим на фронт с параметрами
  // Для VK без email – редирект на /auth/social/complete-email
  if (req.params.provider === 'vk' && !req.query.email) {
    return res.redirect(302, `${getDevServerUrl()}/auth/social/complete-email?token=pending-token`)
  }
  // Для остальных – success
  res.redirect(302, `${getDevServerUrl()}/auth/social/callback?status=success&code=${code}`)
})

// --- Завершение регистрации (social only) через старый путь (оставлен для совместимости) ---
app.post('/auth/complete-email', (req, res) => {
  const { email } = req.body
  if (!email) {
    return res.status(400).json({ detail: 'Email is required' })
  }
  if (email === 'existing@example.com') {
    return res.status(409).json({ detail: 'Email already registered' })
  }
  const token = `mock-token-${Date.now()}`
  const user = {
    id: 'new-social-user',
    email,
    username: email.split('@')[0],
    role: 'user',
  }
  sessions.set(token, user)
  res.json({ access_token: token })
})

// --- НОВЫЙ ПУТЬ: завершение регистрации через VK (complete-email) ---
app.post('/auth/oauth/vk/complete-email', (req, res) => {
  const { email } = req.body
  if (!email) {
    return res.status(400).json({ detail: 'Email is required' })
  }
  if (email === 'existing@example.com') {
    return res.status(409).json({ detail: 'Email already registered' })
  }
  const token = `mock-token-${Date.now()}`
  const user = {
    id: 'new-social-user',
    email,
    username: email.split('@')[0],
    role: 'user',
  }
  sessions.set(token, user)
  res.json({ access_token: token })
})

// --- Обновление токена ---
app.post('/auth/refresh', (req, res) => {
  const auth = req.headers.authorization || ''
  let user = null
  for (const [token, u] of sessions) {
    if (auth.includes(token)) {
      user = u
      break
    }
  }
  if (!user) {
    return res.status(401).json({ detail: 'Unauthorized' })
  }
  const newToken = `refreshed-${Date.now()}`
  sessions.set(newToken, user)
  res.json({ access_token: newToken })
})

// --- Выход ---
app.post('/auth/logout', (req, res) => {
  res.json({ detail: 'Logged out' })
})

// --- Запуск сервера ---
app.listen(PORT, () => {
  console.log(`Mock backend listening on http://localhost:${PORT}`)
})