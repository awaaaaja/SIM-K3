<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({ url: { type: String, required: true } })
const container = ref(null), loading = ref(true), error = ref('')
let activeTask, version = 0

async function render(url) {
  const current = ++version
  activeTask?.destroy().catch(() => {})
  loading.value = true
  error.value = ''
  await nextTick()
  if (!container.value) return
  container.value.replaceChildren()
  try {
    const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
    if (current !== version) return
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    activeTask = pdfjs.getDocument({ url, isEvalSupported: false })
    const pdf = await activeTask.promise
    for (let number = 1; number <= pdf.numPages; number += 1) {
      if (current !== version) return
      const page = await pdf.getPage(number)
      if (current !== version) return
      const width = container.value.clientWidth || 640
      const original = page.getViewport({ scale: 1 })
      const scale = Math.min(2.5, width / original.width * Math.min(devicePixelRatio || 1, 1.75))
      const viewport = page.getViewport({ scale })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      canvas.setAttribute('aria-label', `Halaman ${number} dari ${pdf.numPages}`)
      await page.render({ canvas, viewport }).promise
      if (current !== version) return
      container.value.append(canvas)
      loading.value = false
      page.cleanup()
    }
  } catch {
    if (current === version) { error.value = 'Pratinjau PDF gagal dimuat. Gunakan tombol Buka file asli.'; loading.value = false }
  }
}

watch(() => props.url, render, { immediate: true, flush: 'post' })
onBeforeUnmount(() => { version += 1; activeTask?.destroy().catch(() => {}) })
</script>

<template><div class="pdf-document"><p v-if="loading" class="scan-status" role="status">Memuat dokumen PDF…</p><p v-if="error" class="feedback-error" role="alert">{{ error }}</p><div ref="container" class="pdf-pages"></div></div></template>
