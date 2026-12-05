import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { setActivePinia, createPinia } from 'pinia'
import { useLiteStore } from '@/lite/store'
import LiteChat from '@/lite/components/LiteChat.vue'
import LiteAdminChats from '@/lite/components/LiteAdminChats.vue'

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useRoute: () => ({ query: {}, params: {} }),
}))

const json = (body, status = 200) => ({ ok: status < 300, status, json: () => Promise.resolve(body) })
const msg = (id, memberId, body) => ({
  id, kind: 'user', body, member: { id: memberId, name: memberId === 1 ? '나' : '상대' },
  created_at: '2026-10-14T00:00:00Z', attachment: null,
})

const mounted = []
afterEach(() => {
  mounted.splice(0).forEach((w) => w.unmount())
  vi.useRealTimers()
})

describe('1:1 방 읽음 표시', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
    fetch.mockReset()
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
    useLiteStore().member = { id: 1, name: '나', is_host: false }
  })

  const open = async (data) => {
    fetch.mockResolvedValue(json({ pinned: null, has_more: false, ...data }))
    const wrapper = mount(LiteChat, { props: { roomId: 9 } })
    mounted.push(wrapper)
    await flushPromises()
    return wrapper
  }

  it('내 메시지 중 상대가 아직 안 읽은 것에만 안 읽음을 붙인다', async () => {
    const wrapper = await open({
      messages: [msg(1, 1, '질문'), msg(2, 2, '답장'), msg(3, 1, '추가 질문')],
      peer_read_id: 1,
    })
    const marks = wrapper.findAll('.l-read')
    expect(marks.map((m) => m.text())).toEqual(['안 읽음'])
    expect(wrapper.findAll('.l-msg')[0].find('.l-read').exists()).toBe(false)
  })

  it('peer_read_id가 null(모임 방)이면 표시하지 않는다', async () => {
    const wrapper = await open({ messages: [msg(1, 1, '질문')], peer_read_id: null })
    expect(wrapper.find('.l-read').exists()).toBe(false)
  })

  it('폴링 응답의 peer_read_id로 안 읽음 표시가 사라진다', async () => {
    const wrapper = await open({ messages: [msg(1, 1, '질문')], peer_read_id: 0 })
    expect(wrapper.find('.l-read').text()).toBe('안 읽음')
    fetch.mockResolvedValue(json({ messages: [], pinned: null, peer_read_id: 1 }))
    await vi.advanceTimersByTimeAsync(3100)
    await flushPromises()
    expect(wrapper.find('.l-read').exists()).toBe(false)
  })
})

describe('운영자 방 목록 읽음 표시 버튼', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    fetch.mockReset()
    useLiteStore().member = { id: 1, name: '운영', is_host: true }
  })

  const rooms = () => ({
    rooms: [
      { room_id: 1, kind: 'meetup', title: '모임', meetup_id: 5, cancelled: false, last_message: { body: 'a', created_at: '2026-10-14T00:00:00Z' }, unread_count: 0 },
      { room_id: 2, kind: 'seminar', title: '1:1 · 지민', seminar_id: 7, cancelled: false, last_message: { body: 'b', created_at: '2026-10-14T00:00:00Z' }, unread_count: 2 },
      { room_id: 3, kind: 'seminar', title: '1:1 · 수아', seminar_id: 8, cancelled: false, last_message: null, unread_count: 0 },
    ],
  })

  it('1:1 방에만 버튼이 있고, 안 읽은 방은 읽음 표시, 읽은 방은 안 읽음 표시를 보낸다', async () => {
    fetch.mockImplementation((url, opts) => {
      if (opts?.method === 'PUT') return Promise.resolve(json({ unread_count: JSON.parse(opts.body).read ? 0 : 1 }))
      return Promise.resolve(json(rooms()))
    })
    const wrapper = mount(LiteAdminChats)
    mounted.push(wrapper)
    await flushPromises()

    const buttons = wrapper.findAll('.l-read-toggle')
    expect(buttons).toHaveLength(1) // 메시지가 없는 1:1 방과 모임 방은 없다
    expect(buttons[0].text()).toBe('읽음으로 표시')

    await buttons[0].trigger('click')
    await flushPromises()
    const put = fetch.mock.calls.find(([, o]) => o?.method === 'PUT')
    expect(put[0]).toContain('admin/rooms/2/read/')
    expect(JSON.parse(put[1].body)).toEqual({ read: true })
    expect(wrapper.find('.l-badge').exists()).toBe(false)
    expect(wrapper.find('.l-read-toggle').text()).toBe('안 읽음으로 표시')

    await wrapper.find('.l-read-toggle').trigger('click')
    await flushPromises()
    expect(wrapper.find('.l-badge').text()).toBe('1')
  })
})
