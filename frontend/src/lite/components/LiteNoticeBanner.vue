<template>
  <div
    class="l-notice"
    role="note"
  >
    <Megaphone
      :size="18"
      class="l-notice-icon"
    />
    <p>
      12월 밋업은 시스템 오류로 접수가 정상적으로 되지 않았어요.
      셀프 커스터디·거래소 탈출 밋업 참석을 원하시면
      <a :href="`mailto:${NOTICE_EMAIL}`">{{ NOTICE_EMAIL }}</a>로 메일 보내 주세요.
    </p>
  </div>
</template>

<script setup>
import { Megaphone } from 'lucide-vue-next'

const NOTICE_EMAIL = 'onebitebitcoin@proton.me'
</script>
