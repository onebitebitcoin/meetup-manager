<template>
  <span
    v-if="attending"
    class="l-chip going l-attend-chip"
  >
    <Check :size="16" />참석 중
  </span>
  <button
    v-else-if="canAttend"
    type="button"
    class="l-go-chat"
    :disabled="store.rsvpClosed"
    @click="router.push({ path: `/m/${meetup.id}/info`, query: { join: '1' } })"
  >
    {{ store.rsvpClosed ? '신청 마감' : '참석하기' }}
  </button>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Check } from 'lucide-vue-next'
import { useLiteStore } from '../store'

// 홈 카드의 참석 표시. 신청은 모임 정보 화면에서 닉네임을 받은 뒤 한다.
const props = defineProps({ meetup: { type: Object, required: true } })

const router = useRouter()
const store = useLiteStore()
const attending = computed(() => ['going', 'maybe'].includes(props.meetup.my_status))
const canAttend = computed(() => !store.isHost && store.isOpen && !props.meetup.cancelled)
</script>
