<script setup>
import { reactive, ref } from 'vue'
import { Check, Monitor, Save, Smartphone } from 'lucide-vue-next'
import { defaultSettings } from '../../shared/schema.js'
import { useAdmin } from '../store.js'
import Heading from '../components/Heading.vue'
import InternalProfile from '../components/InternalProfile.vue'
import UiButton from '../components/UiButton.vue'

const store = useAdmin()
const theme = reactive({ ...store.settings.theme })
const device = ref('mobile'), busy = ref(false), error = ref('')
const palette = [['#1456d9', 'Biru'], ['#087b71', 'Hijau'], ['#4338a5', 'Ungu'], ['#19386a', 'Navy']]
const example = { name: 'Raka Pratama', birthPlace: 'Padang', birthDate: '1998-06-15', personnelType: 'Petugas K3', equipmentType: 'Forklift', classification: 'Operator Pesawat Angkat', registration: 'SIM-K3-DEMO', grade: 'Kelas II', expiryDate: '2031-10-21' }

async function save() {
  busy.value = true
  error.value = ''
  try {
    await store.saveSettings({ ...store.settings, theme })
    store.notify('Template profil disimpan.')
  } catch (exception) { error.value = exception.message }
  finally { busy.value = false }
}
</script>

<template>
  <Heading title="Template" description="Atur tampilan profil internal untuk personel tanpa dokumen asli."><UiButton href="/p/demo" target="_blank" rel="noopener" variant="outline">Lihat Contoh Dokumen</UiButton></Heading>
  <div class="detail-layout template-layout">
    <form class="panel side-panel stack" @submit.prevent="save">
      <h2>Desain Profil Internal</h2>
      <label class="field"><span>Nama organisasi</span><input v-model="theme.organization" required maxlength="90" /></label>
      <fieldset class="field"><legend>Warna utama</legend><div class="palette"><button v-for="[color, label] in palette" :key="color" type="button" :style="{ backgroundColor: color }" :aria-label="label" :aria-pressed="theme.color === color" @click="theme.color = color"><Check v-if="theme.color === color" :size="18" /></button></div></fieldset>
      <label class="check-label"><input v-model="theme.showBirth" type="checkbox" /> Tampilkan tempat dan tanggal lahir</label>
      <p class="feedback-info">Sinkronkan kembali profil yang sudah dipublikasikan untuk menerapkan template baru.</p>
      <p v-if="error" class="feedback-error" role="alert">{{ error }}</p>
      <div class="wrap-actions"><UiButton type="submit" :disabled="busy"><Save :size="17" /> {{ busy ? 'Menyimpan…' : 'Simpan Template' }}</UiButton><UiButton variant="ghost" @click="Object.assign(theme, defaultSettings.theme)">Reset tampilan</UiButton></div>
    </form>
    <section class="panel side-panel"><div class="template-head"><h2>Pratinjau</h2><div class="device-toggle"><UiButton :variant="device === 'mobile' ? 'primary' : 'outline'" size="icon" aria-label="Pratinjau mobile" @click="device = 'mobile'"><Smartphone :size="17" /></UiButton><UiButton :variant="device === 'desktop' ? 'primary' : 'outline'" size="icon" aria-label="Pratinjau desktop" @click="device = 'desktop'"><Monitor :size="18" /></UiButton></div></div><div class="template-preview" :class="`template-${device}`"><InternalProfile :person="example" :theme="theme" /></div></section>
  </div>
</template>
