<script setup>
import { reactive, ref } from 'vue'
import { CalendarClock, Cloud, Globe, Save } from 'lucide-vue-next'
import { useAdmin } from '../store.js'
import Heading from '../components/Heading.vue'
import UiButton from '../components/UiButton.vue'

const store = useAdmin()
const model = reactive({ publicBaseUrl: store.settings.publicBaseUrl, expiryDays: store.settings.expiryDays })
const error = ref(''), busy = ref(false)
async function save() {
  busy.value = true
  error.value = ''
  try {
    await store.saveSettings({ ...store.settings, ...model, publicBaseUrl: model.publicBaseUrl.trim() })
    model.publicBaseUrl = store.settings.publicBaseUrl
    store.notify('Pengaturan disimpan.')
  } catch (exception) { error.value = exception.message }
  finally { busy.value = false }
}
</script>

<template>
  <Heading title="Pengaturan" description="Konfigurasi alamat pemindaian dan pengingat masa berlaku." />
  <form class="settings-stack" @submit.prevent="save">
    <section class="panel side-panel"><div class="setting-heading"><span class="stat-icon tone-blue"><Globe :size="20" /></span><div><h2>Domain Pemindaian</h2><p>Alamat dasar yang disematkan pada setiap QR.</p></div></div><label class="field"><span>Alamat dasar</span><input v-model="model.publicBaseUrl" type="url" placeholder="https://sim-k3.vercel.app" /></label><p class="feedback-info">Kosongkan untuk memakai alamat lokal. Jika domain diubah, QR yang sudah diunduh tetap mengarah ke domain sebelumnya.</p></section>
    <section class="panel side-panel"><div class="setting-heading"><span class="stat-icon tone-amber"><CalendarClock :size="20" /></span><div><h2>Pengingat Masa Berlaku</h2><p>Tentukan kapan personel ditandai sebagai segera kedaluwarsa.</p></div></div><label class="field small-field"><span>Hari sebelum kedaluwarsa</span><input v-model.number="model.expiryDays" type="number" min="1" max="365" required /></label></section>
    <section class="panel side-panel"><div class="setting-heading"><span class="stat-icon tone-teal"><Cloud :size="20" /></span><div><h2>Supabase</h2><p>{{ store.cloudConfigured ? (store.mode === 'cloud' ? 'Dashboard dan publikasi memakai Supabase.' : 'Publikasi profil memakai Supabase.') : 'Konfigurasi Supabase belum diisi pada server.' }}</p></div></div></section>
    <p v-if="error" class="feedback-error" role="alert">{{ error }}</p><div class="form-actions"><UiButton type="submit" :disabled="busy"><Save :size="17" /> {{ busy ? 'Menyimpan…' : 'Simpan Pengaturan' }}</UiButton></div>
  </form>
</template>
