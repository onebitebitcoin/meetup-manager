import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useLiteStore } from '@/lite/store'
import LiteFab from '@/lite/components/LiteFab.vue'
import LiteRsvpSwitch from '@/lite/components/LiteRsvpSwitch.vue'
import LiteMeetupRow from '@/lite/components/LiteMeetupRow.vue'
import LiteNextCard from '@/lite/components/LiteNextCard.vue'

const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push, replace: vi.fn() }), useRoute: () => ({ params: {}, query: {} }) }))

const json = (body, status = 200) => ({ ok: status < 400, status, json: () => Promise.resolve(body) })
const card = (over = {}) => ({
  id: 5, title: '거래소 탈출', starts_at: '2099-10-25T04:00:00Z', location: '석우동카페', capacity: 10,
  going_count: 1, maybe_count: 0, my_status: null, from_request: false, is_today: false, cancelled: false, room_id: 9,
  thumb_url: null, ...over,
})

beforeEach(() => {
  setActivePinia(createPinia())
  global.fetch = vi.fn()
  push.mockReset()
})
afterEach(() => vi.useRealTimers())

describe('플로팅 버튼', () => {
  it('회원: 닫혀 있어도 "채팅"과 안 읽은 수가 보이고, 열면 세미나 항목에도 수가 보인다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    fetch.mockResolvedValue(json({ total: 3, rooms: [{ room_id: 2, seminar_id: 3, title: '1:1 · 지민', last_message: 'a', unread_count: 3 }] }))
    const wrapper = mount(LiteFab, { props: { seminar: { id: 3, status: 'received' } } })
    await flushPromises()

    expect(wrapper.find('.l-fab-btn').text()).toContain('채팅')
    expect(wrapper.find('.l-fab-badge').text()).toBe('3')
    await wrapper.find('.l-fab-btn').trigger('click')
    const items = wrapper.findAll('.l-fab-menu button')
    expect(items).toHaveLength(2)
    expect(items[0].text()).toContain('1:1 세미나')
    expect(items[0].find('.l-badge').text()).toBe('3')
    await items[0].trigger('click')
    expect(push).toHaveBeenCalledWith('/seminar')
  })

  it('안 읽은 수를 불러오지 못하면 배지를 숨긴다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    fetch.mockRejectedValue(new Error('x'))
    const wrapper = mount(LiteFab)
    await flushPromises()
    expect(wrapper.find('.l-fab-badge').exists()).toBe(false)
    expect(wrapper.find('.l-fab-btn').text()).toContain('채팅')
  })

  it('99개를 넘으면 99+로 줄여 보인다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    fetch.mockResolvedValue(json({ total: 120, rooms: [{ room_id: 2, seminar_id: 3, title: 't', last_message: 'a', unread_count: 120 }] }))
    const wrapper = mount(LiteFab)
    await flushPromises()
    expect(wrapper.find('.l-fab-badge').text()).toBe('99+')
  })

  it('운영자: 메뉴에 1:1 방 목록이 바로 펼쳐지고 방을 누르면 /seminar/:id로 간다', async () => {
    useLiteStore().member = { id: 9, name: '운영', is_host: true }
    fetch.mockResolvedValue(json({ total: 2, rooms: [
      { room_id: 2, seminar_id: 7, title: '1:1 · 지민', last_message: '질문', unread_count: 2 },
      { room_id: 4, seminar_id: 8, title: '1:1 · 수아', last_message: '네', unread_count: 0 },
    ] }))
    const wrapper = mount(LiteFab)
    await flushPromises()
    expect(wrapper.find('.l-fab-badge').text()).toBe('2')
    await wrapper.find('.l-fab-btn').trigger('click')
    const rows = wrapper.findAll('.l-fab-menu button')
    expect(rows.map((r) => r.find('b').text())).toEqual(['1:1 · 지민', '1:1 · 수아'])
    expect(rows[0].find('.l-badge').text()).toBe('2')
    expect(rows[1].find('.l-badge').exists()).toBe(false)
    await rows[0].trigger('click')
    expect(push).toHaveBeenCalledWith('/seminar/7')
  })

  it('운영자: 대화가 없으면 안내 한 줄만 보인다', async () => {
    useLiteStore().member = { id: 9, name: '운영', is_host: true }
    fetch.mockResolvedValue(json({ total: 0, rooms: [] }))
    const wrapper = mount(LiteFab)
    await flushPromises()
    await wrapper.find('.l-fab-btn').trigger('click')
    expect(wrapper.find('.l-fab-menu').text()).toBe('1:1 대화가 없어요')
  })

  it('일정 간격으로 안 읽은 수를 다시 받는다', async () => {
    vi.useFakeTimers()
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    fetch.mockResolvedValue(json({ total: 0, rooms: [] }))
    mount(LiteFab)
    await flushPromises()
    const before = fetch.mock.calls.length
    await vi.advanceTimersByTimeAsync(30000)
    expect(fetch.mock.calls.length).toBe(before + 1)
  })
})

describe('참석 스위치', () => {
  it('미정은 불참이 아니라 미정으로 보인다', () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    const wrapper = mount(LiteRsvpSwitch, { props: { meetup: card({ my_status: 'maybe' }) } })
    expect(wrapper.text()).toBe('미정')
    expect(wrapper.attributes('aria-checked')).toBe('false')
  })

  it('참석으로 바꾼 직후 연달아 눌러도 불참이 저장되지 않는다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    fetch.mockResolvedValue(json({ meetup: card({ my_status: 'going' }) }))
    const wrapper = mount(LiteRsvpSwitch, { props: { meetup: card() } })
    await wrapper.trigger('click')
    await flushPromises()
    await wrapper.trigger('click')
    await flushPromises()
    const bodies = fetch.mock.calls.map((c) => JSON.parse(c[1].body).status)
    expect(bodies).toEqual(['going'])
  })
})

describe('채팅방 접속하기 버튼', () => {
  const rowText = (w) => w.findAll('button').map((b) => b.text())

  it('참석한 모임 줄에는 자세히 옆에 채팅방 접속하기가 있고 공동 채팅방으로 간다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    const wrapper = mount(LiteMeetupRow, { props: { meetup: card({ my_status: 'going' }) } })
    const button = wrapper.findAll('button').find((b) => b.text().includes('채팅방 접속하기'))
    expect(button).toBeTruthy()
    await button.trigger('click')
    expect(push).toHaveBeenCalledWith('/m/5')
  })

  it.each([null, 'no', 'maybe'])('내 상태가 %s이면 채팅방 접속하기를 보이지 않는다', (status) => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    const wrapper = mount(LiteMeetupRow, { props: { meetup: card({ my_status: status }) } })
    expect(rowText(wrapper).join()).not.toContain('채팅방 접속하기')
  })

  it('다음 모임 카드도 참석한 모임에만 보인다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    const wrapper = mount(LiteNextCard, { props: { meetups: [card({ my_status: 'going' }), card({ id: 6, my_status: null })] } })
    const buttons = wrapper.findAll('button').filter((b) => b.text().includes('채팅방 접속하기'))
    expect(buttons).toHaveLength(1)
    await buttons[0].trigger('click')
    expect(push).toHaveBeenCalledWith('/m/5')
  })
})
