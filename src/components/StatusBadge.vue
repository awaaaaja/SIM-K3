<script setup>
import { computed } from 'vue'
import { personStatus } from '../../shared/schema.js'
const props = defineProps({ person: Object, expiryDays: Number })
const status = computed(() => personStatus(props.person, props.expiryDays))
</script>

<template><span class="status-badge" :class="`status-${status.tone}`"><span></span>{{ status.label }}</span></template>
