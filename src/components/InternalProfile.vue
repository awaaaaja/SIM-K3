<script setup>
import { ShieldCheck } from 'lucide-vue-next'
import { computed } from 'vue'
import { defaultSettings } from '../../shared/schema.js'
import { formatDate } from '../lib.js'
import PersonAvatar from './PersonAvatar.vue'

const props = defineProps({ person: { type: Object, required: true }, theme: { type: Object, default: () => defaultSettings.theme } })
const details = computed(() => [
  ...(props.theme.showBirth ? [['Tempat lahir', props.person.birthPlace], ['Tanggal lahir', formatDate(props.person.birthDate)]] : []),
  ['Jenis personel', props.person.personnelType], ['Jenis alat', props.person.equipmentType], ['Klasifikasi', props.person.classification],
  ['Nomor registrasi', props.person.registration], ['Kelas', props.person.grade], ['Masa berlaku', formatDate(props.person.expiryDate)],
])
</script>

<template>
  <article class="internal-profile" :style="{ '--profile-accent': theme.color }">
    <header class="internal-header"><ShieldCheck :size="25" /><div><strong>Profil Internal Personel</strong><span>{{ theme.organization }}</span></div></header>
    <div class="internal-person"><PersonAvatar :person="person" :size="76" /><h1>{{ person.name }}</h1><p>{{ person.personnelType || 'Personel K3' }}</p></div>
    <dl><div v-for="[label, value] in details" :key="label"><dt>{{ label }}</dt><dd>{{ value || '—' }}</dd></div></dl>
    <footer>Profil internal · Bukan lisensi resmi</footer>
  </article>
</template>
