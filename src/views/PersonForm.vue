<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Camera, FileText, Paperclip, QrCode, Save, UploadCloud, X } from 'lucide-vue-next'
import { fields } from '../../shared/schema.js'
import { json, uploadFiles } from '../lib.js'
import { useAdmin } from '../store.js'
import Heading from '../components/Heading.vue'
import UiButton from '../components/UiButton.vue'

const route = useRoute(), router = useRouter(), store = useAdmin()
const editing = Boolean(route.params.id)
const original = store.personnel.find(({ id }) => id === route.params.id)
const form = reactive(Object.fromEntries(fields.map(([key]) => [key, original?.[key] ?? ''])))
const photo = ref(null), photoPreview = ref(''), documents = ref([]), removePhoto = ref(false), busy = ref(false), error = ref('')
const currentPhoto = computed(() => photoPreview.value || (!removePhoto.value ? original?.photo?.url : ''))

function setPhoto(file) {
  if (!file) return
  if (photoPreview.value) URL.revokeObjectURL(photoPreview.value)
  photo.value = file
  photoPreview.value = URL.createObjectURL(file)
  removePhoto.value = false
}

function clearPhoto() {
  if (photoPreview.value) URL.revokeObjectURL(photoPreview.value)
  photoPreview.value = ''
  photo.value = null
  removePhoto.value = true
}

function chooseDocuments(list) {
  const files = [...list]
  if (files.length > 10) { error.value = 'Pilih maksimal 10 dokumen setiap kali menyimpan.'; return }
  error.value = ''
  documents.value = files
}

async function save() {
  busy.value = true
  error.value = ''
  try {
    let record
    if (store.uploadMode === 'direct') {
      const uploadedPhoto = photo.value ? (await uploadFiles([photo.value], 'photo'))[0] : null
      const uploadedDocuments = documents.value.length ? await uploadFiles(documents.value, 'document') : []
      const payload = { record: form }
      if (uploadedPhoto) payload.photo = uploadedPhoto
      if (removePhoto.value) payload.removePhoto = true
      if (uploadedDocuments.length) payload.documents = uploadedDocuments
      record = await store.mutate(editing ? `/${original.id}` : '', json(editing ? 'PUT' : 'POST', payload))
    } else {
      const data = new FormData()
      data.append('record', JSON.stringify(form))
      if (photo.value) data.append('photo', photo.value)
      if (removePhoto.value) data.append('removePhoto', 'true')
      for (const file of documents.value) data.append('documents', file)
      record = await store.mutate(editing ? `/${original.id}` : '', { method: editing ? 'PUT' : 'POST', body: data })
    }
    if (!record.syncPending) store.notify(editing ? 'Data personel diperbarui.' : 'Personel disimpan. QR siap diunduh.')
    await router.push(editing ? `/personnel/${record.id}/detail` : `/qr-generator?id=${record.id}`)
  } catch (exception) { error.value = exception.message }
  finally { busy.value = false }
}
onBeforeUnmount(() => { if (photoPreview.value) URL.revokeObjectURL(photoPreview.value) })
</script>

<template>
  <Heading :title="editing ? 'Edit Personel' : 'Tambah Personel'" description="Informasi dan dokumen personel" />
  <div v-if="editing && !original" class="panel empty-state"><strong>Personel tidak ditemukan.</strong><UiButton to="/personnel" variant="outline">Data Personel</UiButton></div>
  <form v-else class="form-layout" @submit.prevent="save">
    <section class="panel form-main">
      <div class="panel-heading"><div><h2>Informasi Personel</h2><p>Isi data berdasarkan dokumen personel.</p></div></div>
      <div class="fields-grid">
        <label v-for="[key, label, placeholder] in fields" :key="key" :class="{ 'full-field': key === 'name' }"><span>{{ label }} <em v-if="key === 'name' || key === 'registration'">*</em></span><input v-model="form[key]" :type="key.endsWith('Date') ? 'date' : 'text'" :placeholder="placeholder || 'dd/mm/yyyy'" :required="key === 'name' || key === 'registration'" :maxlength="key.endsWith('Date') ? undefined : 180" /></label>
      </div>
    </section>
    <div class="form-side">
      <section class="panel form-upload">
        <h2>Foto personel</h2><p>PNG atau JPG hingga 5 MB.</p>
        <div class="photo-picker"><img v-if="currentPhoto" :src="currentPhoto" alt="Pratinjau foto personel" /><div v-else class="photo-placeholder"><Camera :size="28" /></div><div><label class="ui-button btn-outline btn-sm file-label">{{ currentPhoto ? 'Ganti foto' : 'Pilih foto' }}<input type="file" accept="image/png,image/jpeg" @change="setPhoto($event.target.files[0])" /></label><button v-if="currentPhoto" type="button" class="text-button danger-text" @click="clearPhoto">Hapus foto</button></div></div>
      </section>
      <section class="panel form-upload">
        <h2>Dokumen asli</h2><p>PNG, JPG, atau PDF hingga 20 MB per file.</p>
        <label class="dropzone" @dragover.prevent @drop.prevent="chooseDocuments($event.dataTransfer.files)"><UploadCloud :size="26" /><strong>Pilih dokumen</strong><small>atau seret file ke sini</small><input type="file" accept="image/png,image/jpeg,application/pdf" multiple @change="chooseDocuments($event.target.files)" /></label>
        <ul v-if="documents.length || original?.documents.length" class="selected-files"><li v-for="file in documents" :key="file.name + file.lastModified"><Paperclip :size="15" /><span>{{ file.name }}</span><button type="button" class="icon-button" aria-label="Lepas file" @click="documents = documents.filter((entry) => entry !== file)"><X :size="15" /></button></li><li v-for="file in original?.documents" :key="file.id"><FileText :size="16" /><a :href="file.url" target="_blank" rel="noopener">{{ file.name }}</a></li></ul>
      </section>
    </div>
    <div class="form-footer"><p v-if="error" class="feedback-error" role="alert">{{ error }}</p><div class="form-actions"><UiButton :to="original ? `/personnel/${original.id}/detail` : '/personnel'" variant="outline">Batal</UiButton><UiButton type="submit" :disabled="busy"><component :is="editing ? Save : QrCode" :size="18" /> {{ busy ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Simpan & Generate QR' }}</UiButton></div></div>
  </form>
</template>
