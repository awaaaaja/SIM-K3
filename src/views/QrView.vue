<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ChevronDown, Copy, Download, Eye, FolderArchive, IdCard, Monitor, QrCode, Search, Smartphone } from 'lucide-vue-next'
import QRCode from 'qrcode'
import { download, fileSlug, scanHref } from '../lib.js'
import { useAdmin } from '../store.js'
import Heading from '../components/Heading.vue'
import PersonAvatar from '../components/PersonAvatar.vue'
import UiButton from '../components/UiButton.vue'
import UiDialog from '../components/UiDialog.vue'

const route = useRoute(), store = useAdmin()
const isBulk = computed(() => route.path.endsWith('/bulk'))
const people = computed(() => store.personnel.filter((person) => !person.archived))
const id = ref(people.value.some((person) => person.id === route.query.id) ? route.query.id : people.value[0]?.id || '')
const person = computed(() => people.value.find((entry) => entry.id === id.value))
const url = computed(() => person.value ? scanHref(person.value.id, store.settings.publicBaseUrl) : '')
const isInternet = computed(() => /^https:\/\//.test(store.settings.publicBaseUrl))
const qr = ref(''), error = ref(''), preview = ref(false), device = ref('mobile'), busy = ref(false), current = ref(0)
const formats = ['PNG', 'SVG']
const format = ref('PNG'), search = ref(''), checked = ref(new Set())
const filtered = computed(() => people.value.filter((entry) => `${entry.name} ${entry.registration}`.toLowerCase().includes(search.value.trim().toLowerCase())))
const allChecked = computed(() => filtered.value.length > 0 && filtered.value.every(({ id: key }) => checked.value.has(key)))
const options = { errorCorrectionLevel: 'M', margin: 4, width: 800, color: { dark: '#0a1830', light: '#ffffff' } }

watch(url, async (value, _old, onCleanup) => {
  let cancelled = false
  onCleanup(() => { cancelled = true })
  qr.value = ''
  if (!value) return
  try { const image = await QRCode.toDataURL(value, options); if (!cancelled) qr.value = image }
  catch { if (!cancelled) error.value = 'QR tidak dapat dibuat untuk alamat ini.' }
}, { immediate: true })

async function copy() {
  try { await navigator.clipboard.writeText(url.value); store.notify('Tautan QR disalin.') }
  catch { store.notify('Salin tautan dari kolom alamat QR.', 'warning') }
}

async function qrData(address, type) {
  if (type === 'SVG') return { data: await QRCode.toString(address, { ...options, type: 'svg' }), base64: false }
  const encoded = await QRCode.toDataURL(address, options)
  return { data: encoded.slice(encoded.indexOf(',') + 1), base64: true }
}

async function single(type) {
  try {
    const { data, base64 } = await qrData(url.value, type)
    const blob = base64 ? new Blob([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))], { type: 'image/png' }) : new Blob([data], { type: 'image/svg+xml' })
    download(blob, `${fileSlug(person.value.registration)}.${type.toLowerCase()}`)
  } catch { error.value = 'Unduhan QR gagal dibuat.' }
}

function selectAll() {
  const next = new Set(checked.value)
  for (const entry of filtered.value) if (allChecked.value) next.delete(entry.id); else next.add(entry.id)
  checked.value = next
}

async function bulk() {
  const selected = people.value.filter(({ id: key }) => checked.value.has(key))
  if (!selected.length || busy.value) return
  const type = format.value
  const origin = store.settings.publicBaseUrl
  busy.value = true
  current.value = 0
  error.value = ''
  try {
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    for (let i = 0; i < selected.length; i += 8) {
      await Promise.all(selected.slice(i, i + 8).map(async (entry) => {
        const { data, base64 } = await qrData(scanHref(entry.id, origin), type)
        zip.file(`${fileSlug(entry.registration)}-${entry.id.slice(0, 8)}.${type.toLowerCase()}`, data, { base64 })
        current.value += 1
      }))
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    download(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `sim-k3-qr-${type.toLowerCase()}.zip`)
    store.notify(`${selected.length} QR dikemas dalam ZIP.`)
  } catch { error.value = 'ZIP tidak dapat dibuat. Coba kembali.' }
  finally { busy.value = false }
}
</script>

<template>
  <Heading :title="isBulk ? 'Generate QR Massal' : 'QR Generator'" :description="isBulk ? 'Pilih personel dan unduh QR mereka dalam satu ZIP.' : 'Buat dan unduh QR unik untuk masing-masing personel.'"><UiButton v-if="!isBulk" to="/qr-generator/bulk" variant="outline"><FolderArchive :size="18" /> Generate Massal</UiButton><UiButton v-else to="/qr-generator" variant="outline"><QrCode :size="18" /> QR Per Personel</UiButton></Heading>
  <div v-if="!isBulk" class="detail-layout qr-layout">
    <section class="panel side-panel qr-settings">
      <h2>Pilih Personel</h2><label class="field"><span>Personel aktif</span><span class="select-wrap"><select v-model="id"><option value="" disabled>Pilih personel</option><option v-for="entry in people" :key="entry.id" :value="entry.id">{{ entry.name }} · {{ entry.registration }}</option></select><ChevronDown :size="16" /></span></label>
      <template v-if="person">
        <div class="qr-person"><PersonAvatar :person="person" :size="46" /><span><strong>{{ person.name }}</strong><small>{{ person.registration }}</small></span></div>
        <label class="field"><span>Alamat QR</span><span class="copy-field"><input :value="url" readonly @focus="$event.target.select()" /><button class="icon-button" aria-label="Salin tautan" @click="copy"><Copy :size="17" /></button></span></label>
        <p v-if="isInternet && !person.publishedAt" class="feedback-info">Publikasikan profil dari detail personel agar tautan ini dapat diakses lewat internet.</p><p v-else-if="!store.settings.publicBaseUrl" class="feedback-info">QR memakai alamat perangkat ini. Atur domain pemindaian di Pengaturan untuk membuka dari perangkat lain.</p>
        <div class="wrap-actions"><UiButton variant="outline" @click="preview = true"><Eye :size="17" /> Preview Hasil Scan</UiButton><UiButton :to="`/personnel/${person.id}/card`"><IdCard :size="17" /> Generate Card</UiButton><UiButton :to="`/personnel/${person.id}/detail`" variant="ghost">Detail Personel</UiButton></div>
      </template>
      <p v-else>Tambahkan personel untuk membuat QR.</p>
    </section>
    <section class="panel qr-output"><h2>QR Personel</h2><div class="qr-paper"><img v-if="qr" :src="qr" alt="QR Code profil personel" /><QrCode v-else :size="96" :stroke-width="1" /></div><div class="wrap-actions qr-download"><UiButton :disabled="!qr" @click="single('PNG')"><Download :size="16" /> PNG</UiButton><UiButton variant="outline" :disabled="!qr" @click="single('SVG')"><Download :size="16" /> SVG</UiButton></div><p v-if="error" class="feedback-error" role="alert">{{ error }}</p></section>
  </div>
  <section v-else class="panel bulk-panel">
    <div class="table-tools"><label class="search-field"><Search :size="18" /><input v-model="search" aria-label="Cari personel untuk QR" placeholder="Cari nama atau nomor registrasi…" /></label><div class="wrap-actions"><label class="select-wrap"><select v-model="format" aria-label="Format QR" :disabled="busy"><option v-for="type in formats" :key="type">{{ type }}</option></select><ChevronDown :size="16" /></label><UiButton :disabled="!checked.size || busy" @click="bulk"><Download :size="17" /> {{ busy ? `Memproses ${current}/${checked.size}…` : 'Unduh ZIP' }}</UiButton></div></div>
    <p v-if="error" class="feedback-error bulk-error" role="alert">{{ error }}</p>
    <div v-if="filtered.length" class="table-scroll"><table class="data-table bulk-table"><thead><tr><th><input type="checkbox" :checked="allChecked" :disabled="busy" aria-label="Pilih semua hasil" @change="selectAll" /></th><th>Nama Personel</th><th>Nomor Registrasi</th><th>Akses Profil</th></tr></thead><tbody><tr v-for="entry in filtered" :key="entry.id"><td><input v-model="checked" type="checkbox" :value="entry.id" :disabled="busy" :aria-label="`Pilih ${entry.name}`" /></td><td><div class="person-cell"><PersonAvatar :person="entry" /><strong>{{ entry.name }}</strong></div></td><td>{{ entry.registration }}</td><td>{{ entry.publishedAt ? 'Publik' : 'Lokal' }}</td></tr></tbody></table></div>
    <div v-else class="empty-state"><span class="empty-icon"><QrCode :size="23" /></span><strong>Tidak ada personel aktif yang cocok.</strong></div><div class="table-footer">{{ checked.size }} dipilih · {{ people.length }} personel aktif</div>
  </section>
  <UiDialog v-model:open="preview" title="Preview Hasil Scan" description="Pratinjau dari data lokal personel." wide>
    <div class="device-toggle"><UiButton :variant="device === 'mobile' ? 'primary' : 'outline'" size="sm" @click="device = 'mobile'"><Smartphone :size="16" /> Mobile</UiButton><UiButton :variant="device === 'desktop' ? 'primary' : 'outline'" size="sm" @click="device = 'desktop'"><Monitor :size="16" /> Desktop</UiButton></div>
    <div v-if="preview && person" class="preview-stage"><iframe :class="`frame-${device}`" :src="`/p/${person.id}`" title="Pratinjau hasil scan personel"></iframe></div>
  </UiDialog>
</template>
