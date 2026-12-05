import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { liteApi, readToken, writeToken } from './api'
import { randomNickname } from './nickname'

const NICKNAME_ATTEMPTS = 4

export const useLiteStore = defineStore('lite', () => {
  const token = ref(readToken())
  const member = ref(null)
  const ready = ref(false)
  const toast = ref(null)
  let toastTimer = null

  const hasToken = computed(() => !!token.value)
  const isHost = computed(() => !!member.value?.is_host)
  // 오픈 전(isOpen=false)에는 운영자가 아니면 목록만 보고 참석·채팅·세미나·요청을 쓸 수 없다. 홈·모임 정보 응답으로 채운다.
  const isOpen = ref(false)
  // 참석 신청 마감(서버 설정). 홈·모임 정보 응답으로 채우고, true면 참석 버튼을 막는다.
  const rsvpClosed = ref(false)
  const canJoin = computed(() => isHost.value || isOpen.value)

  const setToken = (value) => {
    token.value = value || null
    writeToken(value)
  }

  // id가 바뀌면 같은 문구가 연달아 와도 알림이 다시 나타나는 효과를 보여 준다
  let toastSeq = 0
  const notify = (message, kind = 'ok') => {
    clearTimeout(toastTimer)
    toastSeq += 1
    toast.value = { message, kind, id: toastSeq }
    toastTimer = setTimeout(() => { toast.value = null }, kind === 'error' ? 3500 : 2500)
  }

  // 서버 호출을 감싸 성공/실패 토스트를 띄운다. 실패하면 null을 반환한다.
  // okKind: 'ok'(검정), 'going'(참석 초록), 'no'(불참 빨강)
  const act = async (fn, okMessage, okKind = 'ok') => {
    try {
      const result = await fn()
      if (okMessage) notify(okMessage, okKind)
      return result
    } catch (error) {
      notify(error.message, 'error')
      return null
    }
  }

  const init = async () => {
    if (token.value) {
      try {
        const data = await liteApi.me()
        member.value = data.member
      } catch (error) {
        if (error.status === 401) {
          setToken(null)
          member.value = null
        } else {
          notify(error.message, 'error')
        }
      }
    }
    ready.value = true
  }

  // 이름을 묻지 않고 자동 닉네임으로 가입시킨다. 닉네임이 겹치면(409) 다시 뽑고, 마지막엔 숫자를 붙인다.
  let joining = null
  const ensureMember = () => {
    if (member.value) return Promise.resolve(true)
    joining ??= (async () => {
      for (let attempt = 0; attempt < NICKNAME_ATTEMPTS; attempt += 1) {
        const name = randomNickname({ suffix: attempt === NICKNAME_ATTEMPTS - 1 })
        try {
          const data = await liteApi.createMember(name)
          setToken(data.token)
          member.value = data.member
          notify(`${data.member.name}님, 반가워요`)
          return true
        } catch (error) {
          if (error.status === 409 && attempt < NICKNAME_ATTEMPTS - 1) continue
          notify(error.message, 'error')
          return false
        }
      }
      return false
    })().finally(() => { joining = null })
    return joining
  }

  const claimHost = async (key) => {
    const data = await act(() => liteApi.claimHost(key), '운영자로 설정했어요')
    if (!data) return false
    member.value = data.member
    return true
  }

  // 이름이 없으면 자동 닉네임으로 가입한 뒤 비밀번호로 운영자가 된다
  const adminLogin = async (password) => {
    if (!(await ensureMember())) return false
    const data = await act(() => liteApi.adminLogin(password), '운영자로 로그인했어요')
    if (!data) return false
    member.value = data.member
    return true
  }

  // 새 토큰으로 me/가 성공한 뒤에만 저장한다. 실패하면 기존 토큰과 회원 정보를 유지한다.
  const recover = async (newToken) => {
    const data = await act(() => liteApi.me(newToken))
    if (!data) return false
    setToken(newToken)
    member.value = data.member
    return true
  }

  // 새로고침 버튼: 자동 닉네임을 새로 뽑아 이름만 바꾼다(토큰·참석·대화 기록은 그대로). 겹치면 다시 뽑는다.
  // 참석 신청 때 직접 입력한 닉네임으로 가입하거나 이름을 바꾼다. 실패하면 서버 오류(error.status 포함)를 그대로 던진다.
  const setNickname = async (name) => {
    if (!member.value) {
      const data = await liteApi.createMember(name)
      setToken(data.token)
      member.value = data.member
      return
    }
    if (member.value.name === name) return
    const data = await liteApi.rename(name)
    member.value = data.member
  }

  const renameRandom = async () => {
    for (let attempt = 0; attempt < NICKNAME_ATTEMPTS; attempt += 1) {
      const name = randomNickname({ suffix: attempt === NICKNAME_ATTEMPTS - 1 })
      try {
        const data = await liteApi.rename(name)
        member.value = data.member
        notify(`이제 ${data.member.name}님이에요`)
        return true
      } catch (error) {
        if (error.status === 409 && attempt < NICKNAME_ATTEMPTS - 1) continue
        notify(error.message, 'error')
        return false
      }
    }
    return false
  }

  return { token, member, ready, toast, hasToken, isHost, isOpen, rsvpClosed, canJoin, setToken, notify, act, init, ensureMember, setNickname, claimHost, adminLogin, recover, renameRandom }
})
