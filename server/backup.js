import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import JSZip from 'jszip'
import { z } from 'zod'
import { fileSchema, personSchema, settingsSchema } from '../shared/schema.js'
import { allPersonnel, filePath, getPerson, getSettings, savePerson, saveSettings, transaction } from './database.js'

const backupSchema = z.object({
  version: z.literal(1), settings: settingsSchema,
  personnel: z.array(personSchema.extend({
    id: z.uuid(), demo: z.boolean().optional(), archived: z.boolean(),
    publishedAt: z.iso.datetime().nullable(), createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
    photo: fileSchema.nullable(), documents: z.array(fileSchema).max(50),
  })).max(10000),
})

const filesOf = (person) => [person.photo, ...person.documents].filter(Boolean)

export function detectedMime(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png'
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  if (bytes.subarray(0, 5).toString() === '%PDF-') return 'application/pdf'
  return null
}

export async function makeBackup() {
  const personnel = allPersonnel()
  const zip = new JSZip()
  zip.file('sim-k3.json', JSON.stringify({ version: 1, settings: getSettings(), personnel }, null, 2))
  for (const person of personnel) {
    for (const file of filesOf(person)) zip.file(`files/${file.id}`, readFileSync(filePath(file)))
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

export async function restoreBackup(bytes) {
  const zip = await JSZip.loadAsync(bytes).catch(() => { throw new Error('File backup ZIP tidak valid.') })
  const manifest = zip.file('sim-k3.json')
  if (!manifest) throw new Error('File sim-k3.json tidak ditemukan di dalam backup.')
  const backup = backupSchema.parse(JSON.parse(await manifest.async('string')))
  const files = new Map()
  let total = 0
  for (const person of backup.personnel) {
    for (const file of filesOf(person)) {
      const entry = zip.file(`files/${file.id}`)
      if (!entry) throw new Error(`Berkas ${file.name} tidak ditemukan di dalam backup.`)
      if (files.has(file.id)) throw new Error('Backup memiliki ID berkas ganda.')
      const contents = await entry.async('nodebuffer')
      total += contents.length
      if (total > 512 * 1024 * 1024 || contents.length !== file.size || detectedMime(contents) !== file.mime) throw new Error(`Berkas ${file.name} tidak valid.`)
      files.set(file.id, contents)
    }
  }
  const created = []
  try {
    transaction(() => {
      const ids = new Set()
      for (const person of backup.personnel) {
        if (ids.has(person.id)) throw new Error('Backup memiliki ID personel ganda.')
        ids.add(person.id)
        const existing = getPerson(person.id)
        if (existing?.publishedAt && person.archived) throw new Error(`Tarik publikasi ${existing.name} sebelum memulihkan arsipnya.`)
        savePerson({ ...person, publishedAt: existing?.publishedAt ?? null, updatedAt: new Date().toISOString() })
      }
      saveSettings(backup.settings)
      for (const [id, contents] of files) {
        const path = filePath({ id })
        if (existsSync(path)) {
          if (!readFileSync(path).equals(contents)) throw new Error('Isi berkas bertentangan dengan ID berkas yang sudah ada.')
        } else {
          writeFileSync(path, contents, { flag: 'wx' })
          created.push(path)
        }
      }
    })
  } catch (error) {
    for (const path of created) rmSync(path, { force: true })
    throw error
  }
  return backup.personnel.length
}
