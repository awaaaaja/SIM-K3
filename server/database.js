import { randomUUID } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { defaultSettings, personSchema, settingsSchema } from '../shared/schema.js'
import { dataDir, fileDir } from './config.js'

mkdirSync(fileDir, { recursive: true })
export const db = new DatabaseSync(join(dataDir, 'sim-k3.sqlite'))
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS personnel (id TEXT PRIMARY KEY, registration TEXT NOT NULL COLLATE NOCASE UNIQUE, record TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), record TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY);
`)

export function transaction(callback) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = callback()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function newRecord(input, id = randomUUID()) {
  const now = new Date().toISOString()
  return { ...personSchema.parse(input), id, photo: null, documents: [], archived: false, publishedAt: null, createdAt: now, updatedAt: now }
}

export function getPerson(id) {
  const row = db.prepare('SELECT record FROM personnel WHERE id = ?').get(id)
  return row ? JSON.parse(row.record) : null
}

export function allPersonnel() {
  return db.prepare('SELECT record FROM personnel ORDER BY rowid DESC').all().map(({ record }) => JSON.parse(record))
}

export function savePerson(person) {
  db.prepare(`INSERT INTO personnel (id, registration, record) VALUES (?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET registration = excluded.registration, record = excluded.record`)
    .run(person.id, person.registration, JSON.stringify(person))
  return person
}

export function removePerson(id) {
  db.prepare('DELETE FROM personnel WHERE id = ?').run(id)
}

export function getSettings() {
  const row = db.prepare('SELECT record FROM settings WHERE id = 1').get()
  return row ? JSON.parse(row.record) : { ...defaultSettings, publicBaseUrl: process.env.PUBLIC_BASE_URL || '' }
}

export function saveSettings(value) {
  const settings = settingsSchema.parse(value)
  settings.publicBaseUrl = settings.publicBaseUrl.replace(/\/$/, '')
  db.prepare('INSERT INTO settings VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET record = excluded.record').run(JSON.stringify(settings))
  return settings
}

export const filePath = (file) => join(fileDir, file.id)
export const fileContents = (file) => readFileSync(filePath(file))

function dateFromToday(days) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

if (!db.prepare("SELECT 1 FROM app_meta WHERE key = 'initialized'").get()) {
  transaction(() => {
    if (process.env.SIM_K3_SEED !== '0') {
      const samples = [
        ['Muhammad Rizky Pratama', 'Ahli K3 Umum', 'Pengawasan K3', 'Ahli K3', 'PK3-20261123006', 'Umum', 130],
        ['Siti Nur Aisyah', 'Petugas P3K', 'Pertolongan Pertama', 'Petugas P3K', 'PK3-20261123005', 'Dasar', -5],
        ['Dimas Aditya Putra', 'Teknisi', 'Instalasi Listrik', 'Teknisi K3 Listrik', 'PK3-20261123004', 'Tingkat 1', 63],
        ['Nadia Putri Maharani', 'Pengawas', 'Konstruksi', 'Pengawas K3 Konstruksi', 'PK3-20261123003', 'Madya', 24],
        ['Bagus Setiawan', 'Operator', 'Forklift', 'Operator Pesawat Angkat', 'PK3-20261123002', 'Kelas II', 12],
      ]
      for (const [name, personnelType, equipmentType, classification, registration, grade, days] of samples) {
        savePerson({ ...newRecord({ name, personnelType, equipmentType, classification, registration, grade, expiryDate: dateFromToday(days) }), demo: true })
      }
      const demo = newRecord({
        name: 'Haikal Fatwa Rachmansyah', birthPlace: 'Padang', birthDate: '2002-10-21', bloodType: 'O',
        personnelType: 'Pekerja', equipmentType: 'Di Ketinggian', classification: 'Tenaga Kerja Pada Ketinggian',
        registration: 'PK3-20261123001', grade: 'Tingkat 2', expiryDate: '2031-10-21',
      }, '0eaee530-5cb1-4be1-ab41-f5c3d7776bb3')
      const poster = new URL('../Indonesian Safety Personnel Demo Poster.png', import.meta.url)
      if (existsSync(poster)) {
        const file = { id: '4f42b363-c84a-431c-bdd0-0dc917176cdb', name: 'Dokumen K3 Demo.png', mime: 'image/png', size: readFileSync(poster).length, uploadedAt: demo.createdAt }
        copyFileSync(poster, filePath(file))
        demo.documents.push(file)
      }
      savePerson({ ...demo, demo: true })
    }
    db.prepare('INSERT INTO app_meta VALUES (?)').run('initialized')
  })
}
