import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLiteStore } from '@/lite/store'
import LiteRsvpSwitch from '@/lite/components/LiteRsvpSwitch.vue'
import LiteJoinRow from '@/lite/components/LiteJoinRow.vue'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useRoute: () => ({ params: { id: '1' }, query: {} }) }))

const meetup = (over = {}) => ({ id: 1, title: '거래소 탈출', my_status: null, ...over })

describe('참석 신청 마감', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const store = useLiteStore()
    store.member = { id: 1, name: '지민', is_host: false }
    store.rsvpClosed = true
    global.fetch = vi.fn()
  })

  it('아직 참석하지 않은 모임의 스위치는 눌러도 신청하지 않는다', async () => {
    const wrapper = mount(LiteRsvpSwitch, { props: { meetup: meetup() } })

    await wrapper.trigger('click')

    expect(wrapper.attributes('disabled')).toBeDefined()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('이미 참석한 모임은 불참으로 바꿀 수 있게 스위치를 열어 둔다', () => {
    const wrapper = mount(LiteRsvpSwitch, { props: { meetup: meetup({ my_status: 'going' }) } })

    expect(wrapper.attributes('disabled')).toBeUndefined()
  })

  it('참석하기 버튼은 신청 마감으로 바뀌고 눌리지 않는다', async () => {
    const wrapper = mount(LiteJoinRow, { props: { meetup: meetup() } })
    const button = wrapper.find('button')

    await button.trigger('click')

    expect(button.text()).toContain('신청 마감')
    expect(button.attributes('disabled')).toBeDefined()
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
