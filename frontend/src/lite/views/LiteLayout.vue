<template>
  <div class="lite-root">
    <div class="lite-shell">
      <div
        v-if="navigating"
        class="l-navbar"
        role="progressbar"
        aria-label="화면 불러오는 중"
      />
      <LiteLoading v-if="!store.ready" />
      <router-view v-else />
      <LiteToast />
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useLiteStore } from '../store'
import { dropHome, prefetchHome } from '../homePrefetch'
import LiteLoading from '../components/LiteLoading.vue'
import LiteToast from '../components/LiteToast.vue'
import '../lite.css'

const store = useLiteStore()
const route = useRoute()
const router = useRouter()

// 화면 코드를 내려받는 동안(지연 로딩) 상단에 진행 막대를 띄운다
const navigating = ref(false)
const removeBefore = router.beforeEach(() => { navigating.value = true })
const removeAfter = router.afterEach(() => { navigating.value = false })
const removeError = router.onError(() => { navigating.value = false })
onBeforeUnmount(() => {
  removeBefore()
  removeAfter()
  removeError()
})

onMounted(async () => {
  const hadToken = store.hasToken
  if (route.name === 'LiteHome') prefetchHome()
  await store.init()
  if (hadToken && !store.hasToken) dropHome()
})
</script>
