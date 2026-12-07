import { z } from 'zod'

export const fields = [
  ['name', 'Nama lengkap', 'Masukkan nama lengkap'],
  ['birthPlace', 'Tempat lahir', 'Masukkan tempat lahir'],
  ['birthDate', 'Tanggal lahir'],
  ['bloodType', 'Golongan darah', 'A / B / AB / O'],
  ['companyName', 'Nama perusahaan', 'Masukkan nama perusahaan'],
  ['personnelType', 'Jenis personel', 'Masukkan jenis personel'],
  ['equipmentType', 'Jenis alat', 'Masukkan jenis alat'],
  ['classification', 'Klasifikasi', 'Masukkan klasifikasi'],
  ['registration', 'Nomor registrasi', 'Masukkan nomor registrasi'],
  ['grade', 'Kelas', 'Masukkan kelas'],
  ['expiryDate', 'Masa berlaku'],
]

const short = z.string().trim().max(180).default('')
const date = z.union([z.iso.date(), z.literal('')]).default('')
export const personSchema = z.object({
  name: z.string().trim().min(1, 'Nama lengkap wajib diisi.').max(180),
  registration: z.string().trim().min(1, 'Nomor registrasi wajib diisi.').max(180),
  birthPlace: short, birthDate: date, bloodType: short, personnelType: short, equipmentType: short,
  companyName: z.string().trim().max(180).optional(),
  classification: short, grade: short, expiryDate: date,
})

export const themeSchema = z.object({
  organization: z.string().trim().min(1).max(90),
  color: z.enum(['#1456d9', '#087b71', '#4338a5', '#19386a']),
  showBirth: z.boolean(),
})

const domain = z.union([z.literal(''), z.url().refine((value) => {
  const url = new URL(value)
  return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash
}, 'Masukkan alamat dasar http atau https tanpa path.')])

export const settingsSchema = z.object({
  publicBaseUrl: domain,
  expiryDays: z.number().int().min(1).max(365),
  theme: themeSchema,
})

export const defaultSettings = {
  publicBaseUrl: '', expiryDays: 30,
  theme: { organization: 'Keselamatan dan Kesehatan Kerja', color: '#1456d9', showBirth: true },
}

export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const profilePath = (id) => `/p/${encodeURIComponent(id)}`

export function newRecord(input, id = crypto.randomUUID()) {
  const now = new Date().toISOString()
  return { ...personSchema.parse(input), id, photo: null, documents: [], archived: false, publishedAt: null, createdAt: now, updatedAt: now }
}
export const certificateSchema = z.object({
  number: z.string().trim().max(180).default(''),
  trainingStart: date,
  trainingEnd: date,
  issueDate: date,
  shared: z.boolean().default(false),
  generated: z.boolean().default(false),
})

export const fileSchema = z.object({
  id: z.uuid(), name: z.string().min(1).max(255),
  mime: z.enum(['image/jpeg', 'image/png', 'application/pdf']),
  size: z.number().int().positive().max(20 * 1024 * 1024),
  uploadedAt: z.iso.datetime(),
  // Metadata opsional agar dokumen dan backup lama tetap terbaca.
  kind: z.enum(['document', 'certificate']).optional(),
  certificate: certificateSchema.optional(),
})

export const isCertificate = (file) => file?.kind === 'certificate'
export const isSharedCertificate = (file) => isCertificate(file) && file.certificate?.shared === true
// Dokumen biasa selalu ikut profil publik; sertifikat hanya bila dibagikan.
export const isPublicFile = (file) => !isCertificate(file) || isSharedCertificate(file)

export function daysUntil(value, now = new Date()) {
  if (!value) return null
  const localToday = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((Date.parse(value) - localToday) / 86400000)
}

export function personStatus(record, expiryDays = 30) {
  if (record.archived) return { key: 'archived', label: 'Diarsipkan', tone: 'muted' }
  const days = daysUntil(record.expiryDate)
  if (days === null) return { key: 'unset', label: 'Belum diatur', tone: 'muted' }
  if (days < 0) return { key: 'expired', label: 'Kedaluwarsa', tone: 'red' }
  if (days <= expiryDays) return { key: 'soon', label: 'Segera habis', tone: 'amber' }
  return { key: 'valid', label: 'Aktif', tone: 'green' }
}
