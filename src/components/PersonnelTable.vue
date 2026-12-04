<script setup>
import { Ellipsis, Eye, Pencil, QrCode, SearchX } from 'lucide-vue-next'
import { DropdownMenuRoot, DropdownMenuTrigger, DropdownMenuPortal, DropdownMenuContent, DropdownMenuItem } from 'reka-ui'
import { useRouter } from 'vue-router'
import { formatDate } from '../lib.js'
import PersonAvatar from './PersonAvatar.vue'
import StatusBadge from './StatusBadge.vue'

defineProps({ rows: { type: Array, required: true }, expiryDays: Number, compact: Boolean, empty: { type: String, default: 'Belum ada personel.' } })
const router = useRouter()
</script>

<template>
  <div v-if="rows.length" class="table-scroll">
    <table class="data-table">
      <thead><tr><th>Nama Personel</th><th>Nomor Registrasi</th><th v-if="!compact">Jenis Personel</th><th>Masa Berlaku</th><th>Status</th><th><span class="sr-only">Aksi</span></th></tr></thead>
      <tbody>
        <tr v-for="person in rows" :key="person.id">
          <td><RouterLink class="person-cell" :to="`/personnel/${person.id}/detail`"><PersonAvatar :person="person" /><span><strong>{{ person.name }}</strong><small>{{ compact ? person.personnelType || '—' : person.classification || '—' }}</small></span></RouterLink></td>
          <td class="registration">{{ person.registration }}</td>
          <td v-if="!compact">{{ person.personnelType || '—' }}</td>
          <td class="nowrap">{{ formatDate(person.expiryDate) }}</td>
          <td><StatusBadge :person="person" :expiry-days="expiryDays" /></td>
          <td>
            <DropdownMenuRoot>
              <DropdownMenuTrigger class="icon-button" :aria-label="`Aksi ${person.name}`"><Ellipsis :size="20" /></DropdownMenuTrigger>
              <DropdownMenuPortal><DropdownMenuContent class="dropdown" :side-offset="5" align="end">
                <DropdownMenuItem class="dropdown-item" @select="router.push(`/personnel/${person.id}/detail`)"><Eye :size="16" /> Lihat detail</DropdownMenuItem>
                <DropdownMenuItem class="dropdown-item" @select="router.push(`/personnel/${person.id}/edit`)"><Pencil :size="16" /> Edit data</DropdownMenuItem>
                <DropdownMenuItem v-if="!person.archived" class="dropdown-item" @select="router.push(`/qr-generator?id=${person.id}`)"><QrCode :size="16" /> Buka QR</DropdownMenuItem>
              </DropdownMenuContent></DropdownMenuPortal>
            </DropdownMenuRoot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
  <div v-else class="empty-state"><span class="empty-icon"><SearchX :size="22" /></span><strong>{{ empty }}</strong></div>
</template>
