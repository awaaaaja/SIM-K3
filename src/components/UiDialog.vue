<script setup>
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import { X } from 'lucide-vue-next'

defineProps({ open: Boolean, title: String, description: String, wide: Boolean })
defineEmits(['update:open'])
</script>

<template>
  <DialogRoot :open="open" @update:open="$emit('update:open', $event)">
    <DialogPortal>
      <DialogOverlay class="dialog-overlay" />
      <DialogContent class="dialog-content" :class="{ 'dialog-wide': wide }">
        <div class="dialog-heading"><DialogTitle>{{ title }}</DialogTitle><DialogClose class="icon-button" aria-label="Tutup"><X :size="19" /></DialogClose></div>
        <DialogDescription class="dialog-description" :class="{ 'sr-only': !description }">{{ description || title }}</DialogDescription>
        <slot />
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
