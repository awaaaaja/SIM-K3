import { createHmac, timingSafeEqual } from 'node:crypto'
import { cloudClient } from './cloud.js'
import { mode } from './store.js'

const cookieName = 'sim_k3_session'
const sessionMaxAge = 7 * 24 * 60 * 60 * 1000
const localHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]'])
const attempts = new Map()

const adminPassword = () => process.env.ADMIN_PASSWORD || ''
const sessionSecret = () => process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || 'sim-k3-local-session'

export function isLocalRequest(req) {
  const host = String(req.hostname || '').toLowerCase()
  return localHosts.has(host) || host.endsWith('.localhost')
}

function readCookie(header, name) {
  for (const part of String(header ?? '').split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim())
  }
  return ''
}

function createToken() {
  const expires = Date.now() + sessionMaxAge
  const signature = createHmac('sha256', sessionSecret()).update(String(expires)).digest('hex')
  return `${expires}.${signature}`
}

function validToken(req) {
  const token = readCookie(req.headers.cookie, cookieName)
  const [expires, signature] = token.split('.')
  if (!expires || !signature || Number(expires) < Date.now()) return false
  const expected = createHmac('sha256', sessionSecret()).update(expires).digest('hex')
  if (signature.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
}

function samePassword(value) {
  const expected = Buffer.from(adminPassword())
  const given = Buffer.from(String(value))
  return expected.length === given.length && timingSafeEqual(expected, given)
}

function sameOrigin(req) {
  const origin = req.headers.origin
  if (!origin) return true
  try { return new URL(origin).host === req.headers.host } catch { return false }
}

function blocked(key) {
  const now = Date.now()
  const entry = attempts.get(key)
  if (!entry || entry.until < now) { attempts.delete(key); return 0 }
  return entry.count
}

function fail(key) {
  const now = Date.now()
  const entry = attempts.get(key)
  const count = (entry && entry.until >= now ? entry.count : 0) + 1
  attempts.set(key, { count, until: now + 10 * 60 * 1000 })
  return count
}

export function sessionInfo(req) {
  const local = isLocalRequest(req)
  return {
    authenticated: local || Boolean(adminPassword() && validToken(req)),
    local,
    mode,
    cloudConfigured: Boolean(cloudClient()),
    needsPassword: !local && !adminPassword(),
  }
}

export async function login(req, res) {
  if (!adminPassword()) {
    res.status(503).json({ error: 'Dashboard online belum diaktifkan. Atur variabel ADMIN_PASSWORD pada server.' })
    return
  }
  const key = req.ip || req.socket?.remoteAddress || 'unknown'
  if (blocked(key) >= 8) {
    res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' })
    return
  }
  const value = req.body?.password
  if (typeof value !== 'string' || !samePassword(value)) {
    fail(key)
    res.status(401).json({ error: 'Kata sandi salah.' })
    return
  }
  attempts.delete(key)
  res.cookie(cookieName, createToken(), {
    httpOnly: true,
    secure: !isLocalRequest(req),
    sameSite: 'lax',
    path: '/',
    maxAge: sessionMaxAge,
  })
  res.json({ authenticated: true })
}

export function logout(_req, res) {
  res.clearCookie(cookieName, { httpOnly: true, sameSite: 'lax', path: '/', secure: true })
  res.json({ authenticated: false })
}

export function requireAdmin(req, res, next) {
  if (isLocalRequest(req)) return next()
  if (!adminPassword()) {
    return res.status(503).json({ error: 'Dashboard online belum diaktifkan. Atur variabel ADMIN_PASSWORD pada server.' })
  }
  if (!sameOrigin(req)) {
    return res.status(403).json({ error: 'Permintaan lintas situs ditolak.' })
  }
  if (!validToken(req)) {
    return res.status(401).json({ error: 'Sesi berakhir. Silakan masuk kembali.' })
  }
  next()
}
