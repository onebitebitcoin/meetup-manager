<template>
  <p
    v-if="error"
    class="l-state"
  >
    {{ error }}
  </p>
  <LiteLoading v-else-if="!loaded" />
  <p
    v-else-if="!rooms.length"
    class="l-state"
  >
    채팅방이 없어요
  </p>
  <div
    v-for="room in rooms"
    :key="room.room_id"
    class="l-room-row"
  >
    <button
      class="l-row-btn"
      @click="router.push(pathOf(room))"
    >
      <div class="l-grow">
        <div class="l-title">
          {{ room.title }}
        </div>
        <div class="l-sub">
          <span class="l-chip">{{ room.kind === 'seminar' ? '세미나' : '모임' }}</span>
          <span
            v-if="room.cancelled"
            class="l-chip no"
          >취소됨</span>
          <span>{{ preview(room) }}</span>
        </div>
      </div>
      <div class="l-sub">
        <span v-if="room.last_message">{{ shortDateTime(room.last_message.created_at) }}</span>
        <span
          v-if="room.unread_count"
          class="l-badge"
        >{{ room.unread_count > 99 ? '99+' : room.unread_count }}</span>
      </div>
    </button>
    <button
      v-if="room.kind === 'seminar' && room.last_message"
      type="button"
      class="l-read-toggle"
      :disabled="busyId === room.room_id"
      @click="toggleRead(room)"
    >
      <MailOpen
        v-if="room.unread_count"
        :size="16"
      />
      <Mail
        v-else
        :size="16"
      />{{ room.unread_count ? '읽음으로 표시' : '안 읽음으로 표시' }}
    </button>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Mail, MailOpen } from 'lucide-vue-next'
import { liteApi } from '../api'
import { shortDateTime } from '../format'
import { useLiteStore } from '../store'
import LiteLoading from './LiteLoading.vue'

const router = useRouter()
const store = useLiteStore()
const rooms = ref([])
const error = ref('')
const loaded = ref(false)
const busyId = ref(null)

const pathOf = (room) => (room.kind === 'seminar' ? `/seminar/${room.seminar_id}?from=admin` : `/m/${room.meetup_id}?from=admin`)

const preview = (room) => {
  if (!room.last_message) return '메시지가 없어요'
  return room.last_message.body.trim() ? room.last_message.body : '첨부 파일'
}

// 운영자 본인의 읽은 위치만 바꾼다. 안 읽은 수는 응답 값으로 바로 고친다
const toggleRead = async (room) => {
  busyId.value = room.room_id
  const data = await store.act(() => liteApi.markRoomRead(room.room_id, room.unread_count > 0))
  busyId.value = null
  if (data) rooms.value = rooms.value.map((r) => (r.room_id === room.room_id ? { ...r, unread_count: data.unread_count } : r))
}

onMounted(async () => {
  try {
    rooms.value = (await liteApi.adminRooms()).rooms
  } catch (e) {
    error.value = e.message
    store.notify(e.message, 'error')
  }
  loaded.value = true
})
</script>
