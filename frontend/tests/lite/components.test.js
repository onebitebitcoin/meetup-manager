import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { useLiteStore } from '@/lite/store'
import LiteHome from '@/lite/views/LiteHome.vue'

const push = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  useRoute: () => ({ query: {}, params: { id: '5' } }),
}))

const jsonResponse = (body, status = 200) => ({
  ok: true,
  status,
  json: () => Promise.resolve(body),
})

const card = (over = {}) => ({
  id: 5,
  title: '라이트닝 노드 실습',
  starts_at: '2026-10-25T10:30:00Z',
  location: '강남',
  capacity: 12,
  going_count: 3,
  maybe_count: 1,
  my_status: null,
  from_request: false,
  is_today: false,
  ...over,
})

const routeFetch = (routes) => {
  fetch.mockImplementation((url) => {
    const key = Object.keys(routes).find((k) => url.includes(k))
    return Promise.resolve(jsonResponse(routes[key]))
  })
}

const memberStore = (isHost = false) => {
  const store = useLiteStore()
  store.member = { id: 1, name: '지민', is_host: isHost }
  return store
}

describe('LiteHome', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    fetch.mockReset()
    push.mockReset()
  })

  it('이름이 없어도 모임을 보여 주고, 참석하기를 누르면 닉네임을 받는 모임 화면으로 간다', async () => {
    routeFetch({ 'home/': { meetups: [card()], my_seminar: null, seminars: [], ready_request_count: 0, is_open: true } })

    const wrapper = mount(LiteHome)
    await flushPromises()

    expect(wrapper.text()).toContain('라이트닝 노드 실습')
    const join = wrapper.findAll('button').find((b) => b.text() === '참석하기')
    await join.trigger('click')

    // 홈에서는 가입도 신청도 하지 않는다
    expect(fetch.mock.calls.some(([url]) => url.includes('members/') || url.includes('rsvp/'))).toBe(false)
    expect(push).toHaveBeenCalledWith({ path: '/m/5/info', query: { join: '1' } })
    expect(wrapper.find('.l-fab-btn').exists()).toBe(true)
  })

  it('참석한 모임은 참석 중으로 보이고 참석하기 버튼은 없다', async () => {
    memberStore()
    routeFetch({ 'home/': { meetups: [card({ my_status: 'going' })], my_seminar: null, seminars: [], ready_request_count: 0, is_open: true } })

    const wrapper = mount(LiteHome)
    await flushPromises()

    expect(wrapper.text()).toContain('참석 중')
    expect(wrapper.text()).not.toContain('참석하기')
  })
})

