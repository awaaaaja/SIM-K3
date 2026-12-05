import './config.js'
import { randomUUID } from 'node:crypto'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { cloudClient } from './cloud.js'
import { defaultSettings, settingsSchema } from '../shared/schema.js'

const bucket = 'sim-k3-documents'
const personnelTable = 'sim_k3_personnel'
const settingsTable = 'sim_k3_settings'
const signedUrlSeconds = 60 * 60 * 12

const client = cloudClient()

// Mode cloud dipakai saat Supabase tersedia. Tanpa Supabase, server tetap
// memakai SQLite dan penyimpanan berkas lokal seperti sebelumnya.
export const mode = client ? 'cloud' : 'local'
export const uploadMode = client ? 'direct' : 'multipart'

const local = client ? null : await import('./database.js')

export async function listPersonnel() {
  if (local) return local.allPersonnel()
  const { data, error } = await client.from(personnelTable).select('record').order('created_at', { ascending: false })
  if (error) throw error
  return data.map(({ record }) => record)
}

export async function getPerson(id) {
  if (local) return local.getPerson(id)
  const { data, error } = await client.from(personnelTable).select('record').eq('id', id).maybeSingle()
  if (error) throw error
  return data?.record ?? null
}

export async function savePerson(person) {
  if (local) return local.savePerson(person)
  const { error } = await client.from(personnelTable).upsert({
    id: person.id,
    registration: person.registration,
    record: person,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'id' })
  if (error) throw error
  return person
}

export async function removePerson(id) {
  if (local) return local.removePerson(id)
  const { error } = await client.from(personnelTable).delete().eq('id', id)
  if (error) throw error
}

export async function getSettings() {
  if (local) return local.getSettings()
  const { data, error } = await client.from(settingsTable).select('record').eq('id', 1).maybeSingle()
  if (error) throw error
  return data?.record ?? { ...defaultSettings, publicBaseUrl: process.env.PUBLIC_BASE_URL || '' }
}

export async function saveSettings(value) {
  if (local) return local.saveSettings(value)
  const settings = settingsSchema.parse(value)
  settings.publicBaseUrl = settings.publicBaseUrl.replace(/\/$/, '')
  const { error } = await client.from(settingsTable).upsert({ id: 1, record: settings }, { onConflict: 'id' })
  if (error) throw error
  return settings
}

const storagePath = (file) => `personnel/${file.id}`

export function localPath(file) {
  return local ? local.filePath(file) : null
}

export async function readFile(file) {
  if (local) return local.fileContents(file)
  const { data, error } = await client.storage.from(bucket).download(storagePath(file))
  if (error) throw error
  return Buffer.from(await data.arrayBuffer())
}

export async function readFileIfExists(file) {
  if (local) return existsSync(local.filePath(file)) ? local.fileContents(file) : null
  const { data, error } = await client.storage.from(bucket).download(storagePath(file))
  if (error) {
    if (String(error.statusCode ?? '') === '404' || /not found/i.test(error.message ?? '')) return null
    throw error
  }
  return Buffer.from(await data.arrayBuffer())
}

export async function writeFile(file, contents, { exclusive = true } = {}) {
  if (local) {
    writeFileSync(local.filePath(file), contents, { flag: exclusive ? 'wx' : 'w' })
    return
  }
  const { error } = await client.storage.from(bucket).upload(storagePath(file), contents, {
    contentType: file.mime, upsert: !exclusive, cacheControl: '0',
  })
  if (error) throw error
}

export async function removeFile(file) {
  if (local) {
    rmSync(local.filePath(file), { force: true })
    return
  }
  const { error } = await client.storage.from(bucket).remove([storagePath(file)])
  if (error) throw error
}

export async function fileUrl(file, personId, { download = false, publicView = false } = {}) {
  if (local) {
    const base = publicView ? `/api/public-files/${personId}` : `/api/admin/personnel/${personId}/files`
    return `${base}/${file.id}${download ? '?download=1' : ''}`
  }
  const { data, error } = await client.storage.from(bucket).createSignedUrl(
    storagePath(file), signedUrlSeconds, download ? { download: file.name } : undefined,
  )
  if (error) throw error
  return data.signedUrl
}

function cleanName(name) {
  return String(name ?? '').replace(/[\x00-\x1f\x7f]/g, '').slice(0, 255) || 'Berkas K3'
}

export async function signUpload({ name, mime, size, kind = 'document' }) {
  if (!client) throw Object.assign(new Error('Unggahan langsung memerlukan Supabase.'), { status: 503 })
  const photo = kind === 'photo'
  const allowed = photo ? ['image/jpeg', 'image/png'] : ['image/jpeg', 'image/png', 'application/pdf']
  const limit = photo ? 5 * 1024 * 1024 : 20 * 1024 * 1024
  if (!allowed.includes(mime)) throw Object.assign(new Error(photo ? 'Foto harus berupa PNG atau JPG.' : 'Dokumen harus berupa PNG, JPG, atau PDF.'), { status: 400 })
  if (!Number.isInteger(size) || size <= 0 || size > limit) throw Object.assign(new Error(photo ? 'Ukuran foto maksimum 5 MB.' : 'Ukuran dokumen maksimum 20 MB.'), { status: 400 })
  const file = { id: randomUUID(), name: cleanName(name), mime, size, uploadedAt: new Date().toISOString() }
  const { data, error } = await client.storage.from(bucket).createSignedUploadUrl(storagePath(file))
  if (error) throw error
  return { file, uploadUrl: data.signedUrl, token: data.token }
}

export async function verifyUpload(file, photo = false) {
  const allowed = photo ? ['image/jpeg', 'image/png'] : ['image/jpeg', 'image/png', 'application/pdf']
  const limit = photo ? maxPhotoBytes : maxDocumentBytes
  if (!file || typeof file.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(file.id)
    || typeof file.name !== 'string' || !file.name.trim() || !allowed.includes(file.mime)
    || !Number.isInteger(file.size) || file.size <= 0 || file.size > limit) {
    throw Object.assign(new Error(photo ? 'Berkas foto tidak valid.' : 'Berkas dokumen tidak valid.'), { status: 400 })
  }
  if (local) return { id: file.id, name: cleanName(file.name), mime: file.mime, size: file.size, uploadedAt: file.uploadedAt }
  const { data, error } = await client.storage.from(bucket).list('personnel', { search: file.id, limit: 10 })
  if (error) throw error
  const entry = data.find((item) => item.name === file.id)
  if (!entry) throw Object.assign(new Error(`Berkas ${file.name} belum selesai diunggah. Coba lagi.`), { status: 400 })
  const size = Number(entry.metadata?.size ?? file.size)
  if (Number.isFinite(size) && size !== file.size) throw Object.assign(new Error(`Ukuran berkas ${file.name} tidak sesuai.`), { status: 400 })
  const mime = entry.metadata?.mimetype
  if (mime && mime !== file.mime) throw Object.assign(new Error(`Jenis berkas ${file.name} tidak sesuai.`), { status: 400 })
  return { id: file.id, name: cleanName(file.name), mime: file.mime, size: file.size, uploadedAt: file.uploadedAt }
}

export const maxPhotoBytes = 5 * 1024 * 1024
export const maxDocumentBytes = 20 * 1024 * 1024
