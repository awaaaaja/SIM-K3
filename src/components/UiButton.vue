<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { cva } from 'class-variance-authority'
import { cn } from '../lib.js'

const props = defineProps({ variant: { type: String, default: 'primary' }, size: { type: String, default: 'default' }, to: [String, Object], href: String, type: { type: String, default: 'button' }, disabled: Boolean, class: String })
const styles = cva('ui-button', { variants: { variant: { primary: 'btn-primary', outline: 'btn-outline', ghost: 'btn-ghost', danger: 'btn-danger', white: 'btn-white' }, size: { default: '', sm: 'btn-sm', icon: 'btn-icon' } } })
const classes = computed(() => cn(styles({ variant: props.variant, size: props.size }), props.class))
</script>

<template>
  <RouterLink v-if="to" :to="to" :class="classes"><slot /></RouterLink>
  <a v-else-if="href" :href="href" :class="classes"><slot /></a>
  <button v-else :type="type" :disabled="disabled" :class="classes"><slot /></button>
</template>
