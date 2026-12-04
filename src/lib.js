import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export const cn = (...inputs) => twMerge(clsx(inputs))

export async function api(path, options = {}) {
  const response = await fetch(path, { referrerPolicy: 'same-origin', ...options })
  const contentType = response.headers.get('content-type') ?? ''
  if (!response.ok) {
    const body = contentType.includes('json') ? await response.json() : null
    throw new Error(body?.error ?? 'Layanan tidak dapat dihubungi. Coba lagi.')
  }
  if (response.status === 204) return null
  return contentType.includes('json') ? response.json() : response.blob()
}

export const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
export const poster = new URL('../Indonesian Safety Personnel Demo Poster.png', import.meta.url).href
export const demoId = '0eaee530-5cb1-4be1-ab41-f5c3d7776bb3'

const dateFormat = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
export function formatDate(value) {
  return value ? dateFormat.format(new Date(value.length === 10 ? `${value}T12:00:00` : value)) : '—'
}

export function initials(name) {
  return name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'K3'
}

export function sizeLabel(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function scanHref(id, base = '') {
  return `${(base || location.origin).replace(/\/$/, '')}/p/${id}`
}

export function fileSlug(name) {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'personel'
}

export function download(blob, name) {
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(href), 30000)
}
