<script setup>
import { computed, reactive, ref } from 'vue'
import { Award, Download, Eye, EyeOff, FileDown, FileText, Pencil, Share2, Trash2, UploadCloud } from 'lucide-vue-next'
import { downloadHref, download, fileSlug, formatDate, formatLongDate, json, sizeLabel, uploadFile, uploadFiles } from '../lib.js'
import { certificatePdf, renderCertificate } from '../certificate-art.js'
import { useAdmin } from '../store.js'
import CertificatePreview from '../components/CertificatePreview.vue'
import PdfDocument from '../components/PdfDocument.vue'
import UiButton from '../components/UiButton.vue'
import UiDialog from '../components/UiDialog.vue'

const props = defineProps({ person: { type: Object, required: true } })
const store = useAdmin()

const certificates = computed(() => (props.person.documents ?? []).filter((file) => file.kind === 'certificate'))
const sharedCount = computed(() => certificates.value.filter((file) => file.certificate?.shared).length)
const editable = computed(() => !props.person.archived)

const mode = ref(''), active = ref(null), chosen = ref(null), preview = ref(null), removal = ref(null)
const busy = ref(false), error = ref('')
const form = reactive({ number: '', trainingStart: '', trainingEnd: '', issueDate: '', shared: false, generated: false })

const dialogTitle = computed(() => mode.value === 'upload'
  ? 'Unggah sertifikat asli'
  : mode.value === 'internal' ? 'Buat sertifikat internal' : 'Metadata sertifikat')
const dialogDescription = computed(() => mode.value === 'upload'
  ? 'Berkas asli disimpan sebagai dokumen personel. Metadata boleh diisi sekarang atau nanti.'
  : mode.value === 'internal'
    ? 'Sertifikat dibuat dari data personel dengan tata letak tetap, disimpan sebagai PDF, lalu diunduh.'
    : 'Perbarui nomor, jadwal pelatihan, tanggal terbit, atau visibilitas sertifikat.')

function localToday() {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function reset(value = {}) {
  Object.assign(form, { number: '', trainingStart: '', trainingEnd: '', issueDate: '', shared: false, generated: false }, value)
  error.value = ''
}

function openUpload() {
  mode.value = 'upload'
  active.value = null
  chosen.value = null
  reset()
}

function openInternal() {
  mode.value = 'internal'
  active.value = null
  chosen.value = null
  reset({ issueDate: localToday() })
}

function openEdit(file) {
  mode.value = 'edit'
  active.value = file
  chosen.value = null
  reset(file.certificate ?? {})
}

function closeDialog() {
  if (busy.value) return
  mode.value = ''
  active.value = null
  chosen.value = null
  error.value = ''
}

function certificateMeta() {
  return {
    number: form.number.trim(),
    trainingStart: form.trainingStart,
    trainingEnd: form.trainingEnd,
    issueDate: form.issueDate,
    shared: Boolean(form.shared),
    generated: Boolean(form.generated),
  }
}

function validateInternal() {
  if (!form.number.trim()) throw new Error('Nomor sertifikat wajib diisi.')
  if (!form.trainingStart || !form.trainingEnd) throw new Error('Jadwal pelatihan wajib diisi.')
  if (!form.issueDate) throw new Error('Tanggal terbit wajib diisi.')
  if (form.trainingEnd < form.trainingStart) throw new Error('Tanggal selesai tidak boleh sebelum tanggal mulai.')
}

function finish(record, message) {
  mode.value = ''
  active.value = null
  chosen.value = null
  if (!record?.syncPending) store.notify(message)
}

async function saveCertificate() {
  busy.value = true
  error.value = ''
  try {
    if (mode.value === 'upload') {
      if (!chosen.value) throw new Error('Pilih berkas sertifikat asli.')
      if (chosen.value.size > 20 * 1024 * 1024) throw new Error('Ukuran dokumen maksimum 20 MB.')
      const certificate = certificateMeta()
      let record
      if (store.uploadMode === 'direct') {
        const [file] = await uploadFiles([chosen.value], 'document')
        record = await store.mutate(`/${props.person.id}/documents`, json('POST', { documents: [file], certificate }))
      } else {
        const data = new FormData()
        data.append('documents', chosen.value)
        data.append('certificate', JSON.stringify(certificate))
        record = await store.mutate(`/${props.person.id}/documents`, { method: 'POST', body: data })
      }
      finish(record, 'Sertifikat asli diunggah.')
    } else if (mode.value === 'internal') {
      validateInternal()
      const certificate = { ...certificateMeta(), generated: true }
      const canvas = await renderCertificate(props.person, certificate)
      const pdf = await certificatePdf(canvas)
      const filename = `sertifikat-${fileSlug(props.person.name)}${certificate.number ? `-${fileSlug(certificate.number)}` : ''}.pdf`
      const file = new File([pdf], filename, { type: 'application/pdf' })
      let record
      if (store.uploadMode === 'direct') {
        const uploaded = await uploadFile(file, 'document')
        record = await store.mutate(`/${props.person.id}/documents`, json('POST', { documents: [uploaded], certificate }))
      } else {
        const data = new FormData()
        data.append('documents', file)
        data.append('certificate', JSON.stringify(certificate))
        record = await store.mutate(`/${props.person.id}/documents`, { method: 'POST', body: data })
      }
      finish(record, 'Sertifikat internal disimpan.')
      download(pdf, filename)
    } else if (mode.value === 'edit') {
      if (!active.value) throw new Error('Sertifikat tidak ditemukan.')
      const record = await store.mutate(`/${props.person.id}/documents/${active.value.id}`, json('PATCH', { certificate: certificateMeta() }))
      finish(record, 'Metadata sertifikat diperbarui.')
    }
  } catch (exception) {
    error.value = exception.message
  } finally {
    busy.value = false
  }
}

async function toggleShare(file) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const shared = !file.certificate?.shared
    const certificate = { ...(file.certificate ?? {}), shared }
    const record = await store.mutate(`/${props.person.id}/documents/${file.id}`, json('PATCH', { certificate }))
    if (!record?.syncPending) {
      if (!props.person.publishedAt) store.notify(shared ? 'Sertifikat akan tampil setelah profil dipublikasikan.' : 'Sertifikat tidak dibagikan.')
      else store.notify(shared ? 'Sertifikat dibagikan di profil publik.' : 'Sertifikat disembunyikan dari profil publik.')
    }
  } catch (exception) {
    error.value = exception.message
  } finally {
    busy.value = false
  }
}

async function removeCertificate() {
  if (!removal.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const record = await store.mutate(`/${props.person.id}/documents/${removal.value.id}`, { method: 'DELETE' })
    removal.value = null
    if (!record?.syncPending) store.notify('Sertifikat dihapus.')
  } catch (exception) {
    error.value = exception.message
  } finally {
    busy.value = false
  }
}

const scheduleLabel = (file) => {
  const value = file.certificate ?? {}
  if (!value.trainingStart && !value.trainingEnd) return '—'
  return [value.trainingStart && formatDate(value.trainingStart), value.trainingEnd && formatDate(value.trainingEnd)].filter(Boolean).join(' – ')
}
const issueLabel = (file) => formatLongDate(file.certificate?.issueDate) || '—'
</script>

<template>
  <section class="panel certificate-panel">
    <div class="panel-heading certificate-heading">
      <div><h2><Award :size="19" /> Sertifikat</h2><p>{{ certificates.length }} sertifikat · {{ sharedCount }} dibagikan di profil publik</p></div>
      <div v-if="editable" class="wrap-actions">
        <UiButton variant="outline" size="sm" @click="openUpload"><UploadCloud :size="16" /> Unggah sertifikat</UiButton>
        <UiButton size="sm" @click="openInternal"><FileDown :size="16" /> Buat sertifikat internal</UiButton>
      </div>
    </div>
    <p v-if="error && !mode && !removal" class="feedback-error certificate-feedback" role="alert">{{ error }}</p>
    <div v-if="certificates.length" class="certificate-grid">
      <article v-for="file in certificates" :key="file.id" class="certificate-card">
        <div class="certificate-card-head">
          <span class="stat-icon tone-teal"><Award :size="19" /></span>
          <div class="certificate-card-title">
            <strong>{{ file.certificate?.number || file.name }}</strong>
            <small>{{ file.certificate?.generated ? 'Sertifikat internal' : 'Sertifikat asli' }} · {{ sizeLabel(file.size) }}</small>
          </div>
          <span class="status-badge" :class="file.certificate?.shared ? 'status-green' : 'status-muted'"><span></span>{{ file.certificate?.shared ? 'Dibagikan' : 'Privat' }}</span>
        </div>
        <dl class="certificate-meta">
          <div><dt>Jadwal pelatihan</dt><dd>{{ scheduleLabel(file) }}</dd></div>
          <div><dt>Tanggal terbit</dt><dd>{{ issueLabel(file) }}</dd></div>
        </dl>
        <div class="certificate-actions">
          <button type="button" class="text-button" @click="preview = file"><Eye :size="15" /> Pratinjau</button>
          <a class="text-button" :href="downloadHref(file)"><Download :size="15" /> Unduh</a>
          <button v-if="editable" type="button" class="text-button" :disabled="busy" @click="toggleShare(file)"><component :is="file.certificate?.shared ? EyeOff : Share2" :size="15" /> {{ file.certificate?.shared ? 'Sembunyikan' : 'Bagikan' }}</button>
          <button v-if="editable && !file.certificate?.generated" type="button" class="text-button" :disabled="busy" @click="openEdit(file)"><Pencil :size="15" /> Metadata</button>
          <button v-if="editable" type="button" class="text-button danger-text" :disabled="busy" @click="removal = file"><Trash2 :size="15" /> Hapus</button>
        </div>
      </article>
    </div>
    <div v-else class="empty-state certificate-empty">
      <span class="empty-icon"><Award :size="22" /></span>
      <strong>Belum ada sertifikat.</strong>
      <p>Unggah sertifikat asli atau buat sertifikat internal dari data personel.</p>
    </div>
  </section>

  <UiDialog :open="!!mode" :title="dialogTitle" :description="dialogDescription" wide @update:open="!$event && closeDialog()">
    <form class="stack certificate-form" @submit.prevent="saveCertificate">
      <label v-if="mode === 'upload'" class="field"><span>Berkas sertifikat asli</span><input type="file" accept="image/png,image/jpeg,application/pdf" required @change="chosen = $event.target.files[0] || null" /></label>
      <div class="certificate-form-grid">
        <label class="field"><span>Nomor sertifikat <em v-if="mode === 'internal'">*</em></span><input v-model="form.number" maxlength="180" placeholder="Nomor pada sertifikat" /></label>
        <label class="field"><span>Tanggal terbit <em v-if="mode === 'internal'">*</em></span><input v-model="form.issueDate" type="date" /></label>
        <label class="field"><span>Pelatihan mulai <em v-if="mode === 'internal'">*</em></span><input v-model="form.trainingStart" type="date" /></label>
        <label class="field"><span>Pelatihan selesai <em v-if="mode === 'internal'">*</em></span><input v-model="form.trainingEnd" type="date" /></label>
      </div>
      <label class="check-label"><input v-model="form.shared" type="checkbox" /> Bagikan di profil publik <code>/p/{{ person.id }}</code></label>
      <p v-if="mode === 'upload'" class="feedback-info">Nama, tempat dan tanggal lahir, serta perusahaan mengikuti data personel. Nomor, jadwal, dan tanggal terbit boleh diisi nanti.</p>
      <template v-if="mode === 'internal'">
        <p class="certificate-preview-label">Pratinjau sertifikat</p>
        <div class="certificate-preview-box"><CertificatePreview :person="person" :certificate="form" /></div>
      </template>
      <p v-if="error" class="feedback-error" role="alert">{{ error }}</p>
      <div class="dialog-actions">
        <UiButton variant="outline" :disabled="busy" @click="closeDialog">Batal</UiButton>
        <UiButton type="submit" :disabled="busy"><component :is="mode === 'internal' ? FileDown : mode === 'edit' ? Pencil : UploadCloud" :size="16" /> {{ busy ? 'Menyimpan…' : mode === 'internal' ? 'Simpan & unduh PDF' : mode === 'edit' ? 'Simpan metadata' : 'Unggah sertifikat' }}</UiButton>
      </div>
    </form>
  </UiDialog>

  <UiDialog :open="!!preview" :title="preview?.certificate?.number ? `Sertifikat ${preview.certificate.number}` : preview?.name || 'Sertifikat'" description="Pratinjau berkas sertifikat yang tersimpan." wide @update:open="!$event && (preview = null)">
    <div v-if="preview" class="certificate-document">
      <PdfDocument v-if="preview.mime === 'application/pdf'" :url="preview.url" />
      <img v-else :src="preview.url" :alt="preview.name" class="original-document" />
    </div>
    <div class="dialog-actions">
      <a v-if="preview" class="ui-button btn-outline" :href="downloadHref(preview)"><Download :size="16" /> Unduh berkas</a>
      <UiButton variant="outline" @click="preview = null">Tutup</UiButton>
    </div>
  </UiDialog>

  <UiDialog :open="!!removal" title="Hapus sertifikat" :description="`Hapus ${removal?.certificate?.number || removal?.name || 'sertifikat ini'} dari data personel?`" @update:open="!$event && !busy && (removal = null)">
    <p v-if="removal?.certificate?.shared" class="feedback-info">Sertifikat ini juga akan dihapus dari profil publik saat data disinkronkan.</p>
    <p v-if="error" class="feedback-error" role="alert">{{ error }}</p>
    <div class="dialog-actions">
      <UiButton variant="outline" :disabled="busy" @click="removal = null">Batal</UiButton>
      <UiButton variant="danger" :disabled="busy" @click="removeCertificate">Hapus sertifikat</UiButton>
    </div>
  </UiDialog>
</template>
