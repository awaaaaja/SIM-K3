import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { profilePath } from '../shared/schema.js'

export const cn = (...inputs) => twMerge(clsx(inputs))

export async function api(path, options = {}) {
  const response = await fetch(path, { referrerPolicy: 'same-origin', credentials: 'same-origin', ...options })
  const contentType = response.headers.get('content-type') ?? ''
  if (!response.ok) {
    const body = contentType.includes('json') ? await response.json() : null
    throw new Error(body?.error ?? 'Layanan tidak dapat dihubungi. Coba lagi.')
  }
  if (response.status === 204) return null
  return contentType.includes('json') ? response.json() : response.blob()
}

export const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export async function uploadFile(file, kind = 'document') {
  const signed = await api('/api/admin/uploads/sign', json('POST', { name: file.name, mime: file.type || 'application/octet-stream', size: file.size, kind }))
  const response = await fetch(signed.uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': signed.file.mime, 'x-upsert': 'false' },
    body: file,
  })
  if (!response.ok) throw new Error(`Berkas ${file.name} gagal diunggah. Coba lagi.`)
  return signed.file
}

export function uploadFiles(files, kind = 'document') {
  return Promise.all([...files].map((file) => uploadFile(file, kind)))
}

const dateFormat = new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
const longDateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
const asDate = (value) => new Date(value.length === 10 ? `${value}T12:00:00` : value)
export function formatDate(value) {
  return value ? dateFormat.format(asDate(value)) : '—'
}
export function formatLongDate(value) {
  return value ? longDateFormat.format(asDate(value)) : ''
}
export function downloadHref(file) {
  if (!file?.url) return ''
  if (file.downloadUrl) return file.downloadUrl
  return `${file.url}${file.url.includes('?') ? '&' : '?'}download=1`
}

export function initials(name) {
  return name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'K3'
}

export function sizeLabel(bytes) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function scanHref(id, base = '') {
  return `${(base || location.origin).replace(/\/$/, '')}${profilePath(id)}`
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
