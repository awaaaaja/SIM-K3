import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import './../server/config.js'
import { allPersonnel, filePath, getSettings } from '../server/database.js'

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) throw new Error('SUPABASE_URL dan SUPABASE_SECRET_KEY diperlukan di .env.local.')

const client = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const bucket = 'sim-k3-documents'
const personnel = allPersonnel()
const files = personnel.flatMap((person) => [person.photo, ...person.documents].filter(Boolean))

for (const person of personnel) {
  const rows = [
    { id: person.id, registration: person.registration, record: person, created_at: person.createdAt, updated_at: person.updatedAt },
  ]
  const { error } = await client.from('sim_k3_personnel').upsert(rows, { onConflict: 'id' })
  if (error) throw new Error(`${person.name}: ${error.message}`)
}

for (const file of files) {
  const contents = readFileSync(filePath(file))
  const { error } = await client.storage.from(bucket).upload(`personnel/${file.id}`, contents, {
    contentType: file.mime, upsert: true, cacheControl: '0',
  })
  if (error) throw new Error(`${file.name}: ${error.message}`)
}

const settings = getSettings()
const { error } = await client.from('sim_k3_settings').upsert({ id: 1, record: settings }, { onConflict: 'id' })
if (error) throw error

console.log(`${personnel.length} personel dan ${files.length} berkas dipindahkan ke Supabase ${SUPABASE_URL}.`)
