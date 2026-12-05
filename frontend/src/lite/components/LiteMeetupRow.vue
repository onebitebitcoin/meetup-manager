<template>
  <!-- 줄 전체가 버튼이면 안에 다른 버튼을 둘 수 없으므로, 모임 열기 버튼과 참석·자세히 줄을 나란히 둔다 -->
  <div class="l-mrow">
    <button
      type="button"
      class="l-cardbtn l-mrow-open"
      @click="open"
    >
      <span class="l-mrow-date">{{ parts.month }}.{{ parts.day }} {{ parts.weekday }}</span>
      <span class="l-grow">
        <span class="l-mrow-title">{{ meetup.title }}</span>
        <span class="l-mrow-sub">{{ parts.time }} · {{ meetup.location }}</span>
      </span>
      <img
        v-if="meetup.thumb_url"
        class="l-thumb sm"
        :src="meetup.thumb_url"
        alt=""
        loading="lazy"
      >
      <span
        v-else
        class="l-thumb sm l-thumb-empty"
        aria-hidden="true"
      />
      <span
        v-if="meetup.cancelled"
        class="l-chip no"
      >취소됨</span>
    </button>
    <div class="l-mrow-actions">
      <LiteAttendAction :meetup="meetup" />
      <button
        type="button"
        class="l-more"
        @click="open"
      >
        자세히<ChevronRight :size="16" />
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronRight } from 'lucide-vue-next'
import { dateParts } from '../format'
import LiteAttendAction from './LiteAttendAction.vue'

const props = defineProps({ meetup: { type: Object, required: true } })

const router = useRouter()
const parts = computed(() => dateParts(props.meetup.starts_at))

// 줄과 자세히는 모임 정보 화면으로 보낸다. 참석 안내와 오픈채팅 링크도 거기서 본다.
const open = () => router.push(`/m/${props.meetup.id}/info`)
</script>
