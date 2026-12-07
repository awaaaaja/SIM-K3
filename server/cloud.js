import './config.js'
import { createClient } from '@supabase/supabase-js'
import { isPublicFile, personSchema, profilePath } from '../shared/schema.js'

const bucket = 'sim-k3-documents'
const table = 'sim_k3_profiles'

export function cloudClient() {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) return null
  return createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function cloudProfile(client, id) {
  const { data, error } = await client.from(table).select('id,profile,uploaded_files,photo,theme').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) return null

  async function sign(file, download = false) {
    const { data: link, error: signError } = await client.storage.from(bucket)
      .createSignedUrl(file.path, 300, download ? { download: file.name } : undefined)
    if (signError) throw signError
    return link.signedUrl
  }

  async function signed(file) {
    if (!file) return null
    const { path: _path, ...meta } = file
    const [url, downloadUrl] = await Promise.all([sign(file), sign(file, true)])
    return { ...meta, url, downloadUrl }
  }

  // Sertifikat yang belum dibagikan tidak boleh muncul di profil publik, termasuk
  // bila baris publik lama masih menyimpan metadata tersebut.
  const visible = (data.uploaded_files ?? []).filter(isPublicFile)
  const [photo, documents] = await Promise.all([signed(data.photo), Promise.all(visible.map(signed))])
  return { id: data.id, ...data.profile, photo, documents, theme: data.theme }
}

export async function publishProfile(client, record, { theme, publicBaseUrl }, readFile) {
  const storage = client.storage.from(bucket)
  async function upload(file) {
    if (!file) return null
    const path = `${record.id}/${file.id}`
    const { error } = await storage.upload(path, await readFile(file), { contentType: file.mime, upsert: true, cacheControl: '0' })
    if (error) throw error
    return { ...file, path }
  }

  const existing = await client.from(table).select('uploaded_files,photo').eq('id', record.id).maybeSingle()
  if (existing.error) throw existing.error
  // Dokumen biasa selalu disinkronkan. Sertifikat hanya ikut bila admin memilih
  // untuk membagikannya, sehingga sertifikat privat tidak pernah masuk ke profil publik.
  const sharedDocuments = record.documents.filter(isPublicFile)
  const [photo, uploadedFiles] = await Promise.all([upload(record.photo), Promise.all(sharedDocuments.map(upload))])
  const profile = personSchema.parse(record)
  if (!theme.showBirth) Object.assign(profile, { birthDate: '', birthPlace: '' })
  if (publicBaseUrl) profile.scanUrl = new URL(profilePath(record.id), publicBaseUrl).href
  const { error } = await client.from(table).upsert({
    id: record.id, profile, photo, uploaded_files: uploadedFiles, theme, published_at: new Date().toISOString(),
  })
  if (error) throw error

  const current = new Set([photo, ...uploadedFiles].filter(Boolean).map((file) => file.path))
  const obsolete = [existing.data?.photo, ...(existing.data?.uploaded_files ?? [])]
    .filter((file) => file && !current.has(file.path)).map((file) => file.path)
  if (obsolete.length) await storage.remove(obsolete)
}

export async function unpublishProfile(client, id) {
  const { error } = await client.from(table).delete().eq('id', id)
  if (error) throw error
  const storage = client.storage.from(bucket)
  while (true) {
    const { data, error: listError } = await storage.list(id, { limit: 100 })
    if (listError) throw listError
    if (!data.length) break
    const { error: removeError } = await storage.remove(data.map((file) => `${id}/${file.name}`))
    if (removeError) throw removeError
  }
}
