import './config.js'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import express from 'express'
import multer from 'multer'
import { certificateSchema, isPublicFile, newRecord, personSchema, profilePath, uuidPattern } from '../shared/schema.js'
import { cloudClient, cloudProfile, publishProfile, unpublishProfile } from './cloud.js'
import { detectedMime, makeBackup, restoreBackup } from './backup.js'
import * as store from './store.js'
import { login, logout, requireAdmin, sessionInfo } from './auth.js'

const app = express()
const publicApp = express()
const auth = express.Router()
const admin = express.Router()
const publicRoutes = express.Router()
const cloud = cloudClient()
const uploads = multer({ limits: { fileSize: 20 * 1024 * 1024, files: 11, fields: 4 } })
const dist = resolve('dist')
const locks = new Map()

const route = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next)

// Vercel sudah memberi req.body untuk JSON pada Node runtime. Parser Express
// hanya dipakai bila body belum tersedia, misalnya pada server lokal.
function jsonBody(limit) {
  const parser = express.json({ limit })
  return (req, res, next) => {
    if (req.body !== undefined) {
      if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
        try { req.body = JSON.parse(Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body) }
        catch { return next(Object.assign(new SyntaxError('Format data tidak valid.'), { status: 400 })) }
      }
      return next()
    }
    return parser(req, res, next)
  }
}

function rawBody(type, limit) {
  const parser = express.raw({ type, limit })
  return (req, res, next) => (Buffer.isBuffer(req.body) ? next() : parser(req, res, next))
}

function runForPerson(id, operation) {
  const previous = locks.get(id) ?? Promise.resolve()
  const next = previous.catch(() => {}).then(operation)
  locks.set(id, next)
  return next.finally(() => { if (locks.get(id) === next) locks.delete(id) })
}

function problem(message, status = 400) {
  return Object.assign(new Error(message), { status })
}

async function requirePerson(id, activeOnly = false) {
  const person = uuidPattern.test(id) ? await store.getPerson(id) : null
  if (!person || (activeOnly && person.archived)) throw problem('Personel tidak ditemukan.', 404)
  return person
}

function recordInput(value) {
  if (typeof value === 'string') return JSON.parse(value || '{}')
  return value ?? {}
}

function certificateInput(value) {
  if (value === undefined || value === null || value === '') return null
  return certificateSchema.parse(recordInput(value))
}

function asCertificate(file, certificate) {
  return { ...file, kind: 'certificate', certificate }
}

async function serialize(person, publicView = false) {
  // Mode lokal memakai profil publik sebagai pratinjau, jadi cukup profil aktif.
  // Di mode cloud pratinjau itu hanya boleh berasal dari baris publikasi.
  if (publicView && (person.archived || (cloud && !person.publishedAt))) {
    throw problem('Profil belum dibagikan atau telah diarsipkan.', 404)
  }
  const visible = publicView ? person.documents.filter(isPublicFile) : person.documents
  const [photo, documents] = await Promise.all([
    person.photo ? store.fileUrl(person.photo, person.id, { publicView }).then((url) => ({ ...person.photo, url })) : null,
    Promise.all(visible.map(async (file) => ({
      ...file,
      url: await store.fileUrl(file, person.id, { publicView }),
      downloadUrl: await store.fileUrl(file, person.id, { publicView, download: true }),
    }))),
  ])
  if (!publicView) return { ...person, photo, documents }
  const { theme, publicBaseUrl } = await store.getSettings()
  const profile = personSchema.parse(person)
  if (!theme.showBirth) Object.assign(profile, { birthDate: '', birthPlace: '' })
  const scanUrl = publicBaseUrl ? new URL(profilePath(person.id), publicBaseUrl).href : undefined
  return { id: person.id, ...profile, photo, documents, theme, scanUrl }
}

async function sendFile(response, person, id, download, publicView = false) {
  if (publicView && (person.archived || (cloud && !person.publishedAt))) {
    throw problem('Profil belum dibagikan atau telah diarsipkan.', 404)
  }
  const file = [person.photo, ...person.documents].find((entry) => entry?.id === id)
  if (!file) throw problem('Berkas tidak ditemukan.', 404)
  // Akses langsung ke berkas publik juga harus menghormati visibilitas sertifikat.
  if (publicView && !isPublicFile(file)) throw problem('Berkas tidak ditemukan.', 404)
  if (store.mode === 'cloud') return response.redirect(302, await store.fileUrl(file, person.id, { download, publicView }))
  response.type(file.mime)
  response.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name).replaceAll("'", '%27')}`)
  response.sendFile(store.localPath(file))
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

async function directUploads(input, photo = false) {
  if (input === undefined || input === null) return []
  const list = Array.isArray(input) ? input : [input]
  if (!list.length) return []
  if (list.length > (photo ? 1 : 10)) throw problem(photo ? 'Pilih satu foto.' : 'Pilih maksimal 10 dokumen setiap kali menyimpan.')
  return Promise.all(list.map((file) => store.verifyUpload(file, photo)))
}

async function saveWithUploads(record, files) {
  const written = []
  try {
    for (const { file, contents } of files) {
      await store.writeFile(file, contents, { exclusive: true })
      written.push(file)
    }
    return await store.savePerson(record)
  } catch (error) {
    for (const file of written) await store.removeFile(file).catch(() => {})
    throw error
  }
}

async function publish(record) {
  if (!cloud) throw problem('Supabase belum dikonfigurasi.', 503)
  try {
    await publishProfile(cloud, record, await store.getSettings(), store.readFile)
  } catch (error) {
    console.error('Publikasi Supabase gagal:', error.message)
    throw problem('Publikasi Supabase gagal. Coba lagi.', 502)
  }
  return store.savePerson({ ...record, publishedAt: new Date().toISOString() })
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
  return store.savePerson({ ...record, publishedAt: null })
}

async function result(record) {
  if (record.publishedAt && !record.archived) {
    try { return serialize(await publish(record)) } catch { return { ...(await serialize(record)), syncPending: true } }
  }
  return serialize(record)
}

publicRoutes.get('/public-profile', route(async (req, res) => {
  const id = String(req.query.id ?? '')
  if (cloud) {
    // Pada mode cloud, profil publik hanya dibaca dari baris publikasi Supabase.
    const profile = uuidPattern.test(id) ? await cloudProfile(cloud, id) : null
    if (!profile) throw problem('Profil belum dibagikan atau telah diarsipkan.', 404)
    return res.json(profile)
  }
  res.json(await serialize(await requirePerson(id), true))
}))
publicRoutes.get('/public-files/:personId/:fileId', route(async (req, res) => sendFile(res, await requirePerson(req.params.personId, true), req.params.fileId, req.query.download === '1', true)))

auth.get('/session', (req, res) => res.json(sessionInfo(req)))
auth.post('/login', jsonBody('16kb'), route((req, res) => login(req, res)))
auth.post('/logout', (req, res) => logout(req, res))

admin.use(jsonBody('10mb'))

admin.get('/bootstrap', route(async (_req, res) => {
  const [personnel, settings] = await Promise.all([store.listPersonnel(), store.getSettings()])
  res.json({
    personnel: await Promise.all(personnel.map((person) => serialize(person))),
    settings,
    cloudConfigured: Boolean(cloud),
    mode: store.mode,
    uploadMode: store.uploadMode,
  })
}))
admin.get('/personnel/:id', route(async (req, res) => res.json(await serialize(await requirePerson(req.params.id)))))

const personUploads = uploads.fields([{ name: 'photo', maxCount: 1 }, { name: 'documents', maxCount: 10 }])

admin.post('/uploads/sign', route(async (req, res) => {
  const { name, mime, size, kind } = req.body ?? {}
  res.json(await store.signUpload({ name, mime, size, kind }))
}))

admin.post('/personnel', personUploads, route(async (req, res) => {
  const record = newRecord(recordInput(req.body.record))
  if (req.is('application/json')) {
    record.photo = (await directUploads(req.body.photo, true))[0] ?? null
    record.documents = await directUploads(req.body.documents)
    await store.savePerson(record)
  } else {
    const photos = storeUploads(req.files?.photo ?? [], true)
    const documents = storeUploads(req.files?.documents ?? [])
    record.photo = photos[0]?.file ?? null
    record.documents = documents.map(({ file }) => file)
    await saveWithUploads(record, [...photos, ...documents])
  }
  res.status(201).json(await serialize(record))
}))

admin.put('/personnel/:id', personUploads, route(async (req, res) => {
  const changed = await runForPerson(req.params.id, async () => {
    const previous = await requirePerson(req.params.id)
    const record = { ...previous, ...personSchema.parse(recordInput(req.body.record)), updatedAt: new Date().toISOString() }
    if (req.is('application/json')) {
      const photos = await directUploads(req.body.photo, true)
      const documents = await directUploads(req.body.documents)
      if (previous.documents.length + documents.length > 50) throw problem('Maksimum 50 dokumen per personel.')
      const removePhoto = req.body.removePhoto === true || req.body.removePhoto === 'true'
      record.photo = photos[0] ?? (removePhoto ? null : previous.photo)
      record.documents = [...documents, ...previous.documents]
      await store.savePerson(record)
    } else {
      const photos = storeUploads(req.files?.photo ?? [], true)
      const documents = storeUploads(req.files?.documents ?? [])
      if (previous.documents.length + documents.length > 50) throw problem('Maksimum 50 dokumen per personel.')
      record.photo = photos[0]?.file ?? (req.body.removePhoto === 'true' ? null : previous.photo)
      record.documents = [...documents.map(({ file }) => file), ...previous.documents]
      await saveWithUploads(record, [...photos, ...documents])
    }
    if (previous.photo && previous.photo.id !== record.photo?.id) await store.removeFile(previous.photo).catch(() => {})
    return result(record)
  })
  res.json(changed)
}))

admin.post('/import', route(async (req, res) => {
  const rows = req.body.rows
  if (!Array.isArray(rows) || !rows.length || rows.length > 5000) throw problem('Impor harus berisi 1 hingga 5.000 baris.')
  const imported = []
  const errors = []
  for (const [index, row] of rows.entries()) {
    try { imported.push(await serialize(await store.savePerson(newRecord(row.data)))) }
    catch (error) {
      if (error.name !== 'ZodError' && error.code !== '23505' && !String(error.message).includes('UNIQUE constraint failed')) throw error
      errors.push({ row: Number.isInteger(row.row) ? row.row : index + 2, message: friendlyError(error) })
    }
  }
  res.json({ imported, errors })
}))

admin.get('/personnel/:id/files/:fileId', route(async (req, res) => sendFile(res, await requirePerson(req.params.id), req.params.fileId, req.query.download === '1')))
admin.post('/personnel/:id/documents', uploads.array('documents', 10), route(async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => {
    const person = await requirePerson(req.params.id)
    const certificate = certificateInput(req.body.certificate)
    let record
    if (req.is('application/json')) {
      let documents = await directUploads(req.body.documents)
      if (!documents.length || person.documents.length + documents.length > 50) throw problem('Pilih dokumen. Maksimum 50 dokumen per personel.')
      if (certificate) {
        if (documents.length !== 1) throw problem('Unggah sertifikat satu per satu.')
        documents = documents.map((file) => asCertificate(file, certificate))
      }
      record = { ...person, documents: [...documents, ...person.documents], updatedAt: new Date().toISOString() }
      await store.savePerson(record)
    } else {
      let documents = storeUploads(req.files ?? [])
      if (!documents.length || person.documents.length + documents.length > 50) throw problem('Pilih dokumen. Maksimum 50 dokumen per personel.')
      if (certificate) {
        if (documents.length !== 1) throw problem('Unggah sertifikat satu per satu.')
        documents = documents.map(({ file, contents }) => ({ file: asCertificate(file, certificate), contents }))
      }
      record = { ...person, documents: [...documents.map(({ file }) => file), ...person.documents], updatedAt: new Date().toISOString() }
      await saveWithUploads(record, documents)
    }
    return result(record)
  }))
}))

admin.patch('/personnel/:id/documents/:fileId', route(async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => {
    const person = await requirePerson(req.params.id)
    const current = person.documents.find(({ id }) => id === req.params.fileId)
    if (!current) throw problem('Dokumen tidak ditemukan.', 404)
    if (req.body.certificate === undefined) throw problem('Data sertifikat tidak ditemukan.')
    const certificate = certificateSchema.parse({ ...(current.certificate ?? {}), ...recordInput(req.body.certificate) })
    const file = asCertificate(current, certificate)
    const record = {
      ...person,
      documents: person.documents.map((item) => item.id === file.id ? file : item),
      updatedAt: new Date().toISOString(),
    }
    await store.savePerson(record)
    return result(record)
  }))
}))
admin.delete('/personnel/:id/documents/:fileId', route(async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => {
    const person = await requirePerson(req.params.id)
    const file = person.documents.find(({ id }) => id === req.params.fileId)
    if (!file) throw problem('Dokumen tidak ditemukan.', 404)
    const record = await store.savePerson({ ...person, documents: person.documents.filter(({ id }) => id !== file.id), updatedAt: new Date().toISOString() })
    await store.removeFile(file).catch((error) => console.error('Hapus berkas gagal:', error.message))
    return result(record)
  }))
}))

admin.patch('/personnel/:id/archive', route(async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => {
    if (typeof req.body.archived !== 'boolean') throw problem('Status arsip tidak valid.')
    const person = await requirePerson(req.params.id)
    const record = req.body.archived ? await revoke(person) : person
    return serialize(await store.savePerson({ ...record, archived: req.body.archived, updatedAt: new Date().toISOString() }))
  }))
}))

admin.delete('/personnel/:id', route(async (req, res) => {
  await runForPerson(req.params.id, async () => {
    const record = await revoke(await requirePerson(req.params.id))
    await store.removePerson(record.id)
    await Promise.allSettled([record.photo, ...record.documents].filter(Boolean).map((file) => store.removeFile(file)))
  })
  res.status(204).end()
}))

admin.post('/personnel/:id/publish', route(async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => serialize(await publish(await requirePerson(req.params.id, true)))))
}))
admin.delete('/personnel/:id/publish', route(async (req, res) => {
  res.json(await runForPerson(req.params.id, async () => serialize(await revoke(await requirePerson(req.params.id)))))
}))

admin.put('/settings', route(async (req, res) => res.json(await store.saveSettings(req.body))))
admin.get('/backup', route(async (_req, res) => res.attachment(`sim-k3-backup-${new Date().toISOString().slice(0, 10)}.zip`).send(await makeBackup())))
admin.post('/backup', rawBody('application/zip', '512mb'), route(async (req, res) => {
  if (!Buffer.isBuffer(req.body)) throw problem('Pilih file ZIP backup SIM-K3.')
  if (locks.size) throw problem('Tunggu hingga perubahan personel selesai sebelum memulihkan backup.', 409)
  res.json({ restored: await restoreBackup(req.body) })
}))

function friendlyError(error) {
  if (error.name === 'ZodError') return error.issues.map(({ path, message }) => `${path.length ? `${path.at(-1)} · ` : ''}${message}`).join(' ')
  if (error.code === '23505' || String(error.message).includes('UNIQUE constraint failed') || /duplicate key/i.test(error.message ?? '')) return 'Nomor registrasi sudah terdaftar.'
  if (error.code === 'LIMIT_FILE_SIZE') return 'Ukuran dokumen maksimum 20 MB.'
  if (error instanceof SyntaxError) return 'Format data tidak valid.'
  return error.message || 'Terjadi kesalahan.'
}

function handleError(error, _req, res, next) {
  if (res.headersSent) return next(error)
  const duplicate = error.code === '23505' || String(error.message).includes('UNIQUE constraint failed') || /duplicate key/i.test(error.message ?? '')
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

app.use('/api/admin', auth)
app.use('/api/admin', requireAdmin, admin)

for (const server of [app, publicApp]) server.use('/api', (_req, res) => res.status(404).json({ error: 'Alamat API tidak ditemukan.' }))
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get('/{*path}', (_req, res) => res.sendFile(resolve(dist, 'index.html')))
  publicApp.use('/assets', express.static(resolve(dist, 'assets')))
  publicApp.get('/sim-k3.svg', (_req, res) => res.sendFile(resolve(dist, 'sim-k3.svg')))
  publicApp.get('/p/:id', (_req, res) => res.sendFile(resolve(dist, 'index.html')))
}
for (const server of [app, publicApp]) server.use(handleError)

if (!process.env.VERCEL) {
  const port = Number(process.env.PORT || 4310)
  app.listen(port, '127.0.0.1', () => console.log(`SIM-K3 lokal: http://127.0.0.1:${port}`))
  if (process.env.LAN_PORT) {
    publicApp.listen(Number(process.env.LAN_PORT), '0.0.0.0', () => console.log(`Halaman scan LAN aktif pada port ${process.env.LAN_PORT}.`))
  }
}

export default app
