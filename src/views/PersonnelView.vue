<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronDown, ChevronLeft, ChevronRight, Plus, Search, Upload } from 'lucide-vue-next'
import { personStatus } from '../../shared/schema.js'
import { useAdmin } from '../store.js'
import Heading from '../components/Heading.vue'
import ImportDialog from '../components/ImportDialog.vue'
import PersonnelTable from '../components/PersonnelTable.vue'
import UiButton from '../components/UiButton.vue'

const store = useAdmin(), route = useRoute(), router = useRouter()
const search = ref(''), searchInput = ref(null), importer = ref(false), page = ref(1)
const pageSize = 10
const status = computed({ get: () => String(route.query.status || 'active'), set: (selected) => router.replace({ query: selected === 'active' ? {} : { status: selected } }) })
const filtered = computed(() => store.personnel.filter((person) => {
  const key = personStatus(person, store.settings.expiryDays).key
  if (status.value === 'active' && person.archived) return false
  if (status.value === 'attention' && !['expired', 'soon'].includes(key)) return false
  if (!['all', 'active', 'attention'].includes(status.value) && key !== status.value) return false
  const term = search.value.trim().toLowerCase()
  return `${person.name} ${person.registration}`.toLowerCase().includes(term)
}))
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)))
const visible = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
watch([status, search], () => { page.value = 1 })
watch(pages, () => { page.value = Math.min(pages.value, page.value) })
watch(() => route.query.search, async (value) => { if (value) { await nextTick(); searchInput.value?.focus() } }, { immediate: true })
</script>

<template>
  <Heading title="Data Personel" description="Kelola data personel K3, dokumen, dan riwayat arsip.">
    <UiButton variant="outline" @click="importer = true"><Upload :size="17" /> Impor Excel</UiButton><UiButton to="/personnel/create"><Plus :size="18" /> Tambah Personel</UiButton>
  </Heading>
  <section class="panel">
    <div class="table-tools"><label class="search-field"><Search :size="19" /><input ref="searchInput" v-model="search" aria-label="Cari personel" placeholder="Cari nama atau nomor registrasi…" /></label><label class="select-wrap"><select v-model="status" aria-label="Filter status"><option value="active">Personel aktif</option><option value="all">Semua personel</option><option value="attention">Perlu perhatian</option><option value="soon">Segera kedaluwarsa</option><option value="expired">Kedaluwarsa</option><option value="archived">Diarsipkan</option></select><ChevronDown :size="16" /></label></div>
    <PersonnelTable :rows="visible" :expiry-days="store.settings.expiryDays" empty="Tidak ada personel yang cocok." />
    <div class="table-footer"><span>{{ filtered.length ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, filtered.length)} dari ` : '' }}{{ filtered.length }} personel</span><div class="pagination"><UiButton size="icon" variant="outline" aria-label="Halaman sebelumnya" :disabled="page === 1" @click="page--"><ChevronLeft :size="17" /></UiButton><span>{{ page }} / {{ pages }}</span><UiButton size="icon" variant="outline" aria-label="Halaman berikutnya" :disabled="page === pages" @click="page++"><ChevronRight :size="17" /></UiButton></div></div>
  </section>
  <ImportDialog v-model:open="importer" />
</template>
