<template>
  <div
    class="l-loading"
    role="status"
    aria-live="polite"
  >
    <LoaderCircle
      class="l-spin"
      :size="24"
      aria-hidden="true"
    />
    <span>{{ label }}</span>
  </div>
</template>

<script setup>
import { LoaderCircle } from 'lucide-vue-next'

defineProps({ label: { type: String, default: '불러오는 중' } })
</script>
