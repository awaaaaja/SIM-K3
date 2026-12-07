<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Award, ChevronDown, Download, Eye, FileText, Search, Trash2, Upload } from 'lucide-vue-next'
import { isCertificate } from '../../shared/schema.js'
import { downloadHref, formatDate, json, sizeLabel, uploadFiles } from '../lib.js'
import { useAdmin } from '../store.js'
import Heading from '../components/Heading.vue'
import UiButton from '../components/UiButton.vue'
import UiDialog from '../components/UiDialog.vue'

const store = useAdmin(), route = useRoute()
const search = ref(''), personId = ref(String(route.query.id ?? '')), open = ref(false), target = ref(''), chosen = ref([]), busy = ref(false), error = ref(''), removal = ref(null)
const people = computed(() => [...store.personnel].sort((a, b) => a.name.localeCompare(b.name, 'id')))
const files = computed(() => people.value.flatMap((person) => person.documents.map((file) => ({ file, person }))).filter(({ file, person }) => {
  const term = search.value.trim().toLowerCase()
  return (!personId.value || person.id === personId.value) && `${person.name} ${person.registration} ${file.name}`.toLowerCase().includes(term)
}).sort((a, b) => b.file.uploadedAt.localeCompare(a.file.uploadedAt)))

function begin() {
  target.value = personId.value || ''
  chosen.value = []
  error.value = ''
  open.value = true
}

async function upload() {
  busy.value = true
  error.value = ''
  try {
    if (chosen.value.length > 10) throw new Error('Pilih maksimal 10 dokumen per unggahan.')
    let record
    if (store.uploadMode === 'direct') {
      const documents = await uploadFiles(chosen.value, 'document')
      record = await store.mutate(`/${target.value}/documents`, json('POST', { documents }))
    } else {
      const data = new FormData()
      for (const file of chosen.value) data.append('documents', file)
      record = await store.mutate(`/${target.value}/documents`, { method: 'POST', body: data })
    }
    if (!record.syncPending) store.notify('Dokumen diunggah.')
    open.value = false
  } catch (exception) { error.value = exception.message }
  finally { busy.value = false }
}

async function remove() {
  busy.value = true
  try {
    const { person, file } = removal.value
    const record = await store.mutate(`/${person.id}/documents/${file.id}`, { method: 'DELETE' })
    if (!record.syncPending) store.notify('Dokumen dihapus.')
    removal.value = null
  } catch (exception) { error.value = exception.message }
  finally { busy.value = false }
}
</script>

<template>
  <Heading title="Dokumen Personel" description="Unggah dan kelola berkas asli personel K3."><UiButton :disabled="!people.length" @click="begin"><Upload :size="17" /> Unggah Dokumen</UiButton></Heading>
  <section class="panel">
    <div class="table-tools"><label class="search-field"><Search :size="18" /><input v-model="search" aria-label="Cari dokumen" placeholder="Cari nama dokumen atau personel…" /></label><label class="select-wrap"><select v-model="personId" aria-label="Filter personel"><option value="">Semua personel</option><option v-for="person in people" :key="person.id" :value="person.id">{{ person.name }}</option></select><ChevronDown :size="16" /></label></div>
    <div v-if="files.length" class="table-scroll"><table class="data-table"><thead><tr><th>Nama Dokumen</th><th>Personel</th><th>Tanggal Unggah</th><th>Ukuran</th><th>Aksi</th></tr></thead><tbody>
      <tr v-for="entry in files" :key="entry.file.id"><td><a :href="entry.file.url" target="_blank" rel="noopener" class="person-cell"><span class="stat-icon" :class="isCertificate(entry.file) ? 'tone-teal' : 'tone-blue'"><component :is="isCertificate(entry.file) ? Award : FileText" :size="18" /></span><span class="document-name"><strong>{{ entry.file.name }}</strong><small v-if="isCertificate(entry.file)">{{ entry.file.certificate?.shared ? 'Sertifikat · dibagikan' : 'Sertifikat · privat' }}</small></span></a></td><td><RouterLink :to="`/personnel/${entry.person.id}/detail`">{{ entry.person.name }}</RouterLink></td><td class="nowrap">{{ formatDate(entry.file.uploadedAt) }}</td><td class="nowrap">{{ sizeLabel(entry.file.size) }}</td><td><div class="row-actions"><a :href="entry.file.url" class="icon-button" target="_blank" rel="noopener" aria-label="Lihat dokumen"><Eye :size="18" /></a><a :href="downloadHref(entry.file)" class="icon-button" aria-label="Unduh dokumen"><Download :size="18" /></a><button class="icon-button danger-text" aria-label="Hapus dokumen" @click="error = ''; removal = entry"><Trash2 :size="17" /></button></div></td></tr>
    </tbody></table></div>
    <div v-else class="empty-state"><span class="empty-icon"><FileText :size="22" /></span><strong>Tidak ada dokumen yang cocok.</strong></div>
    <div class="table-footer">{{ files.length }} dokumen</div>
  </section>
  <UiDialog v-model:open="open" title="Unggah Dokumen" description="Pilih personel dan berkas PNG, JPG, atau PDF. Ukuran maksimum 20 MB per file.">
    <form class="stack" @submit.prevent="upload"><label class="field"><span>Personel</span><span class="select-wrap"><select v-model="target" required><option value="" disabled>Pilih personel</option><option v-for="person in people" :value="person.id" :key="person.id">{{ person.name }}</option></select><ChevronDown :size="16" /></span></label><label class="field"><span>Dokumen asli</span><input type="file" accept="image/png,image/jpeg,application/pdf" multiple required @change="chosen = [...$event.target.files]" /></label><p v-if="error" class="feedback-error" role="alert">{{ error }}</p><div class="dialog-actions"><UiButton variant="outline" :disabled="busy" @click="open = false">Batal</UiButton><UiButton type="submit" :disabled="busy">{{ busy ? 'Mengunggah…' : 'Unggah dokumen' }}</UiButton></div></form>
  </UiDialog>
  <UiDialog :open="!!removal" title="Hapus dokumen" :description="`Hapus ${removal?.file.name || 'dokumen ini'} dari data personel?`" @update:open="!$event && !busy && (removal = null)"><p v-if="error" class="feedback-error" role="alert">{{ error }}</p><div class="dialog-actions"><UiButton variant="outline" :disabled="busy" @click="removal = null">Batal</UiButton><UiButton variant="danger" :disabled="busy" @click="remove">Hapus dokumen</UiButton></div></UiDialog>
</template>
