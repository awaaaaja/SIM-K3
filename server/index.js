import './config.js'
import { randomUUID } from 'node:crypto'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import express from 'express'
import multer from 'multer'
import { personSchema, publicPersonSchema, profilePath, uuidPattern } from '../shared/schema.js'
import { cloudClient, publishProfile, unpublishProfile } from './cloud.js'
import { detectedMime, makeBackup, restoreBackup } from './backup.js'
import { allPersonnel, fileContents, filePath, getPerson, getSettings, newRecord, removePerson, savePerson, saveSettings, transaction } from './database.js'

const app = express()
const publicApp = express()
const admin = express.Router()
const publicRoutes = express.Router()
const cloud = cloudClient()
const uploads = multer({ limits: { fileSize: 20 * 1024 * 1024, files: 11, fields: 4 } })
const dist = resolve('dist')
const locks = new Map()

function runForPerson(id, operation) {
  const previous = locks.get(id) ?? Promise.resolve()
  const next = previous.catch(() => {}).then(operation)
  locks.set(id, next)
  return next.finally(() => { if (locks.get(id) === next) locks.delete(id) })
}

function problem(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

function requirePerson(id, activeOnly = false) {
  const person = uuidPattern.test(id) && getPerson(id)
  if (!person || (activeOnly && person.archived)) throw problem('Personel tidak ditemukan.', 404)
  return person
}

function serialize(person, publicView = false) {
  const base = publicView ? `/api/public-files/${person.id}` : `/api/admin/personnel/${person.id}/files`
  const withUrl = (file) => file && { ...file, url: `${base}/${file.id}` }
  const files = { photo: withUrl(person.photo), documents: person.documents.map(withUrl) }
  if (!publicView) return { ...person, ...files }
  const { theme, publicBaseUrl } = getSettings()
  const profile = publicPersonSchema.parse(person)
  if (!theme.showBirth) Object.assign(profile, { birthDate: '', birthPlace: '' })
  const scanUrl = publicBaseUrl ? new URL(profilePath(person.id), publicBaseUrl).href : undefined
  return { id: person.id, ...profile, ...files, theme, scanUrl }
}

function sendFile(response, person, id, download) {
  const file = [person.photo, ...person.documents].find((entry) => entry?.id === id)
  if (!file) throw problem('Berkas tidak ditemukan.', 404)
  response.type(file.mime)
  response.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name).replaceAll("'", '%27')}`)
  response.sendFile(filePath(file))
}

function storeUploads(files, photo = false) {
  return files.map((upload) => {
    const mime = detectedMime(upload.buffer)
    if (!mime || (photo && mime === 'application/pdf')) throw problem(photo ? 'Foto harus berupa PNG atau JPG.' : 'Dokumen harus berupa PNG, JPG, atau PDF.')
    if (photo && upload.size > 5 * 1024 * 1024) throw problem('Ukuran foto maksimum 5 MB.')
    const name = Buffer.from(upload.originalname, 'latin1').toString('utf8').replace(/[\x00-\x1f\x7f]/g, '').slice(0, 255) || 'Berkas K3'
    return { file: { id: randomUUID(), name, mime, size: upload.size, uploadedAt: new Date().toISOString() }, contents: upload.buffer }
  })
}

function saveWithUploads(record, files) {
  const written = []
  try {
    for (const { file, contents } of files) {
      const path = filePath(file)
      writeFileSync(path, contents, { flag: 'wx' })
      written.push(path)
    }
    return savePerson(record)
  } catch (error) {
    for (const path of written) rmSync(path, { force: true })
    throw error
  }
}

async function publish(record) {
  if (!cloud) throw problem('Supabase belum dikonfigurasi.', 503)
  try {
    await publishProfile(cloud, record, getSettings(), fileContents)
  } catch (error) {
    console.error('Publikasi Supabase gagal:', error.message)
    throw problem('Publikasi Supabase gagal. Coba lagi.', 502)
  }
  return savePerson({ ...record, publishedAt: new Date().toISOString() })
}

async function revoke(record) {
  if (!record.publishedAt) return record
  if (!cloud) throw problem('Hubungkan Supabase untuk menarik publikasi.', 503)
  try {
    await unpublishProfile(cloud, record.id)
  } catch (error) {
    console.error('Penarikan publikasi gagal:', error.message)
    throw problem('Publikasi belum dapat ditarik. Coba lagi.', 502)
  }
  return savePerson({ ...record, publishedAt: null })
}

async function result(record) {
  if (record.publishedAt && !record.archived) {
    try { return serialize(await publish(record)) } catch { return { ...serialize(record), syncPending: true } }
  }
  return serialize(record)
}

publicRoutes.get('/public-profile', (req, res) => res.json(serialize(requirePerson(String(req.query.id ?? ''), true), true)))
publicRoutes.get('/public-files/:personId/:fileId', (req, res) => sendFile(res, requirePerson(req.params.personId, true), req.params.fileId, req.query.download === '1'))

admin.get('/bootstrap', (_req, res) => res.json({ personnel: allPersonnel().map((person) => serialize(person)), settings: getSettings(), cloudConfigured: Boolean(cloud) }))
admin.get('/personnel/:id', (req, res) => res.json(serialize(requirePerson(req.params.id))))
const personUploads = uploads.fields([{ name: 'photo', maxCount: 1 }, { name: 'documents', maxCount: 10 }])

admin.post('/personnel', personUploads, (req, res) => {
  const record = newRecord(JSON.parse(req.body.record ?? '{}'))
  const photos = storeUploads(req.files?.photo ?? [], true)
  const documents = storeUploads(req.files?.documents ?? [])
  record.photo = photos[0]?.file ?? null
  record.documents = documents.map(({ file }) => file)
  res.status(201).json(serialize(saveWithUploads(record, [...photos, ...documents])))
})

admin.put('/personnel/:id', personUploads, async (req, res) => {
  const changed = await runForPerson(req.params.id, async () => {
    const previous = requirePerson(req.params.id)
    const photos = storeUploads(req.files?.photo ?? [], true)
    const documents = storeUploads(req.files?.documents ?? [])
    if (previous.documents.length + documents.length > 50) throw problem('Maksimum 50 dokumen per personel.')
    const record = { ...previous, ...personSchema.parse(JSON.parse(req.body.record ?? '{}')), updatedAt: new Date().toISOString() }
    record.photo = photos[0]?.file ?? (req.body.removePhoto === 'true' ? null : previous.photo)
    record.documents = [...documents.map(({ file }) => file), ...previous.documents]
    saveWithUploads(record, [...photos, ...documents])
    if (previous.photo && previous.photo.id !== record.photo?.id) rmSync(filePath(previous.photo), { force: true })
    return result(record)
  })
  res.json(changed)
})

admin.post('/import', express.json({ limit: '8mb' }), (req, res) => {
  const rows = req.body.rows
  if (!Array.isArray(rows) || !rows.length || rows.length > 5000) throw problem('Impor harus berisi 1 hingga 5.000 baris.')
  const imported = []
  const errors = []
  transaction(() => {
    for (const [index, row] of rows.entries()) {
      try { imported.push(serialize(savePerson(newRecord(row.data)))) }
      catch (error) {
        if (error.name !== 'ZodError' && !String(error.message).includes('UNIQUE constraint failed')) throw error
        errors.push({ row: Number.isInteger(row.row) ? row.row : index + 2, message: friendlyError(error) })
      }
    }
  })
  res.json({ imported, errors })
})

admin.get('/personnel/:id/files/:fileId', (req, res) => sendFile(res, requirePerson(req.params.id), req.params.fileId, req.query.download === '1'))
admin.post('/personnel/:id/documents', uploads.array('documents', 10), async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => {
    const person = requirePerson(req.params.id)
    const documents = storeUploads(req.files ?? [])
    if (!documents.length || person.documents.length + documents.length > 50) throw problem('Pilih dokumen. Maksimum 50 dokumen per personel.')
    const record = { ...person, documents: [...documents.map(({ file }) => file), ...person.documents], updatedAt: new Date().toISOString() }
    return result(saveWithUploads(record, documents))
  }))
})

admin.delete('/personnel/:id/documents/:fileId', async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => {
    const person = requirePerson(req.params.id)
    const file = person.documents.find(({ id }) => id === req.params.fileId)
    if (!file) throw problem('Dokumen tidak ditemukan.', 404)
    const record = savePerson({ ...person, documents: person.documents.filter(({ id }) => id !== file.id), updatedAt: new Date().toISOString() })
    rmSync(filePath(file), { force: true })
    return result(record)
  }))
})

admin.patch('/personnel/:id/archive', express.json(), async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => {
    if (typeof req.body.archived !== 'boolean') throw problem('Status arsip tidak valid.')
    const person = requirePerson(req.params.id)
    const record = req.body.archived ? await revoke(person) : person
    return serialize(savePerson({ ...record, archived: req.body.archived, updatedAt: new Date().toISOString() }))
  }))
})

admin.delete('/personnel/:id', async (req, res) => {
  await runForPerson(req.params.id, async () => {
    const record = await revoke(requirePerson(req.params.id))
    removePerson(record.id)
    for (const file of [record.photo, ...record.documents].filter(Boolean)) rmSync(filePath(file), { force: true })
  })
  res.status(204).end()
})

admin.post('/personnel/:id/publish', async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => serialize(await publish(requirePerson(req.params.id, true)))))
})
admin.delete('/personnel/:id/publish', async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => serialize(await revoke(requirePerson(req.params.id)))))
})

admin.put('/settings', express.json(), (req, res) => res.json(saveSettings(req.body)))
admin.get('/backup', async (_req, res) => res.attachment(`sim-k3-backup-${new Date().toISOString().slice(0, 10)}.zip`).send(await makeBackup()))
admin.post('/backup', express.raw({ type: 'application/zip', limit: '512mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body)) throw problem('Pilih file ZIP backup SIM-K3.')
  if (locks.size) throw problem('Tunggu hingga perubahan personel selesai sebelum memulihkan backup.', 409)
  res.json({ restored: await restoreBackup(req.body) })
})

function friendlyError(error) {
  if (error.name === 'ZodError') return error.issues.map(({ path, message }) => `${path.length ? `${path.at(-1)} · ` : ''}${message}`).join(' ')
  if (String(error.message).includes('UNIQUE constraint failed')) return 'Nomor registrasi sudah terdaftar.'
  if (error.code === 'LIMIT_FILE_SIZE') return 'Ukuran dokumen maksimum 20 MB.'
  if (error instanceof SyntaxError) return 'Format data tidak valid.'
  return error.message || 'Terjadi kesalahan.'
}

function handleError(error, _req, res, next) {
  if (res.headersSent) return next(error)
  const duplicate = String(error.message).includes('UNIQUE constraint failed')
  const status = error.status || (duplicate ? 409 : 400)
  res.status(status).json({ error: friendlyError(error) })
}

for (const server of [app, publicApp]) {
  server.disable('x-powered-by')
  server.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    res.set('X-Content-Type-Options', 'nosniff')
    next()
  })
  server.use('/api', publicRoutes)
}

const localOrigins = new Set(['localhost', '127.0.0.1', '[::1]'])
app.use('/api/admin', (req, res, next) => {
  let valid = localOrigins.has(req.hostname) && req.headers['sec-fetch-site'] !== 'cross-site'
  if (valid && req.headers.origin) {
    try { valid = new URL(req.headers.origin).host === req.headers.host } catch { valid = false }
  }
  if (!valid) return res.status(403).json({ error: 'Panel admin tersedia pada perangkat lokal.' })
  next()
}, admin)

for (const server of [app, publicApp]) server.use('/api', (_req, res) => res.status(404).json({ error: 'Alamat API tidak ditemukan.' }))
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get('/{*path}', (_req, res) => res.sendFile(resolve(dist, 'index.html')))
  publicApp.use('/assets', express.static(resolve(dist, 'assets')))
  publicApp.get('/sim-k3.svg', (_req, res) => res.sendFile(resolve(dist, 'sim-k3.svg')))
  publicApp.get('/p/:id', (_req, res) => res.sendFile(resolve(dist, 'index.html')))
}
for (const server of [app, publicApp]) server.use(handleError)

const port = Number(process.env.PORT || 4310)
app.listen(port, '127.0.0.1', () => console.log(`SIM-K3 lokal: http://127.0.0.1:${port}`))
if (process.env.LAN_PORT) {
  publicApp.listen(Number(process.env.LAN_PORT), '0.0.0.0', () => console.log(`Halaman scan LAN aktif pada port ${process.env.LAN_PORT}.`))
}
