import { cloudClient, cloudProfile } from '../server/cloud.js'
import { uuidPattern } from '../shared/schema.js'

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'private, no-store')
  if (request.method !== 'GET') return response.status(405).json({ error: 'Metode tidak diizinkan.' })
  const id = request.query.id
  if (typeof id !== 'string' || !uuidPattern.test(id)) return response.status(404).json({ error: 'Profil tidak ditemukan.' })
  const client = cloudClient()
  if (!client) return response.status(503).json({ error: 'Layanan profil publik belum dikonfigurasi.' })
  try {
    const profile = await cloudProfile(client, id)
    return profile ? response.json(profile) : response.status(404).json({ error: 'Profil belum dibagikan atau telah diarsipkan.' })
  } catch {
    return response.status(502).json({ error: 'Profil tidak dapat dimuat. Coba lagi sebentar.' })
  }
}
