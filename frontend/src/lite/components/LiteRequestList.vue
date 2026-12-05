<template>
  <div class="l-body">
    <button
      class="l-btn p"
      @click="router.push('/new-request')"
    >
      <Plus :size="18" />이런 모임 열어주세요
    </button>
    <p
      v-if="error"
      class="l-state"
    >
      {{ error }}
    </p>
    <LiteLoading v-else-if="!loaded" />
    <LiteRequestCard
      v-for="request in requests"
      :key="request.id"
      :request="request"
      @updated="replace"
    />
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import { liteApi } from '../api'
import LiteLoading from './LiteLoading.vue'
import LiteRequestCard from './LiteRequestCard.vue'

const router = useRouter()
const requests = ref([])
const error = ref('')
const loaded = ref(false)

const replace = (next) => {
  requests.value = requests.value.map((r) => (r.id === next.id ? next : r))
}

onMounted(async () => {
  try {
    requests.value = (await liteApi.requests()).requests
  } catch (e) {
    error.value = e.message
  }
  loaded.value = true
})
</script>
