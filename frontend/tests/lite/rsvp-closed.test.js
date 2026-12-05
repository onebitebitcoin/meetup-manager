import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLiteStore } from '@/lite/store'
import LiteAttendAction from '@/lite/components/LiteAttendAction.vue'
import LiteJoinForm from '@/lite/components/LiteJoinForm.vue'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), useRoute: () => ({ params: { id: '1' }, query: {} }) }))

const meetup = (over = {}) => ({ id: 1, title: '거래소 탈출', my_status: null, cancelled: false, ...over })

describe('참석 신청 마감', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const store = useLiteStore()
    store.member = { id: 1, name: '지민', is_host: false }
    store.isOpen = true
    store.rsvpClosed = true
    global.fetch = vi.fn()
  })

  it('홈 카드의 참석하기는 신청 마감으로 바뀌고 눌리지 않는다', () => {
    const button = mount(LiteAttendAction, { props: { meetup: meetup() } }).find('button')

    expect(button.text()).toBe('신청 마감')
    expect(button.attributes('disabled')).toBeDefined()
  })

  it('이미 참석한 모임은 마감이어도 참석 중으로 보인다', () => {
    const wrapper = mount(LiteAttendAction, { props: { meetup: meetup({ my_status: 'going' }) } })

    expect(wrapper.text()).toContain('참석 중')
  })

  it('모임 화면의 참석하기도 신청 마감으로 바뀌고 닉네임 입력란을 열지 않는다', async () => {
    const wrapper = mount(LiteJoinForm, { props: { meetup: meetup(), autoStart: true } })
    const button = wrapper.find('button')

    await button.trigger('click')

    expect(button.text()).toContain('신청 마감')
    expect(button.attributes('disabled')).toBeDefined()
    expect(wrapper.find('input').exists()).toBe(false)
    expect(global.fetch).not.toHaveBeenCalled()
  })
})
