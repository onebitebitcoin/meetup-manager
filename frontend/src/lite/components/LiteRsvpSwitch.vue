<template>
  <button
    type="button"
    role="switch"
    class="l-switch"
    :class="[going ? 'going' : maybe ? 'maybe' : 'no', { saving: busy }]"
    :aria-checked="going"
    :aria-busy="busy"
    :aria-label="`${meetup.title} 참석`"
    :disabled="busy || (store.rsvpClosed && !going)"
    @click="toggle"
  >
    <span class="l-switch-track"><span class="l-switch-thumb" /></span>
    <span class="l-switch-label">{{ going ? '참석' : maybe ? '미정' : '불참' }}</span>
  </button>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { liteApi } from '../api'
import { useLiteStore } from '../store'

// 홈의 참석 스위치. 아직 응답하지 않은 모임도 꺼진 불참 상태로 보이고, 켜면 참석으로 신청한다.
// 이름이 없는 방문자는 켜는 순간 자동 닉네임으로 가입한다.
const props = defineProps({ meetup: { type: Object, required: true } })
// 응답을 바꾸면 홈이 목록을 다시 불러오도록 알린다
const emit = defineEmits(['changed'])

const store = useLiteStore()
const busy = ref(false)
// 누른 즉시 스위치를 옮겨 두는 값. 서버 응답을 기다리는 동안과 홈 목록이 새로 올 때까지 이 값을 보여 준다.
const pending = ref(null)
const shown = computed(() => pending.value ?? props.meetup.my_status)
const going = computed(() => shown.value === 'going')
// 미정도 채팅방에는 들어갈 수 있으므로 불참으로 보여 주지 않는다
const maybe = computed(() => shown.value === 'maybe')
// 바꾼 직후 연달아 누르면 참석이 곧바로 불참으로 되돌아가므로 잠깐 막는다
const LOCK_MS = 1500
let lockedUntil = 0

// 홈이 목록을 다시 받아 실제 상태가 바뀌면 임시 값을 버린다
watch(() => props.meetup.my_status, () => { pending.value = null })

const toggle = async () => {
  if (busy.value || Date.now() < lockedUntil) return
  const next = going.value ? 'no' : 'going'
  busy.value = true
  pending.value = next
  const ok = (await store.ensureMember())
    && (await store.act(() => liteApi.rsvp(props.meetup.id, next), next === 'going' ? '참석으로 바꿨어요' : '불참으로 바꿨어요', next))
  busy.value = false
  if (!ok) {
    // 실패하면 원래 상태로 되돌린다(오류 알림은 store가 띄운다)
    pending.value = null
    return
  }
  lockedUntil = Date.now() + LOCK_MS
  emit('changed')
}
</script>
