const normalize = (value) => {
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  if (Array.isArray(value)) return value.map(normalize).filter(Boolean).join(" ")
  if (value && typeof value === "object") {
    if (typeof value.msg === "string") return value.msg
    if (typeof value.detail === "string") return value.detail
    return Object.values(value).map(normalize).filter(Boolean).join(" ")
  }
  return ""
}

const REGISTRATION_CONFLICT_MESSAGE =
  "We couldn't complete registration. Check your details, or sign in if you already have an account."

const REGISTRATION_FALLBACK_MESSAGE =
  "The service is temporarily unavailable. Try again later."

const isRegistrationConflictDetail = (text) => {
  const lower = text.toLowerCase()
  if (/пользователь с таким (email|username)/i.test(text) || (/уже существует/.test(text) && /(email|username)/i.test(text))) {
    return true
  }
  if (lower.includes("email") && (lower.includes("already") || lower.includes("taken") || lower.includes("registered") || lower.includes("exists"))) {
    return true
  }
  if (lower.includes("username") && (lower.includes("already") || lower.includes("taken") || lower.includes("registered") || lower.includes("exists"))) {
    return true
  }
  return false
}

const getErrorMessage = (detail, fallback) => {
  const raw = normalize(detail).trim()
  if (!raw) return fallback
  const text = raw.replace(/^[[\]{}"']+|[[\]{}"']+$/g, "").replace(/\s+/g, " ").trim()
  if (isRegistrationConflictDetail(text)) return REGISTRATION_CONFLICT_MESSAGE
  if (/[а-яА-ЯёЁ]/.test(text)) return fallback
  const lowerText = text.toLowerCase()

  if (lowerText.includes("invalid login") || lowerText.includes("invalid credentials") || lowerText.includes("wrong password") || lowerText.includes("incorrect password") || lowerText.includes("no active account")) {
    return "Invalid login or password."
  }

  if (lowerText.includes("password") && lowerText.includes("special")) {
    return "Password must contain at least one uppercase letter, one lowercase letter, one digit, and one special character (!@$%^*(),.?:{}|)."
  }

  if (lowerText.includes("password") && lowerText.includes("match")) {
    return "Passwords do not match."
  }

  if (lowerText.includes("invalid email") || lowerText.includes("email format")) {
    return "Invalid email format."
  }

  if (lowerText.includes("password") && lowerText.includes("email")) {
    return "Password must not contain your email."
  }

  if (lowerText.includes("field cannot be empty") || lowerText.includes("required")) {
    return fallback
  }

  return text
}

const tests = [
  {name: 'Russian string', detail: 'Ошибка: пользователь с таким email уже существует', fallback: REGISTRATION_FALLBACK_MESSAGE},
  {name: 'English email taken', detail: 'Email is already registered', fallback: REGISTRATION_FALLBACK_MESSAGE},
  {name: 'Array detail', detail: ['email: already registered'], fallback: REGISTRATION_FALLBACK_MESSAGE},
  {name: 'Object with msg', detail: {msg: 'Invalid credentials'}, fallback: 'Invalid login or password.'},
  {name: 'Object with detail object', detail: {email: ['This email is already registered.']}, fallback: REGISTRATION_FALLBACK_MESSAGE},
  {name: 'Password special hint', detail: 'Password must contain a special character', fallback: REGISTRATION_FALLBACK_MESSAGE},
  {name: 'Passwords not match', detail: [{detail: 'Passwords do not match.'}], fallback: REGISTRATION_FALLBACK_MESSAGE},
  {name: 'Invalid email format', detail: 'Invalid email format', fallback: REGISTRATION_FALLBACK_MESSAGE},
  {name: 'Password contains email', detail: 'Password must not contain your email', fallback: REGISTRATION_FALLBACK_MESSAGE},
  {name: 'Raw JSON string', detail: '[{"email": "already registered"}]', fallback: REGISTRATION_FALLBACK_MESSAGE},
  {name: 'Empty detail', detail: null, fallback: REGISTRATION_FALLBACK_MESSAGE},
]

console.log('Running error-parsing tests:\n')
for (const t of tests) {
  try {
    const out = getErrorMessage(t.detail, t.fallback)
    console.log(`${t.name}: -> ${out}`)
  } catch (e) {
    console.log(`${t.name}: ERROR ${e.message}`)
  }
}

console.log('\nTests finished.')
