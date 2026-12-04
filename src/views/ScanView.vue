<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { CircleAlert, ExternalLink, FileText } from 'lucide-vue-next'
import { api, poster } from '../lib.js'
import InternalProfile from '../components/InternalProfile.vue'
import PdfDocument from '../components/PdfDocument.vue'
import UiButton from '../components/UiButton.vue'

const route = useRoute()
const person = ref(null), pending = ref(false), error = ref(''), selected = ref(0)
const demo = computed(() => route.params.id === 'demo')
const file = computed(() => demo.value ? { url: poster, mime: 'image/png', name: 'Contoh hasil scan QR personil K3' } : person.value?.documents[selected.value])

watch(() => route.params.id, async (id, _old, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  person.value = null
  selected.value = 0
  error.value = ''
  pending.value = id !== 'demo'
  if (!pending.value) return
  try { person.value = await api(`/api/public-profile?id=${encodeURIComponent(id)}`, { signal: controller.signal }) }
  catch (exception) { if (!controller.signal.aborted) error.value = exception.message }
  finally { if (!controller.signal.aborted) pending.value = false }
}, { immediate: true })
</script>

<template>
  <main class="scan-page" :class="{ 'scan-demo': demo }">
    <div v-if="pending" class="panel scan-status" role="status"><span class="spinner"></span> Memuat profil personel…</div>
    <div v-else-if="error" class="panel scan-status"><CircleAlert :size="24" /><h1>Profil tidak tersedia</h1><p>{{ error }}</p></div>
    <template v-else-if="file">
      <nav v-if="person?.documents.length > 1" class="scan-files" aria-label="Dokumen personel"><button v-for="(entry, index) in person.documents" :key="entry.id" class="ui-button btn-sm" :class="selected === index ? 'btn-primary' : 'btn-outline'" :aria-pressed="selected === index" @click="selected = index"><FileText :size="16" /> {{ entry.name }}</button></nav>
      <PdfDocument v-if="file.mime === 'application/pdf'" :url="file.url" />
      <img v-else class="original-document" :src="file.url" :alt="file.name" :width="demo ? 1024 : undefined" :height="demo ? 1536 : undefined" />
      <div v-if="!demo" class="scan-actions"><UiButton :href="file.url" target="_blank" rel="noopener" variant="outline" size="sm"><ExternalLink :size="16" /> Buka file asli</UiButton></div>
    </template>
    <InternalProfile v-else-if="person" :person="person" :theme="person.theme" />
  </main>
</template>
