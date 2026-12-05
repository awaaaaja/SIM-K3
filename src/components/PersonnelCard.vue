<script setup>
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { Download, FileDown, Printer } from 'lucide-vue-next'
import { cardPdf, cardPng, renderCard } from '../card-art.js'
import { download, fileSlug } from '../lib.js'
import UiButton from './UiButton.vue'

const props = defineProps({
  person: { type: Object, required: true },
  address: { type: String, required: true },
  theme: Object,
})

const image = ref(''), file = shallowRef(null), canvas = shallowRef(null)
const busy = ref(true), pdfBusy = ref(false), error = ref('')

function clearImage() {
  if (image.value) URL.revokeObjectURL(image.value)
  image.value = ''
  file.value = null
  canvas.value = null
}

watch(() => [props.person, props.address, props.theme], async ([person, address, theme], _old, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  clearImage()
  busy.value = true
  error.value = ''
  try {
    const rendered = await renderCard(person, address, theme, controller.signal)
    if (controller.signal.aborted) return
    const result = await cardPng(rendered)
    if (controller.signal.aborted) return
    canvas.value = rendered
    file.value = result
    image.value = URL.createObjectURL(result)
  } catch {
    if (!controller.signal.aborted) error.value = 'Kartu tidak dapat dibuat. Muat ulang halaman untuk mencoba lagi.'
  } finally {
    if (!controller.signal.aborted) busy.value = false
  }
}, { immediate: true })

function saveImage() {
  if (file.value) download(file.value, `kartu-k3-${fileSlug(props.person.registration)}.png`)
}

async function savePdf() {
  const rendered = canvas.value
  if (!rendered || pdfBusy.value) return
  const name = `kartu-k3-${fileSlug(props.person.registration)}.pdf`
  pdfBusy.value = true
  error.value = ''
  try {
    const pdf = await cardPdf(rendered)
    if (canvas.value === rendered) download(pdf, name)
  } catch {
    error.value = 'PDF kartu tidak dapat dibuat. Coba lagi.'
  } finally {
    pdfBusy.value = false
  }
}

const print = () => window.print()
onBeforeUnmount(clearImage)
</script>

<template>
  <div class="identity-card-stage">
    <div v-if="busy" class="identity-card-status" role="status"><span class="spinner"></span> Menyiapkan kartu personel…</div>
    <p v-else-if="error && !image" class="feedback-error" role="alert">{{ error }}</p>
    <template v-else-if="image">
      <img class="identity-card-preview" :src="image" :alt="`Kartu internal ${person.name} dengan QR profil`" width="1712" height="1080" />
      <div class="identity-card-actions">
        <UiButton @click="saveImage"><Download :size="17" /> Unduh PNG</UiButton>
        <UiButton variant="outline" :disabled="pdfBusy" @click="savePdf"><FileDown :size="17" /> {{ pdfBusy ? 'Menyiapkan PDF…' : 'Unduh PDF' }}</UiButton>
        <UiButton variant="outline" @click="print"><Printer :size="17" /> Cetak Kartu</UiButton>
      </div>
      <p v-if="error" class="feedback-error" role="alert">{{ error }}</p>
      <Teleport to="body"><img class="identity-card-print" :src="image" alt="" aria-hidden="true" /></Teleport>
    </template>
  </div>
</template>
