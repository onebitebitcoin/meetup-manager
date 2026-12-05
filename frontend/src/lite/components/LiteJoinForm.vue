<template>
  <form
    v-if="editing"
    class="l-join-form"
    @submit.prevent="submit"
  >
    <label
      class="l-join-label"
      for="l-join-name"
    >모임에서 쓸 닉네임</label>
    <input
      id="l-join-name"
      ref="input"
      v-model="name"
      class="l-field"
      maxlength="20"
      autocomplete="nickname"
      enterkeyhint="done"
      :aria-invalid="!!error"
      aria-describedby="l-join-error"
    >
    <p
      v-if="error"
      id="l-join-error"
      class="l-join-error"
      role="alert"
    >
      {{ error }}
    </p>
    <div class="l-btn-row">
      <button
        type="button"
        class="l-btn s"
        :disabled="busy"
        @click="editing = false"
      >
        그만두기
      </button>
      <button
        type="submit"
        class="l-btn go"
        :disabled="busy"
        :aria-busy="busy"
      >
        <LoaderCircle
          v-if="busy"
          class="l-spin"
          :size="18"
          aria-hidden="true"
        />
        {{ busy ? '신청 중' : '참석 신청' }}
      </button>
    </div>
  </form>
  <button
    v-else
    type="button"
    class="l-btn go"
    :disabled="store.rsvpClosed"
    @click="start"
  >
    {{ store.rsvpClosed ? '신청 마감' : '참석하기' }}
  </button>
</template>

<script setup>
import { nextTick, onMounted, ref } from 'vue'
import { LoaderCircle } from 'lucide-vue-next'
import { liteApi } from '../api'
import { useLiteStore } from '../store'

// 참석하기 → 닉네임 입력 → 참석 신청. 닉네임이 겹치면 그 자리에서 다시 입력받는다.
const props = defineProps({
  meetup: { type: Object, required: true },
  // 홈의 "참석하기"로 들어오면 닉네임 입력란을 바로 연다
  autoStart: { type: Boolean, default: false },
})
const emit = defineEmits(['done'])

const store = useLiteStore()
const editing = ref(false)
const name = ref('')
const error = ref('')
const busy = ref(false)
const input = ref(null)

const start = async () => {
  if (store.rsvpClosed) return
  name.value = store.member?.name || ''
  error.value = ''
  editing.value = true
  await nextTick()
  input.value?.focus()
}

const submit = async () => {
  const trimmed = name.value.trim()
  if (!trimmed) {
    error.value = '닉네임을 입력해 주세요'
    return
  }
  busy.value = true
  error.value = ''
  try {
    await store.setNickname(trimmed)
  } catch (e) {
    error.value = e.status === 409 ? '이미 사용 중인 닉네임이에요. 다른 닉네임을 입력해 주세요' : e.message
    busy.value = false
    return
  }
  const data = await store.act(() => liteApi.rsvp(props.meetup.id, 'going'), '참석 신청했어요', 'going')
  busy.value = false
  if (data) {
    editing.value = false
    emit('done', data.meetup)
  }
}

onMounted(() => {
  if (props.autoStart) start()
})
</script>
