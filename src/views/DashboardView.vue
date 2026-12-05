<script setup>
import { computed } from 'vue'
import { Archive, CalendarClock, ChevronRight, Clock3, FileText, Plus, QrCode, ShieldCheck, UsersRound } from 'lucide-vue-next'
import { daysUntil } from '../../shared/schema.js'
import { formatDate } from '../lib.js'
import { useAdmin } from '../store.js'
import Heading from '../components/Heading.vue'
import UiButton from '../components/UiButton.vue'
import PersonAvatar from '../components/PersonAvatar.vue'
import PersonnelTable from '../components/PersonnelTable.vue'

const store = useAdmin()
const active = computed(() => store.personnel.filter((person) => !person.archived))
const documents = computed(() => active.value.reduce((total, person) => total + person.documents.length, 0))
const expiring = computed(() => active.value.map((person) => ({ person, days: daysUntil(person.expiryDate) }))
  .filter(({ days }) => days !== null && days <= store.settings.expiryDays).sort((a, b) => a.days - b.days))
const soon = computed(() => expiring.value.filter(({ days }) => days >= 0).length)
const archived = computed(() => store.personnel.length - active.value.length)
const stats = computed(() => [
  { title: 'Total personel', value: store.personnel.length, icon: UsersRound, tone: 'blue', text: `${active.value.length} aktif${archived.value ? ` · ${archived.value} arsip` : ''}`, to: '/personnel' },
  { title: 'QR tersedia', value: active.value.length, icon: QrCode, tone: 'violet', text: 'Satu QR per personel aktif', to: '/qr-generator' },
  { title: 'Dokumen tersimpan', value: documents.value, icon: FileText, tone: 'teal', text: 'Dokumen asli personel aktif', to: '/documents' },
  { title: 'Segera kedaluwarsa', value: soon.value, icon: CalendarClock, tone: 'amber', text: `Dalam ${store.settings.expiryDays} hari ke depan`, to: '/personnel?status=soon' },
])
const label = (days) => days < 0 ? 'Kedaluwarsa' : days === 0 ? 'Hari ini' : `${days} hari lagi`
</script>

<template>
  <Heading title="Dashboard" description="Pantau personel, dokumen, dan QR K3 dalam satu tempat."><UiButton to="/personnel/create"><Plus :size="18" /> Tambah Personel</UiButton></Heading>
  <section class="dashboard-banner">
    <div class="banner-copy"><span class="banner-icon"><ShieldCheck :size="21" /></span><div><h2>Sistem Manajemen Personel K3</h2><p>Kelola dokumen asli dan bagikan profil personel melalui QR Code.</p></div></div>
    <UiButton to="/qr-generator" variant="white"><QrCode :size="17" /> QR Card Generator</UiButton>
    <div class="banner-art" aria-hidden="true"><ShieldCheck :size="179" :stroke-width="0.65" /></div>
  </section>
  <section class="stats-grid" aria-label="Ringkasan dashboard">
    <RouterLink v-for="stat in stats" :key="stat.title" class="panel stat-card" :to="stat.to">
      <div class="stat-head"><span>{{ stat.title }}</span><span class="stat-icon" :class="`tone-${stat.tone}`"><component :is="stat.icon" :size="20" /></span></div>
      <strong>{{ stat.value }}</strong><small>{{ stat.text }}</small>
    </RouterLink>
  </section>
  <div class="dashboard-grid">
    <section class="panel dashboard-table">
      <div class="panel-heading"><div><h2>Daftar Personel</h2><p>Personel aktif yang terakhir ditambahkan</p></div><RouterLink class="text-button" to="/personnel">Lihat semua <ChevronRight :size="16" /></RouterLink></div>
      <PersonnelTable :rows="active.slice(0, 5)" :expiry-days="store.settings.expiryDays" compact />
    </section>
    <section class="panel expiry-panel">
      <div class="panel-heading"><div class="expiry-heading"><span class="stat-icon tone-amber"><Clock3 :size="19" /></span><div><h2>Masa Berlaku</h2><p>Perlu diperhatikan</p></div></div></div>
      <div v-if="expiring.length" class="expiry-list">
        <RouterLink v-for="{ person, days } in expiring.slice(0, 5)" :key="person.id" class="expiry-item" :to="`/personnel/${person.id}/detail`">
          <PersonAvatar :person="person" :size="34" /><span class="expiry-name"><strong>{{ person.name }}</strong><small>{{ formatDate(person.expiryDate) }}</small></span><span class="expiry-tag" :class="{ 'expiry-overdue': days < 0 }">{{ label(days) }}</span>
        </RouterLink>
      </div>
      <div v-else class="empty-state expiry-empty"><span class="empty-icon"><Archive :size="20" /></span><strong>Belum ada masa berlaku yang perlu ditinjau.</strong></div>
      <RouterLink class="expiry-footer text-button" to="/personnel?status=attention">Lihat masa berlaku <ChevronRight :size="16" /></RouterLink>
    </section>
  </div>
</template>
