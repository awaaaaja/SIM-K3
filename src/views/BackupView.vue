<script setup>
import { ref } from 'vue'
import { DatabaseBackup, Download, FolderUp, Upload } from 'lucide-vue-next'
import { api, download } from '../lib.js'
import { useAdmin } from '../store.js'
import Heading from '../components/Heading.vue'
import UiButton from '../components/UiButton.vue'
import UiDialog from '../components/UiDialog.vue'

const store = useAdmin()
const file = ref(null), error = ref(''), open = ref(false), busy = ref('')
async function save() {
  busy.value = 'download'
  error.value = ''
  try {
    const blob = await api('/api/admin/backup')
    download(blob, `sim-k3-backup-${new Date().toISOString().slice(0, 10)}.zip`)
    store.notify('Backup berhasil dibuat.')
  } catch (exception) { error.value = exception.message }
  finally { busy.value = '' }
}

async function restore() {
  busy.value = 'restore'
  error.value = ''
  try {
    const { restored } = await api('/api/admin/backup', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: file.value })
    open.value = false
    file.value = null
    await store.load()
    store.notify(`${restored} data personel dipulihkan.`)
  } catch (exception) { error.value = exception.message }
  finally { busy.value = '' }
}
</script>

<template>
  <Heading title="Backup & Restore" :description="store.mode === 'cloud' ? 'Cadangkan atau pulihkan data personel dari Supabase.' : 'Cadangkan atau pulihkan database lokal tanpa internet.'" />
  <div class="backup-grid">
    <section class="panel side-panel backup-card"><span class="stat-icon tone-blue"><DatabaseBackup :size="24" /></span><h2>Unduh Cadangan</h2><p>Satu file ZIP memuat data personel, foto, dokumen asli, dan pengaturan aplikasi.</p><UiButton :disabled="!!busy" @click="save"><Download :size="18" /> {{ busy === 'download' ? 'Menyiapkan ZIP…' : 'Unduh Backup' }}</UiButton></section>
    <section class="panel side-panel backup-card"><span class="stat-icon tone-teal"><FolderUp :size="24" /></span><h2>Pulihkan Cadangan</h2><p>Data dengan ID yang sama diperbarui. Personel lain tetap tersimpan.</p><label class="field"><span>File ZIP SIM-K3</span><input type="file" accept=".zip,application/zip" @change="file = $event.target.files[0]" /></label><UiButton variant="outline" :disabled="!file || !!busy" @click="error = ''; open = true"><Upload :size="17" /> Pulihkan Backup</UiButton></section>
  </div>
  <p v-if="store.mode === 'cloud'" class="feedback-info">Pada mode cloud, cadangan diunduh dari Supabase. Pemulihan melalui Vercel dibatasi ukuran unggahan; untuk cadangan besar, gunakan dashboard Supabase.</p>
  <p v-if="error && !open" class="feedback-error" role="alert">{{ error }}</p>
  <UiDialog :open="open" title="Pulihkan cadangan" description="Data yang ID-nya sama dan pengaturan saat ini akan diperbarui dari file ZIP." @update:open="!busy && (open = $event)"><p v-if="error" class="feedback-error" role="alert">{{ error }}</p><div class="dialog-actions"><UiButton variant="outline" :disabled="!!busy" @click="open = false">Batal</UiButton><UiButton :disabled="!!busy" @click="restore">{{ busy ? 'Memulihkan…' : 'Pulihkan' }}</UiButton></div></UiDialog>
</template>
