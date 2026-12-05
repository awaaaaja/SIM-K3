import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { credentialValue } from '../server/config.js'

const credentials = readFileSync(new URL('../Kredensial.md', import.meta.url), 'utf8')
const accessToken = credentialValue(credentials, 'Access_token')
const secret = credentialValue(credentials, 'Secret_keys')
if (!accessToken || !secret) throw new Error('Access_token dan Secret_keys diperlukan di Kredensial.md.')

async function management(path, options = {}) {
  const response = await fetch(`https://api.supabase.com/v1${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  })
  if (!response.ok) throw new Error(`Supabase Management API mengembalikan HTTP ${response.status}.`)
  return response.json()
}

const projects = await management('/projects')
const project = projects.find(({ id }) => id === process.env.SUPABASE_PROJECT_REF)
  ?? (projects.length === 1 ? projects[0] : null)
if (!project) throw new Error('Isi SUPABASE_PROJECT_REF untuk memilih proyek Supabase.')
const url = `https://${project.id}.supabase.co`
const health = await fetch(`${url}/rest/v1/`, { headers: { apikey: secret } })
if (!health.ok) throw new Error(`Secret_keys tidak cocok dengan proyek ${project.name} (HTTP ${health.status}).`)

const migrations = readdirSync(new URL('../supabase/migrations/', import.meta.url))
  .filter((name) => name.endsWith('.sql'))
  .sort()
for (const name of migrations) {
  const query = readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8')
  await management(`/projects/${project.id}/database/query`, { method: 'POST', body: JSON.stringify({ query }) })
  console.log(`Migrasi ${name} diterapkan.`)
}
const envFile = new URL('../.env.local', import.meta.url)
const existing = existsSync(envFile) ? readFileSync(envFile, 'utf8') : ''
const retained = existing.split(/\r?\n/).filter((line) => line && !/^(SUPABASE_URL|SUPABASE_SECRET_KEY)=/.test(line))
writeFileSync(envFile, [...retained, `SUPABASE_URL=${url}`, `SUPABASE_SECRET_KEY=${secret}`, ''].join('\n'), { mode: 0o600 })
console.log(`Migrasi SIM-K3 diterapkan pada proyek Supabase ${project.name}. Konfigurasi server disimpan di .env.local.`)
