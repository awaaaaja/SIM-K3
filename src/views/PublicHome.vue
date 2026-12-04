<script setup>
import { QrCode, ShieldCheck } from 'lucide-vue-next'
import UiButton from '../components/UiButton.vue'
</script>

<template>
  <main class="public-home"><section class="panel public-welcome"><span class="public-icon"><ShieldCheck :size="31" /></span><h1>SIM-K3</h1><p>Pindai QR personel K3 dengan kamera ponsel untuk membuka profil, kartu internal, dan dokumen yang dibagikan.</p><UiButton to="/p/contoh"><QrCode :size="18" /> Lihat Contoh Hasil Scan</UiButton></section></main>
</template>
