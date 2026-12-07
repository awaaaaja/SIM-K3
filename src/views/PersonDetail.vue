<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Archive, ArchiveRestore, Eye, FileText, Globe, IdCard, Pencil, QrCode, Trash2, UploadCloud } from 'lucide-vue-next'
import { fields, isCertificate } from '../../shared/schema.js'
import { api, formatDate, json, scanHref, sizeLabel } from '../lib.js'
import { useAdmin } from '../store.js'
import Heading from '../components/Heading.vue'
import PersonAvatar from '../components/PersonAvatar.vue'
import PersonnelCertificates from './PersonnelCertificates.vue'
import StatusBadge from '../components/StatusBadge.vue'
import UiButton from '../components/UiButton.vue'
import UiDialog from '../components/UiDialog.vue'

const route = useRoute(), router = useRouter(), store = useAdmin()
const person = computed(() => store.personnel.find(({ id }) => id === route.params.id))
const documents = computed(() => (person.value?.documents ?? []).filter((file) => !isCertificate(file)))
const action = ref(''), pending = ref(false), error = ref('')
const publication = computed(() => person.value?.publishedAt && person.value.updatedAt > person.value.publishedAt ? 'Perubahan menunggu sinkronisasi' : person.value?.publishedAt ? 'Dipublikasikan' : 'Lokal')
const descriptions = computed(() => ({
  publish: ['Publikasikan profil', 'Siapa pun yang memiliki tautan QR dapat melihat data profil dan dokumen asli yang dilampirkan.'],
  unpublish: ['Tarik profil publik', 'Tautan QR publik berhenti menampilkan profil ini.'],
  archive: ['Arsipkan personel', 'Personel akan dipindahkan ke arsip dan publikasi profil akan ditarik.'],
  restore: ['Aktifkan kembali', 'Personel kembali ke daftar aktif dengan ID dan QR yang sama.'],
  delete: ['Hapus personel', 'Data dan dokumen personel ini akan dihapus dari database lokal.'],
}))
function openAction(value) { error.value = ''; action.value = value }

async function confirmAction() {
  pending.value = true
  const id = person.value.id
  try {
    if (action.value === 'delete') {
      await api(`/api/admin/personnel/${id}`, { method: 'DELETE' })
      store.personnel = store.personnel.filter((item) => item.id !== id)
      store.notify('Personel dihapus.')
      await router.push('/personnel')
    } else if (action.value === 'archive' || action.value === 'restore') {
      const archived = action.value === 'archive'
      await store.mutate(`/${id}/archive`, json('PATCH', { archived }))
      store.notify(archived ? 'Personel diarsipkan.' : 'Personel aktif kembali.')
    } else {
      const publishing = action.value === 'publish'
      await store.mutate(`/${id}/publish`, { method: publishing ? 'POST' : 'DELETE' })
      store.notify(publishing ? 'Profil dipublikasikan.' : 'Publikasi ditarik.')
    }
    action.value = ''
  } catch (exception) { error.value = exception.message }
  finally { pending.value = false }
}
</script>

<template>
  <Heading title="Detail Personel" description="Data, dokumen asli, dan akses QR personel."><UiButton v-if="person" :to="`/personnel/${person.id}/edit`" variant="outline"><Pencil :size="16" /> Edit Personel</UiButton><template v-if="person && !person.archived"><UiButton :to="`/personnel/${person.id}/card`" variant="outline"><IdCard :size="17" /> Generate Card</UiButton><UiButton :to="`/qr-generator?id=${person.id}`"><QrCode :size="17" /> Buka QR</UiButton></template></Heading>
  <section v-if="!person" class="panel empty-state"><strong>Personel tidak ditemukan.</strong><UiButton to="/personnel" variant="outline">Data Personel</UiButton></section>
  <div v-else class="detail-layout">
    <section class="panel">
      <div class="detail-person"><PersonAvatar :person="person" :size="64" /><div><h2>{{ person.name }}</h2><p>{{ person.registration }}</p></div><StatusBadge :person="person" :expiry-days="store.settings.expiryDays" /></div>
      <dl class="fields-grid detail-fields"><div v-for="[key, label] in fields" :key="key"><dt>{{ label }}</dt><dd>{{ key.endsWith('Date') ? formatDate(person[key]) : person[key] || '—' }}</dd></div></dl>
    </section>
    <div class="stack">
      <section class="panel side-panel"><h2>Dokumen asli</h2><p v-if="!documents.length">Belum ada dokumen.</p><a v-for="file in documents" :key="file.id" class="file-row" :href="file.url" target="_blank" rel="noopener"><span class="stat-icon tone-blue"><FileText :size="18" /></span><span><strong>{{ file.name }}</strong><small>{{ sizeLabel(file.size) }}</small></span><Eye :size="17" /></a><UiButton :to="`/documents?id=${person.id}`" variant="outline" size="sm"><UploadCloud :size="16" /> Kelola dokumen</UiButton></section>
      <section v-if="!person.archived" class="panel side-panel"><h2>Akses profil</h2><p><Globe :size="17" /> {{ publication }}</p><div class="wrap-actions"><UiButton :to="`/p/${person.id}`" target="_blank" variant="outline" size="sm"><Eye :size="16" /> Preview lokal</UiButton><UiButton v-if="person.publishedAt && store.settings.publicBaseUrl" :href="scanHref(person.id, store.settings.publicBaseUrl)" target="_blank" rel="noopener" size="sm" variant="outline">Buka profil publik</UiButton><UiButton v-if="store.cloudConfigured" size="sm" @click="openAction('publish')">{{ person.publishedAt ? 'Sinkronkan profil' : 'Publikasikan profil' }}</UiButton><UiButton v-if="person.publishedAt" size="sm" variant="ghost" @click="openAction('unpublish')">Tarik publikasi</UiButton></div></section>
      <section class="panel side-panel"><h2>Pengelolaan</h2><div class="wrap-actions"><UiButton variant="outline" size="sm" @click="openAction(person.archived ? 'restore' : 'archive')"><component :is="person.archived ? ArchiveRestore : Archive" :size="16" /> {{ person.archived ? 'Aktifkan kembali' : 'Arsipkan' }}</UiButton><UiButton variant="ghost" size="sm" class="danger-text" @click="openAction('delete')"><Trash2 :size="16" /> Hapus</UiButton></div></section>
    </div>
  </div>
  <PersonnelCertificates v-if="person" :person="person" class="certificate-section" />
  <UiDialog :open="!!action" :title="descriptions[action]?.[0]" :description="descriptions[action]?.[1]" @update:open="!$event && !pending && (action = '')"><p v-if="error" class="feedback-error" role="alert">{{ error }}</p><div class="dialog-actions"><UiButton variant="outline" :disabled="pending" @click="action = ''">Batal</UiButton><UiButton :variant="action === 'delete' ? 'danger' : 'primary'" :disabled="pending" @click="confirmAction">{{ pending ? 'Memproses…' : 'Konfirmasi' }}</UiButton></div></UiDialog>
</template>
