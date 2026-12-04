<script setup>
import { ref, watch } from 'vue'
import { Download, FileSpreadsheet, Upload } from 'lucide-vue-next'
import { fields } from '../../shared/schema.js'
import { api, download, json } from '../lib.js'
import { useAdmin } from '../store.js'
import UiButton from './UiButton.vue'
import UiDialog from './UiDialog.vue'

const props = defineProps({ open: Boolean })
const emit = defineEmits(['update:open'])
const store = useAdmin()
const selected = ref(null)
const busy = ref(false)
const error = ref('')
const result = ref(null)
const normalize = (value) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')
const aliases = new Map(fields.flatMap(([key, label]) => [[normalize(key), key], [normalize(label), key]]))
aliases.set('nama', 'name')
aliases.set('noregistrasi', 'registration')

watch(() => props.open, (open) => { if (!open) { selected.value = null; error.value = ''; result.value = null } })

function template() {
  const columns = fields.map(([, label]) => label).join(',')
  download(new Blob([`\uFEFF${columns}\r\n`], { type: 'text/csv;charset=utf-8' }), 'template-impor-personel.csv')
}

function csvRows(text) {
  const source = text.replace(/^\uFEFF/, '')
  const firstLine = source.split(/\r?\n/, 1)[0]
  const separator = firstLine.includes(';') && !firstLine.includes(',') ? ';' : ','
  const rows = []
  let row = [], cell = '', quoted = false
  for (let i = 0; i < source.length; i += 1) {
    const character = source[i]
    if (character === '"') {
      if (quoted && source[i + 1] === '"') { cell += '"'; i += 1 }
      else quoted = !quoted
    } else if (!quoted && character === separator) {
      row.push(cell); cell = ''
    } else if (!quoted && (character === '\n' || character === '\r')) {
      if (character === '\r' && source[i + 1] === '\n') i += 1
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += character
  }
  if (quoted) throw new Error('Kutipan dalam CSV tidak lengkap.')
  if (row.length || cell) rows.push([...row, cell])
  return rows
}

function dateValue(value) {
  if (!value) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(Date.UTC(1899, 11, 30) + value * 86400000).toISOString().slice(0, 10)
  const text = String(value).trim()
  const match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  return match ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}` : text
}

async function runImport() {
  if (!selected.value || busy.value) return
  busy.value = true
  error.value = ''
  result.value = null
  try {
    const file = selected.value
    if (file.size > 15 * 1024 * 1024) throw new Error('Ukuran file impor maksimum 15 MB.')
    const data = /\.xlsx$/i.test(file.name) ? await (await import('read-excel-file')).default(file) : csvRows(await file.text())
    const [headers = [], ...records] = data
    const keys = headers.map((header) => aliases.get(normalize(header)))
    if (!keys.includes('name') || !keys.includes('registration')) throw new Error('Kolom Nama lengkap dan Nomor registrasi diperlukan.')
    const rows = records.flatMap((row, index) => {
      if (row.every((value) => value === null || value === undefined || String(value).trim() === '')) return []
      const person = {}
      keys.forEach((key, i) => {
        if (key) person[key] = key === 'birthDate' || key === 'expiryDate' ? dateValue(row[i]) : String(row[i] ?? '').trim()
      })
      return [{ row: index + 2, data: person }]
    })
    result.value = await api('/api/admin/import', json('POST', { rows }))
    for (const person of result.value.imported) store.upsert(person)
  } catch (exception) { error.value = exception.message }
  finally { busy.value = false }
}
</script>

<template>
  <UiDialog :open="open" title="Impor Data Personel" description="Unggah lembar pertama Excel (.xlsx) atau file CSV. Gunakan satu baris untuk setiap personel." @update:open="!busy && emit('update:open', $event)">
    <div class="stack">
      <div class="file-picker"><FileSpreadsheet :size="27" /><label for="import-file">{{ selected?.name || 'Pilih file Excel atau CSV' }}</label><input id="import-file" type="file" accept=".xlsx,.csv" @change="selected = $event.target.files[0]" /></div>
      <button class="text-button" @click="template"><Download :size="16" /> Unduh template kolom</button>
      <p v-if="error" class="feedback-error" role="alert">{{ error }}</p>
      <div v-if="result" class="import-result" role="status"><strong>{{ result.imported.length }} personel diimpor</strong><p v-if="result.errors.length">{{ result.errors.length }} baris dilewati.</p><ul v-if="result.errors.length"><li v-for="item in result.errors" :key="item.row">Baris {{ item.row }} · {{ item.message }}</li></ul></div>
    </div>
    <div class="dialog-actions"><UiButton variant="outline" :disabled="busy" @click="emit('update:open', false)">Tutup</UiButton><UiButton :disabled="!selected || busy || !!result" @click="runImport"><Upload :size="17" /> {{ busy ? 'Mengimpor…' : 'Impor personel' }}</UiButton></div>
  </UiDialog>
</template>
