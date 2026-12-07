<script setup>
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Award, CircleAlert, ContactRound, Download, ExternalLink, FileText, IdCard } from 'lucide-vue-next'
import { isCertificate } from '../../shared/schema.js'
import { api, downloadHref, scanHref } from '../lib.js'
import { profileExample } from '../profile-example.js'
import InternalProfile from '../components/InternalProfile.vue'
import PdfDocument from '../components/PdfDocument.vue'
import UiButton from '../components/UiButton.vue'

const PersonnelCard = defineAsyncComponent(() => import('../components/PersonnelCard.vue'))
const route = useRoute()
const person = ref(null), pending = ref(false), error = ref(''), selected = ref('profile')
const file = computed(() => person.value?.documents.find(({ id }) => id === selected.value))
const address = computed(() => person.value?.scanUrl || scanHref(route.params.id))

function selectView(view) {
  selected.value = view
  window.scrollTo({ top: 0 })
}

watch(() => route.params.id, async (id, _old, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  person.value = null
  selected.value = 'profile'
  error.value = ''
  pending.value = id !== 'contoh'
  if (!pending.value) { person.value = profileExample; return }
  try { person.value = await api(`/api/public-profile?id=${encodeURIComponent(id)}`, { signal: controller.signal }) }
  catch (exception) { if (!controller.signal.aborted) error.value = exception.message }
  finally { if (!controller.signal.aborted) pending.value = false }
}, { immediate: true })
</script>

<template>
  <main class="scan-page">
    <div v-if="pending" class="panel scan-status" role="status"><span class="spinner"></span> Memuat profil personel…</div>
    <div v-else-if="error" class="panel scan-status"><CircleAlert :size="24" /><h1>Profil tidak tersedia</h1><p>{{ error }}</p></div>
    <template v-else-if="person">
      <template v-if="file">
        <PdfDocument v-if="file.mime === 'application/pdf'" :url="file.url" />
        <img v-else class="original-document" :src="file.url" :alt="file.name" />
        <div class="scan-actions"><p v-if="isCertificate(file)" class="certificate-public-label"><Award :size="16" /> Sertifikat{{ file.certificate?.number ? ` ${file.certificate.number}` : '' }}</p><UiButton :href="file.url" target="_blank" rel="noopener" variant="outline" size="sm"><ExternalLink :size="16" /> Buka file asli</UiButton><UiButton :href="downloadHref(file)" variant="outline" size="sm"><Download :size="16" /> Unduh</UiButton></div>
      </template>
      <PersonnelCard v-else-if="selected === 'card'" :person="person" :address="address" :theme="person.theme" />
      <InternalProfile v-else :person="person" :theme="person.theme" />
      <nav class="scan-files" aria-label="Profil dan dokumen personel">
        <UiButton size="sm" :variant="selected === 'profile' ? 'primary' : 'outline'" :aria-pressed="selected === 'profile'" @click="selectView('profile')"><ContactRound :size="16" /> Profil</UiButton>
        <UiButton size="sm" :variant="selected === 'card' ? 'primary' : 'outline'" :aria-pressed="selected === 'card'" @click="selectView('card')"><IdCard :size="16" /> Kartu QR</UiButton>
        <UiButton v-for="entry in person.documents" :key="entry.id" size="sm" :variant="selected === entry.id ? 'primary' : 'outline'" :aria-pressed="selected === entry.id" @click="selectView(entry.id)"><component :is="isCertificate(entry) ? Award : FileText" :size="16" /> {{ isCertificate(entry) ? `Sertifikat${entry.certificate?.number ? ` ${entry.certificate.number}` : ''}` : entry.name }}</UiButton>
      </nav>
    </template>
  </main>
</template>
