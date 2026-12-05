<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Eye, QrCode } from 'lucide-vue-next'
import { useAdmin } from '../store.js'
import { scanHref } from '../lib.js'
import Heading from '../components/Heading.vue'
import PersonnelCard from '../components/PersonnelCard.vue'
import UiButton from '../components/UiButton.vue'

const route = useRoute(), store = useAdmin()
const person = computed(() => store.personnel.find(({ id, archived }) => id === route.params.id && !archived))
const address = computed(() => person.value ? scanHref(person.value.id, store.settings.publicBaseUrl) : '')
</script>

<template>
  <Heading title="Generate Card" description="Buat kartu personel dari master template dengan data dan QR dinamis, lalu unduh sebagai PNG atau PDF.">
    <UiButton v-if="person" :to="`/qr-generator?id=${person.id}`" variant="outline"><QrCode :size="17" /> QR Generator</UiButton>
  </Heading>
  <section v-if="person" class="panel card-workspace">
    <div class="panel-heading"><div><h2>{{ person.name }}</h2><p>{{ person.registration }}</p></div><UiButton :to="`/p/${person.id}`" variant="outline" size="sm" target="_blank" rel="noopener"><Eye :size="16" /> Lihat Profil</UiButton></div>
    <p v-if="store.settings.publicBaseUrl.startsWith('https://') && !person.publishedAt" class="feedback-info card-access-notice">Publikasikan profil dari halaman Detail Personel agar QR kartu dapat dibuka lewat internet.</p>
    <PersonnelCard :person="person" :address="address" :theme="store.settings.theme" />
  </section>
  <section v-else class="panel empty-state"><p>Personel aktif tidak ditemukan.</p><UiButton to="/personnel">Data Personel</UiButton></section>
</template>
