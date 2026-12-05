<template>
  <button
    v-if="open"
    type="button"
    class="l-fab-backdrop"
    aria-label="메뉴 닫기"
    @click="open = false"
  />
  <div class="l-fab">
    <div
      v-if="open"
      class="l-fab-menu"
    >
      <template v-if="store.isHost">
        <p
          v-if="failed"
          class="l-fab-empty"
        >
          불러오지 못했어요
        </p>
        <p
          v-else-if="loaded && !rooms.length"
          class="l-fab-empty"
        >
          1:1 대화가 없어요
        </p>
        <button
          v-for="room in rooms"
          :key="room.room_id"
          type="button"
          @click="go(`/seminar/${room.seminar_id}`)"
        >
          <GraduationCap :size="20" />
          <span class="l-fab-room">
            <b>{{ room.title }}</b>
            <span>{{ room.last_message || '첨부 파일' }}</span>
          </span>
          <span
            v-if="room.unread_count"
            class="l-badge"
          >{{ countLabel(room.unread_count) }}</span>
        </button>
      </template>
      <template v-else>
        <button
          type="button"
          @click="go('/seminar')"
        >
          <GraduationCap :size="20" />
          <span class="l-grow">1:1 세미나</span>
          <span
            v-if="seminarUnread"
            class="l-badge"
          >{{ countLabel(seminarUnread) }}</span>
          <span
            v-else-if="seminar && seminar.status !== 'guide'"
            class="l-chip"
            :class="STATUS_CLASS[seminar.status]"
          >{{ SEMINAR_STATUS_LABEL[seminar.status] }}</span>
        </button>
        <button
          type="button"
          @click="go('/new-request')"
        >
          <Hand :size="20" />
          <span class="l-grow">이런 모임 열어주세요</span>
        </button>
      </template>
    </div>
    <button
      type="button"
      class="l-fab-btn"
      :aria-label="buttonLabel"
      :aria-expanded="open"
      @click="toggle"
    >
      <X
        v-if="open"
        :size="24"
      />
      <template v-else>
        <MessageCircle :size="20" />
        <b class="l-fab-ask">채팅</b>
        <span
          v-if="total"
          class="l-badge l-fab-badge"
        >{{ countLabel(total) }}</span>
      </template>
    </button>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { GraduationCap, Hand, MessageCircle, X } from 'lucide-vue-next'
import { liteApi } from '../api'
import { SEMINAR_STATUS_LABEL } from '../format'
import { useLiteStore } from '../store'

// 홈의 채팅 진입점. 회원은 내 1:1 세미나와 모임 요청, 운영자는 1:1 대화 목록(안 읽은 수 포함)을 메뉴에서 바로 고른다.
// seminar가 없으면 아직 시작하지 않은 상태다. 안 읽은 수는 열 때와 일정 간격으로 다시 받고, 실패하면 숫자를 숨긴다.
defineProps({ seminar: { type: Object, default: null } })

const POLL_MS = 30000
const STATUS_CLASS = { guide: 'none', received: 'maybe', confirmed: 'going' }
const router = useRouter()
const store = useLiteStore()
const open = ref(false)
const rooms = ref([])
const loaded = ref(false)
const failed = ref(false)
let timer = null

const countLabel = (n) => (n > 99 ? '99+' : String(n))
const total = computed(() => (failed.value ? 0 : rooms.value.reduce((sum, r) => sum + r.unread_count, 0)))
const seminarUnread = computed(() => (failed.value ? 0 : rooms.value[0]?.unread_count || 0))
const buttonLabel = computed(() => (open.value ? '메뉴 닫기' : total.value ? `채팅, 안 읽은 대화 ${total.value}개` : '채팅'))

const refresh = async () => {
  try {
    const data = await liteApi.unread()
    if (!Array.isArray(data?.rooms)) throw new Error('unread')
    rooms.value = data.rooms
    failed.value = false
  } catch {
    failed.value = true
  }
  loaded.value = true
}

const toggle = () => {
  open.value = !open.value
  if (open.value) refresh()
}

const go = (path) => {
  open.value = false
  router.push(path)
}

const onKey = (e) => { if (e.key === 'Escape') open.value = false }
const onVisible = () => { if (document.visibilityState === 'visible') refresh() }
onMounted(() => {
  document.addEventListener('keydown', onKey)
  document.addEventListener('visibilitychange', onVisible)
  refresh()
  timer = setInterval(refresh, POLL_MS)
})
onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKey)
  document.removeEventListener('visibilitychange', onVisible)
  clearInterval(timer)
})
</script>
