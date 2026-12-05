<script setup>
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { KeyRound, ShieldCheck } from 'lucide-vue-next'
import { useAdmin } from '../store.js'
import UiButton from '../components/UiButton.vue'

const store = useAdmin(), route = useRoute(), router = useRouter()
const password = ref(''), busy = ref(false), error = ref('')
const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') ? route.query.next : '/dashboard'

onMounted(async () => {
  await store.checkSession()
  if (store.authenticated) router.replace(next)
})

async function submit() {
  if (!password.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await store.login(password.value)
    router.replace(next)
  } catch (exception) { error.value = exception.message }
  finally { busy.value = false }
}
</script>

<template>
  <main class="public-home">
    <section class="panel public-welcome login-card">
      <span class="public-icon"><ShieldCheck :size="31" /></span>
      <h1>SIM-K3</h1>
      <p>Masuk untuk membuka dashboard personel, dokumen, dan kartu QR.</p>
      <form class="login-form" @submit.prevent="submit">
        <label class="field"><span>Kata sandi admin</span><input v-model="password" type="password" autocomplete="current-password" required autofocus placeholder="Masukkan kata sandi" /></label>
        <p v-if="error" class="feedback-error" role="alert">{{ error }}</p>
        <p v-else-if="store.needsPassword" class="feedback-info">Dashboard online belum diaktifkan. Atur variabel <code>ADMIN_PASSWORD</code> pada deployment.</p>
        <UiButton type="submit" :disabled="busy || !password"><KeyRound :size="17" /> {{ busy ? 'Memeriksa…' : 'Masuk' }}</UiButton>
      </form>
      <RouterLink class="text-button" to="/p/contoh">Lihat contoh hasil scan</RouterLink>
    </section>
  </main>
</template>
