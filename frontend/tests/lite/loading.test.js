import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLiteStore } from '@/lite/store'
import LiteRsvpSwitch from '@/lite/components/LiteRsvpSwitch.vue'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useRoute: () => ({ params: { id: '1' }, query: {} }) }))

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: () => Promise.resolve(body) })

// 응답을 테스트가 원하는 시점에 돌려주도록 fetch를 붙잡아 둔다
const deferredFetch = () => {
  let resolve
  global.fetch = vi.fn(() => new Promise((r) => { resolve = r }))
  return (body, status) => resolve(jsonResponse(body, status))
}

const meetup = (over = {}) => ({ id: 1, title: '거래소 탈출', my_status: null, ...over })

describe('참석 스위치 즉시 전환', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
  })

  it('누르는 즉시 참석으로 옮기고, 저장하는 동안 저장 중 표시를 띄운다', async () => {
    const respond = deferredFetch()
    const wrapper = mount(LiteRsvpSwitch, { props: { meetup: meetup() } })

    await wrapper.trigger('click')

    const sw = wrapper.find('.l-switch')
    expect(sw.attributes('aria-checked')).toBe('true')
    expect(sw.classes()).toContain('saving')
    expect(sw.attributes('aria-busy')).toBe('true')

    respond({ meetup: meetup({ my_status: 'going' }) })
    await flushPromises()

    expect(wrapper.find('.l-switch').classes()).not.toContain('saving')
    expect(wrapper.emitted('changed')).toHaveLength(1)
    expect(useLiteStore().toast).toMatchObject({ message: '참석으로 바꿨어요', kind: 'going' })
  })

  it('저장에 실패하면 원래 불참으로 되돌리고 오류 알림을 띄운다', async () => {
    const respond = deferredFetch()
    const wrapper = mount(LiteRsvpSwitch, { props: { meetup: meetup() } })

    await wrapper.trigger('click')
    respond({ error: '정원이 찼어요' }, 409)
    await flushPromises()

    expect(wrapper.find('.l-switch').attributes('aria-checked')).toBe('false')
    expect(wrapper.emitted('changed')).toBeUndefined()
    expect(useLiteStore().toast).toMatchObject({ message: '정원이 찼어요', kind: 'error' })
  })

  it('홈이 새 목록을 주면 임시 값 대신 서버 상태를 따른다', async () => {
    const respond = deferredFetch()
    const wrapper = mount(LiteRsvpSwitch, { props: { meetup: meetup() } })
    await wrapper.trigger('click')
    respond({ meetup: meetup({ my_status: 'going' }) })
    await flushPromises()
    await wrapper.setProps({ meetup: meetup({ my_status: 'going' }) })
    expect(wrapper.find('.l-switch').attributes('aria-checked')).toBe('true')

    await wrapper.setProps({ meetup: meetup({ my_status: 'no' }) })

    expect(wrapper.find('.l-switch').attributes('aria-checked')).toBe('false')
  })

  it('누르지 않은 스위치는 서버 상태가 바뀌면 따라 바뀐다', async () => {
    const wrapper = mount(LiteRsvpSwitch, { props: { meetup: meetup({ my_status: 'going' }) } })

    await wrapper.setProps({ meetup: meetup({ my_status: 'no' }) })

    expect(wrapper.find('.l-switch').attributes('aria-checked')).toBe('false')
  })
})

describe('데이터를 받는 동안 로딩 표시', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('홈은 목록이 오기 전까지 불러오는 중을 보여 준다', async () => {
    const respond = deferredFetch()
    const { default: LiteHome } = await import('@/lite/views/LiteHome.vue')

    const wrapper = mount(LiteHome)
    await flushPromises()

    expect(wrapper.find('[role="status"]').text()).toBe('불러오는 중')

    respond({ meetups: [], my_seminar: null, seminars: [], ready_request_count: 0, is_open: true })
    await flushPromises()

    expect(wrapper.text()).not.toContain('불러오는 중')
    expect(wrapper.text()).toContain('예정된 모임이 없어요')
  })

  it('모임 정보 화면은 모임을 받기 전까지 불러오는 중을 보여 준다', async () => {
    deferredFetch()
    const { default: LiteMeetupDetail } = await import('@/lite/views/LiteMeetupDetail.vue')

    const wrapper = mount(LiteMeetupDetail)
    await flushPromises()

    expect(wrapper.find('.l-loading').exists()).toBe(true)
  })
})

describe('홈 목록 미리 받기', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('미리 보낸 요청이 있으면 홈은 새로 요청하지 않고 그 결과를 쓴다', async () => {
    global.fetch = vi.fn(() => Promise.resolve(jsonResponse({ meetups: [] })))
    const { prefetchHome, takeHome } = await import('@/lite/homePrefetch')

    prefetchHome()
    const data = await takeHome()

    expect(data).toEqual({ meetups: [] })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('미리 받은 결과는 한 번만 쓰고, 다음 요청은 새로 보낸다', async () => {
    global.fetch = vi.fn(() => Promise.resolve(jsonResponse({ meetups: [] })))
    const { prefetchHome, takeHome } = await import('@/lite/homePrefetch')

    prefetchHome()
    await takeHome()
    await takeHome()

    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('버린 요청은 쓰지 않는다', async () => {
    global.fetch = vi.fn(() => Promise.resolve(jsonResponse({ meetups: [] })))
    const { dropHome, prefetchHome, takeHome } = await import('@/lite/homePrefetch')

    prefetchHome()
    dropHome()
    await takeHome()

    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
