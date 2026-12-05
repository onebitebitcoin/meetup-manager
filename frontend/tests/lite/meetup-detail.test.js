import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLiteStore } from '@/lite/store'

const push = vi.fn()
const routeState = { params: { id: '5' }, query: {} }
vi.mock('vue-router', () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  useRoute: () => routeState,
}))

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: () => Promise.resolve(body) })

const card = (over = {}) => ({
  id: 5, title: '멀티시그 지갑 실습', starts_at: '2099-11-08T05:00:00Z', location: '강남 토즈', capacity: 15,
  going_count: 3, maybe_count: 0, my_status: null, from_request: false, is_today: false,
  thumb_url: null, cancelled: false, ...over,
})

const detail = (over = {}, extra = {}) => ({
  meetup: card(over), description: '지갑을 직접 만들어 봅니다', audience: '처음 접하는 분',
  is_open: true, rsvp_closed: false, join_guide: null, chat_url: null, ...extra,
})

const GUIDE = { join_guide: '10분 전까지 와 주세요', chat_url: 'https://open.kakao.com/o/abc' }

// 요청 메서드·경로별로 응답을 정한다. 값이 함수면 호출할 때마다 실행한다.
const routeFetch = (routes) => {
  fetch.mockImplementation((url, init = {}) => {
    const key = `${init.method || 'GET'} ${url.replace('/api/lite/', '')}`
    const found = Object.keys(routes).find((k) => key.startsWith(k))
    if (!found) throw new Error(`예상하지 못한 요청: ${key}`)
    const value = typeof routes[found] === 'function' ? routes[found](init) : routes[found]
    return Promise.resolve(value)
  })
}

describe('LiteMeetupDetail (자세히 화면)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    global.fetch = vi.fn()
    push.mockReset()
    routeState.query = {}
  })

  it('신청한 회원에게 참석 안내와 오픈채팅방 링크를 보여 준다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    fetch.mockResolvedValue(jsonResponse(detail({ my_status: 'going' }, GUIDE)))
    const { default: LiteMeetupDetail } = await import('@/lite/views/LiteMeetupDetail.vue')

    const wrapper = mount(LiteMeetupDetail)
    await flushPromises()

    expect(wrapper.findAll('.l-info dt').map((d) => d.text())).toEqual(['언제', '어디서', '정원', '대상', '내용'])
    expect(wrapper.text()).toContain('지민님, 참석 신청했어요')
    expect(wrapper.find('.l-attend-guide').text()).toBe('10분 전까지 와 주세요')
    const link = wrapper.find('a.l-btn')
    expect(link.text()).toContain('오픈채팅방 들어가기')
    expect(link.attributes('href')).toBe('https://open.kakao.com/o/abc')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toContain('noopener')
  })

  it('처음 온 방문자는 닉네임을 입력하면 그 이름으로 가입하고 참석 신청한 뒤 안내를 본다', async () => {
    let joined = false
    routeFetch({
      'GET meetups/5/': () => jsonResponse(joined ? detail({ my_status: 'going' }, GUIDE) : detail()),
      'POST members/': (init) => jsonResponse({ token: 't1', member: { id: 1, name: JSON.parse(init.body).name, is_host: false } }, 201),
      'PUT meetups/5/rsvp/': () => { joined = true; return jsonResponse({ meetup: card({ my_status: 'going' }) }) },
    })
    const { default: LiteMeetupDetail } = await import('@/lite/views/LiteMeetupDetail.vue')
    const wrapper = mount(LiteMeetupDetail)
    await flushPromises()

    await wrapper.findAll('button').find((b) => b.text() === '참석하기').trigger('click')
    await wrapper.find('#l-join-name').setValue('  비트하늘 ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const create = fetch.mock.calls.find(([url, init]) => url.endsWith('members/') && init.method === 'POST')
    expect(JSON.parse(create[1].body)).toEqual({ name: '비트하늘' })
    const rsvp = fetch.mock.calls.find(([url]) => url.endsWith('rsvp/'))
    expect(JSON.parse(rsvp[1].body)).toEqual({ status: 'going' })
    expect(useLiteStore().member.name).toBe('비트하늘')
    expect(wrapper.text()).toContain('비트하늘님, 참석 신청했어요')
    expect(wrapper.find('a.l-btn').attributes('href')).toBe('https://open.kakao.com/o/abc')
  })

  it('닉네임이 겹치면 신청하지 않고 다시 입력받는다', async () => {
    routeFetch({
      'GET meetups/5/': jsonResponse(detail()),
      'POST members/': jsonResponse({ error: '이미 사용 중인 이름이에요' }, 409),
    })
    const { default: LiteMeetupDetail } = await import('@/lite/views/LiteMeetupDetail.vue')
    const wrapper = mount(LiteMeetupDetail)
    await flushPromises()

    await wrapper.findAll('button').find((b) => b.text() === '참석하기').trigger('click')
    await wrapper.find('#l-join-name').setValue('지민')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(wrapper.find('.l-join-error').text()).toContain('이미 사용 중인 닉네임이에요')
    expect(wrapper.find('#l-join-name').exists()).toBe(true)
    expect(fetch.mock.calls.some(([url]) => url.endsWith('rsvp/'))).toBe(false)
  })

  it('이미 이름이 있는 회원은 이름을 채워 두고, 바꾸면 이름을 고친 뒤 신청한다', async () => {
    useLiteStore().member = { id: 1, name: '느긋한 수달', is_host: false }
    routeFetch({
      'GET meetups/5/': jsonResponse(detail()),
      'PATCH me/': (init) => jsonResponse({ member: { id: 1, name: JSON.parse(init.body).name, is_host: false } }),
      'PUT meetups/5/rsvp/': jsonResponse({ meetup: card({ my_status: 'going' }) }),
    })
    routeState.query = { join: '1' }
    const { default: LiteMeetupDetail } = await import('@/lite/views/LiteMeetupDetail.vue')
    const wrapper = mount(LiteMeetupDetail)
    await flushPromises()

    // 홈의 참석하기(?join=1)로 오면 입력란이 바로 열린다
    const input = wrapper.find('#l-join-name')
    expect(input.element.value).toBe('느긋한 수달')
    await input.setValue('지민')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    const calls = fetch.mock.calls.map(([url, init]) => `${init?.method || 'GET'} ${url}`)
    expect(calls.findIndex((c) => c.startsWith('PATCH'))).toBeLessThan(calls.findIndex((c) => c.startsWith('PUT')))
    expect(calls.some((c) => c.startsWith('POST'))).toBe(false)
  })

  it('참석 취소는 한 번 확인한 뒤 불참으로 바꾼다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    let status = 'going'
    routeFetch({
      'GET meetups/5/': () => jsonResponse(detail({ my_status: status }, status === 'going' ? GUIDE : {})),
      'PUT meetups/5/rsvp/': () => { status = 'no'; return jsonResponse({ meetup: card({ my_status: 'no' }) }) },
    })
    const { default: LiteMeetupDetail } = await import('@/lite/views/LiteMeetupDetail.vue')
    const wrapper = mount(LiteMeetupDetail)
    await flushPromises()

    await wrapper.find('.l-attend-cancel').trigger('click')
    expect(wrapper.text()).toContain('참석을 취소할까요?')
    await wrapper.findAll('button').find((b) => b.text() === '취소하기').trigger('click')
    await flushPromises()

    const put = fetch.mock.calls.find(([, init]) => init?.method === 'PUT')
    expect(JSON.parse(put[1].body)).toEqual({ status: 'no' })
    expect(wrapper.find('.l-attend').exists()).toBe(false)
    expect(wrapper.findAll('button').some((b) => b.text() === '참석하기')).toBe(true)
  })

  it('아직 신청하지 않았으면 안내 대신 참석하기를 보여 준다', async () => {
    fetch.mockResolvedValue(jsonResponse(detail()))
    const { default: LiteMeetupDetail } = await import('@/lite/views/LiteMeetupDetail.vue')

    const wrapper = mount(LiteMeetupDetail)
    await flushPromises()

    expect(wrapper.find('.l-attend').exists()).toBe(false)
    expect(wrapper.findAll('button').some((b) => b.text() === '참석하기')).toBe(true)
    // 참석하기 버튼은 초록 계열(go 클래스)이다
    expect(wrapper.findAll('button').find((b) => b.text() === '참석하기').classes()).toContain('go')
  })

  it('불참으로 응답했던 회원에게도 같은 참석하기 버튼을 보여 준다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    fetch.mockResolvedValue(jsonResponse(detail({ my_status: 'no' })))
    const { default: LiteMeetupDetail } = await import('@/lite/views/LiteMeetupDetail.vue')

    const wrapper = mount(LiteMeetupDetail)
    await flushPromises()

    expect(wrapper.findAll('button').map((b) => b.text())).toContain('참석하기')
    expect(wrapper.text()).not.toContain('다시')
  })

  it('취소된 모임은 안내 문구만 두고 신청 버튼을 숨긴다', async () => {
    fetch.mockResolvedValue(jsonResponse(detail({ cancelled: true })))
    const { default: LiteMeetupDetail } = await import('@/lite/views/LiteMeetupDetail.vue')

    const wrapper = mount(LiteMeetupDetail)
    await flushPromises()

    expect(wrapper.text()).toContain('취소된 모임이에요')
    expect(wrapper.findAll('button').some((b) => b.text() === '참석하기')).toBe(false)
  })
})
