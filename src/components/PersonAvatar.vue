<script setup>
import { computed } from 'vue'
import { demoId, initials, poster } from '../lib.js'
const props = defineProps({ person: { type: Object, required: true }, size: { type: Number, default: 38 } })
const tone = computed(() => [...(props.person?.name ?? '')].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5)
</script>

<template>
  <span class="person-avatar" :class="`avatar-${tone}`" :style="{ '--avatar-size': `${size}px` }" aria-hidden="true">
    <img v-if="person.photo?.url" :src="person.photo.url" alt="" />
    <span v-else-if="person.demo && person.id === demoId" class="demo-avatar" :style="{ backgroundImage: `url('${poster}')` }" />
    <span v-else>{{ initials(person.name) }}</span>
  </span>
</template>
