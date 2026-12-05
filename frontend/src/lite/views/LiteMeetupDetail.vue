<template>
  <LiteTopbar
    :title="meetup ? meetup.title : '모임'"
    back
  >
    <span />
  </LiteTopbar>
  <LiteNoticeBanner />
  <p
    v-if="error"
    class="l-state"
  >
    {{ error }}
  </p>
  <div
    v-else-if="meetup"
    class="l-intro"
  >
    <p
      v-if="notice"
      class="l-state"
    >
      {{ notice }}
    </p>
    <LiteMeetupInfo
      :meetup="meetup"
      :description="description"
      :audience="audience"
    />
    <!-- 신청한 회원(과 운영자)에게만 참석 안내와 오픈채팅방 링크를 보여 준다 -->
    <section
      v-if="joined || store.isHost"
      class="l-attend"
    >
      <div
        v-if="joined"
        class="l-attend-head"
      >
        <CircleCheck :size="22" />{{ store.member?.name }}님, 참석 신청했어요
      </div>
      <p
        v-if="joinGuide"
        class="l-attend-guide"
      >
        <LiteLinkText :text="joinGuide" />
      </p>
      <a
        v-if="chatUrl"
        class="l-btn p"
        :href="chatUrl"
        target="_blank"
        rel="noopener noreferrer"
      >
        <MessageCircle :size="20" />오픈채팅방 들어가기
      </a>
      <p
        v-if="store.isHost && !joinGuide && !chatUrl"
        class="l-attend-guide"
      >
        참석 안내와 오픈채팅방 링크는 모임 관리에서 입력해요
      </p>
      <template v-if="joined && !meetup.cancelled">
        <div
          v-if="confirmingCancel"
          class="l-confirm"
        >
          <span>참석을 취소할까요?</span>
          <button
            class="l-btn p"
            :disabled="busy"
            @click="cancelAttend"
          >
            취소하기
          </button>
          <button
            class="l-btn s"
            :disabled="busy"
            @click="confirmingCancel = false"
          >
            그만두기
          </button>
        </div>
        <button
          v-else
          type="button"
          class="l-attend-cancel"
          @click="confirmingCancel = true"
        >
          참석 취소
        </button>
      </template>
    </section>
    <LiteJoinForm
      v-else-if="!notice"
      :meetup="meetup"
      :auto-start="route.query.join === '1'"
      @done="load"
    />
  </div>
  <LiteLoading v-else />
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { CircleCheck, MessageCircle } from 'lucide-vue-next'
import { liteApi } from '../api'
import { useLiteStore } from '../store'
import LiteJoinForm from '../components/LiteJoinForm.vue'
import LiteLinkText from '../components/LiteLinkText.vue'
import LiteMeetupInfo from '../components/LiteMeetupInfo.vue'
import LiteNoticeBanner from '../components/LiteNoticeBanner.vue'
import LiteLoading from '../components/LiteLoading.vue'
import LiteTopbar from '../components/LiteTopbar.vue'

// 홈의 "자세히"·"참석하기"에서 오는 모임 정보 화면. 참석 신청과 참석 안내·오픈채팅 링크를 여기서 다룬다.
const route = useRoute()
const store = useLiteStore()
const meetup = ref(null)
const description = ref('')
const audience = ref('')
// 서버는 신청한 회원과 운영자에게만 값을 보내고, 그 밖에는 null을 보낸다
const joinGuide = ref('')
const chatUrl = ref('')
const error = ref('')
const busy = ref(false)
const confirmingCancel = ref(false)

const joined = computed(() => ['going', 'maybe'].includes(meetup.value?.my_status))
const notice = computed(() => {
  if (store.isHost) return ''
  if (!store.isOpen) return '오픈 준비 중이에요'
  if (meetup.value?.cancelled) return '취소된 모임이에요'
  return ''
})

const load = async () => {
  try {
    const data = await liteApi.meetup(route.params.id)
    meetup.value = data.meetup
    description.value = data.description || ''
    audience.value = data.audience || ''
    joinGuide.value = data.join_guide || ''
    chatUrl.value = data.chat_url || ''
    store.isOpen = data.is_open
    store.rsvpClosed = data.rsvp_closed === true
    error.value = ''
  } catch (e) {
    error.value = e.message
    store.notify(e.message, 'error')
  }
}

const cancelAttend = async () => {
  busy.value = true
  const data = await store.act(() => liteApi.rsvp(meetup.value.id, 'no'), '참석을 취소했어요', 'no')
  busy.value = false
  confirmingCancel.value = false
  if (data) await load()
}

onMounted(load)
watch(() => route.params.id, load)
</script>
