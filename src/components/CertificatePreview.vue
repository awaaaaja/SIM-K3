<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { renderCertificate } from '../certificate-art.js'

const props = defineProps({
  person: { type: Object, required: true },
  certificate: { type: Object, default: () => ({}) },
})

const canvasHost = ref(null), loading = ref(true), error = ref('')
let version = 0, timer, controller

// Pratinjau mengikuti isian formulir dengan jeda singkat agar tidak merender
// ulang canvas pada setiap ketukan tombol.
async function draw() {
  const current = ++version
  controller?.abort()
  controller = new AbortController()
  loading.value = true
  error.value = ''
  try {
    const canvas = await renderCertificate(props.person, props.certificate, controller.signal)
    if (current !== version || !canvasHost.value) return
    canvas.className = 'certificate-canvas'
    canvasHost.value.replaceChildren(canvas)
  } catch (exception) {
    if (exception.name !== 'AbortError' && current === version) error.value = exception.message
  } finally {
    if (current === version) loading.value = false
  }
}

watch(
  () => [props.person, props.certificate],
  () => {
    clearTimeout(timer)
    timer = setTimeout(draw, 180)
  },
  { immediate: true, deep: true },
)

onBeforeUnmount(() => {
  version += 1
  clearTimeout(timer)
  controller?.abort()
})
</script>

<template>
  <div class="certificate-preview">
    <p v-if="loading" class="scan-status" role="status">Menyiapkan pratinjau…</p>
    <p v-if="error" class="feedback-error" role="alert">{{ error }}</p>
    <div ref="canvasHost" class="certificate-canvas-wrap"></div>
  </div>
</template>
