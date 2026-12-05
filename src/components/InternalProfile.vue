<script setup>
import { computed } from 'vue'
import { defaultSettings } from '../../shared/schema.js'
import ministryMark from '../assets/profile-ministry-mark.png'
import footerMarks from '../assets/profile-footer-marks.png'
import PersonAvatar from './PersonAvatar.vue'

const props = defineProps({ person: { type: Object, required: true }, theme: { type: Object, default: () => defaultSettings.theme } })
const details = computed(() => [
  ['Nama', props.person.name],
  ...((props.theme?.showBirth ?? defaultSettings.theme.showBirth) ? [['Tempat lahir', props.person.birthPlace], ['Tanggal lahir', props.person.birthDate]] : []),
  ['Golongan darah', props.person.bloodType],
  ['Jenis personel', props.person.personnelType], ['Jenis alat', props.person.equipmentType], ['Klasifikasi', props.person.classification],
  ['No registrasi', props.person.registration], ['Kelas', props.person.grade], ['Masa berlaku', props.person.expiryDate],
])
</script>

<template>
  <article class="internal-profile">
    <header class="profile-header">
      <h1 class="sr-only">Hasil Scan QR Personil</h1>
      <img class="profile-ministry-mark" :src="ministryMark" alt="Logo referensi Kementerian Ketenagakerjaan Republik Indonesia" width="449" height="141" />
      <div class="profile-portrait" :aria-label="`Foto ${person.name}`" role="img"><PersonAvatar :person="person" :size="170" /></div>
    </header>
    <dl class="profile-data"><div v-for="[label, value] in details" :key="label"><dt>{{ label }}</dt><dd>{{ value || '—' }}</dd></div></dl>
    <div class="profile-footer">
      <img class="profile-footer-marks" :src="footerMarks" alt="Logo referensi keselamatan kerja, K3 Indonesia Maju, dan G20 Indonesia 2022" width="730" height="148" />
    </div>
  </article>
</template>
