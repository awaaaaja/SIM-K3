<script setup>
import { ShieldCheck } from 'lucide-vue-next'
import { computed } from 'vue'
import { defaultSettings } from '../../shared/schema.js'
import PersonAvatar from './PersonAvatar.vue'

const props = defineProps({ person: { type: Object, required: true }, theme: { type: Object, default: () => defaultSettings.theme } })
const theme = computed(() => ({ ...defaultSettings.theme, ...props.theme }))
const details = computed(() => [
  ['Nama', props.person.name],
  ...(theme.value.showBirth ? [['Tempat lahir', props.person.birthPlace], ['Tanggal lahir', props.person.birthDate]] : []),
  ['Jenis personel', props.person.personnelType], ['Jenis alat', props.person.equipmentType], ['Klasifikasi', props.person.classification],
  ['No registrasi', props.person.registration], ['Kelas', props.person.grade], ['Masa berlaku', props.person.expiryDate],
])
</script>

<template>
  <article class="internal-profile" :style="{ '--profile-accent': theme.color }">
    <header class="profile-header">
      <h1>Hasil Scan QR Personil</h1>
      <div class="profile-brand"><span><ShieldCheck aria-hidden="true" /></span><div><strong>SIM-K3</strong><p>{{ theme.organization }}</p></div></div>
      <div class="profile-portrait" :aria-label="`Foto ${person.name}`" role="img"><PersonAvatar :person="person" :size="170" /></div>
    </header>
    <dl class="profile-data"><div v-for="[label, value] in details" :key="label"><dt>{{ label }}</dt><dd>{{ value || '—' }}</dd></div></dl>
    <footer class="profile-footer"><ShieldCheck aria-hidden="true" /><span>SIM-K3</span></footer>
  </article>
</template>
