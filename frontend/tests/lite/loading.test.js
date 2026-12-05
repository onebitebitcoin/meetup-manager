import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useRoute: () => ({ params: { id: '1' }, query: {} }) }))

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: () => Promise.resolve(body) })

// 응답을 테스트가 원하는 시점에 돌려주도록 fetch를 붙잡아 둔다
const deferredFetch = () => {
  let resolve
  global.fetch = vi.fn(() => new Promise((r) => { resolve = r }))
  return (body, status) => resolve(jsonResponse(body, status))
}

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
