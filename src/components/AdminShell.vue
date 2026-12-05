<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { motion } from 'motion-v'
import { Archive, Bell, ChevronRight, CircleAlert, CircleCheck, DatabaseBackup, Files, LayoutDashboard, LayoutTemplate, LogOut, Menu, QrCode, Search, Settings, ShieldCheck, UsersRound, X } from 'lucide-vue-next'
import { daysUntil } from '../../shared/schema.js'
import { useAdmin } from '../store.js'

const store = useAdmin()
const route = useRoute()
const router = useRouter()
const menuOpen = ref(false)
const notifications = ref(false)
const groups = [
  { title: 'MENU UTAMA', items: [['/dashboard', 'Dashboard', LayoutDashboard], ['/personnel', 'Data Personel', UsersRound], ['/documents', 'Dokumen Personel', Files], ['/qr-generator', 'QR Card Generator', QrCode]] },
  { title: 'PENGELOLAAN', items: [['/templates', 'Template', LayoutTemplate], ['/settings', 'Pengaturan', Settings], ['/backup', 'Backup & Restore', DatabaseBackup]] },
]
const expiring = computed(() => store.personnel.filter((person) => {
  const days = daysUntil(person.expiryDate)
  return !person.archived && days !== null && days >= 0 && days <= store.settings.expiryDays
}))
const parentPath = computed(() => route.meta.parent === 'QR Generator' ? '/qr-generator' : '/personnel')
const active = (path) => route.path === path || route.path.startsWith(`${path}/`)
const storageTitle = computed(() => store.mode === 'cloud' ? 'Penyimpanan cloud' : 'Penyimpanan lokal')
const storageNote = computed(() => store.mode === 'cloud' ? 'Supabase · data tersinkron' : 'Database di perangkat ini')
watch(() => route.fullPath, () => { menuOpen.value = false; notifications.value = false })
watch(() => store.authenticated, (value) => { if (!value) router.replace({ path: '/login', query: { next: route.fullPath } }) })
async function signOut() {
  await store.logout()
  router.replace({ path: '/login' })
}
onMounted(async () => {
  await store.load()
  if (!store.authenticated) router.replace({ path: '/login', query: { next: route.fullPath } })
})
</script>

<template>
  <div class="admin-shell">
    <button v-if="menuOpen" class="mobile-overlay" aria-label="Tutup menu" @click="menuOpen = false"></button>
    <aside class="sidebar" :class="{ 'sidebar-open': menuOpen }">
      <RouterLink to="/dashboard" class="brand"><span class="brand-icon"><ShieldCheck :size="23" :stroke-width="2" /></span><span><strong>SIM<span>-</span>K3</strong><small>Manajemen Personel</small></span></RouterLink>
      <nav class="nav-groups" aria-label="Navigasi utama">
        <div v-for="group in groups" :key="group.title" class="nav-group">
          <p>{{ group.title }}</p>
          <RouterLink v-for="[path, label, icon] in group.items" :key="path" :to="path" class="nav-link" :class="{ 'nav-active': active(path) }"><component :is="icon" :size="18" :stroke-width="1.85" /><span>{{ label }}</span></RouterLink>
        </div>
      </nav>
      <div class="sidebar-bottom"><div class="local-state"><span class="local-dot" :class="{ 'cloud-dot': store.mode === 'cloud' }"></span><span><strong>{{ storageTitle }}</strong><small>{{ storageNote }}</small></span></div><button class="text-button sidebar-signout" @click="signOut"><LogOut :size="15" /> Keluar</button></div>
    </aside>
    <div class="shell-main">
      <div class="topbar">
        <div class="breadcrumbs"><button class="icon-button menu-toggle" aria-label="Buka menu" @click="menuOpen = true"><Menu :size="21" /></button><RouterLink v-if="route.meta.parent" :to="parentPath">{{ route.meta.parent }}</RouterLink><ChevronRight v-if="route.meta.parent" :size="15" /><span>{{ route.meta.title }}</span></div>
        <div class="top-actions">
          <button class="icon-button top-search" aria-label="Cari personel" @click="router.push({ path: '/personnel', query: { search: '1' } })"><Search :size="19" /></button>
          <div class="notification-wrap">
            <button class="icon-button notification-button" aria-label="Notifikasi masa berlaku" :aria-expanded="notifications" @click="notifications = !notifications"><Bell :size="19" /><span v-if="expiring.length" class="notification-dot"></span></button>
            <div v-if="notifications" class="notice-popover"><strong>Masa berlaku</strong><p v-if="!expiring.length">Belum ada dokumen yang segera habis.</p><RouterLink v-for="person in expiring.slice(0, 5)" :key="person.id" :to="`/personnel/${person.id}/detail`">{{ person.name }}</RouterLink><RouterLink v-if="expiring.length" to="/personnel?status=soon">Lihat semua</RouterLink></div>
          </div>
          <div class="top-divider"></div><div class="admin-avatar" title="Admin lokal">A</div><span class="admin-label">Admin</span>
        </div>
      </div>
      <main class="workspace">
        <div v-if="store.loading" class="panel loading-panel" role="status"><span class="spinner"></span> Memuat data personel…</div>
        <div v-else-if="store.error" class="panel loading-panel"><CircleAlert :size="22" /> {{ store.error }} <button class="text-button" @click="store.load()">Coba lagi</button></div>
        <RouterView v-else v-slot="{ Component, route: viewRoute }"><motion.div :key="viewRoute.path" :initial="{ opacity: 0, y: 5 }" :animate="{ opacity: 1, y: 0 }" :transition="{ duration: 0.18 }"><component :is="Component" /></motion.div></RouterView>
      </main>
    </div>
    <div class="toast-stack" aria-live="polite"><div v-for="notice in store.notices" :key="notice.id" class="toast" :class="`toast-${notice.tone}`"><component :is="notice.tone === 'success' ? CircleCheck : notice.tone === 'warning' ? CircleAlert : Archive" :size="19" /><span>{{ notice.message }}</span><button class="icon-button" aria-label="Tutup notifikasi" @click="store.notices = store.notices.filter(({ id }) => id !== notice.id)"><X :size="15" /></button></div></div>
  </div>
</template>
