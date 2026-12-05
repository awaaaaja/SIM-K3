import { createClient } from '@supabase/supabase-js'
import { publicPersonSchema, profilePath } from '../shared/schema.js'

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

  async function signed(file) {
    if (!file) return null
    const { data: link, error: signError } = await client.storage.from(bucket).createSignedUrl(file.path, 300)
    if (signError) throw signError
    const { path: _path, ...meta } = file
    return { ...meta, url: link.signedUrl }
  }

  const [photo, documents] = await Promise.all([signed(data.photo), Promise.all(data.uploaded_files.map(signed))])
  const { bloodType: _privateBloodType, ...profile } = data.profile
  return { id: data.id, ...profile, photo, documents, theme: data.theme }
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
  const [photo, uploadedFiles] = await Promise.all([upload(record.photo), Promise.all(record.documents.map(upload))])
  const profile = publicPersonSchema.parse(record)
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
