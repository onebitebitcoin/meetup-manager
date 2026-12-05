<template>
  <Transition name="l-toast">
    <div
      v-if="store.toast"
      :key="store.toast.id"
      class="l-toast"
      :class="store.toast.kind"
      role="status"
    >
      <TriangleAlert
        v-if="store.toast.kind === 'error'"
        :size="20"
      />
      <XCircle
        v-else-if="store.toast.kind === 'no'"
        :size="20"
      />
      <CheckCircle2
        v-else
        :size="20"
      />
      <span>{{ store.toast.message }}</span>
    </div>
  </Transition>
</template>

<script setup>
import { TriangleAlert, CheckCircle2, XCircle } from 'lucide-vue-next'
import { useLiteStore } from '../store'

const store = useLiteStore()
</script>
