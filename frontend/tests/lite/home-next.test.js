import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { splitNextMeetups } from '@/lite/format'
import { useLiteStore } from '@/lite/store'

const push = vi.fn()
vi.mock('vue-router', () => ({ useRouter: () => ({ push, replace: vi.fn() }), useRoute: () => ({ params: {}, query: {} }) }))

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: () => Promise.resolve(body) })

const card = (over = {}) => ({
  id: 1, title: '거래소 탈출', starts_at: '2099-11-08T04:00:00Z', location: '석우동카페', capacity: 10,
  going_count: 0, maybe_count: 0, my_status: null, from_request: false, is_today: false,
  thumb_url: null, cancelled: false, ...over,
})

describe('splitNextMeetups (서울 날짜 기준)', () => {
  it('가장 가까운 날짜의 모임을 모두 next로, 나머지를 rest로 나눈다', () => {
    const a = card({ id: 1, starts_at: '2099-11-08T04:00:00Z' }) // 서울 11/8 13:00
    const b = card({ id: 2, starts_at: '2099-11-08T06:00:00Z' }) // 서울 11/8 15:00
    const c = card({ id: 3, starts_at: '2099-11-11T11:00:00Z' })

    const { next, rest } = splitNextMeetups([a, b, c])

    expect(next.map((m) => m.id)).toEqual([1, 2])
    expect(rest.map((m) => m.id)).toEqual([3])
  })

  it('UTC로는 같은 날이어도 서울 날짜가 다르면 묶지 않는다', () => {
    const a = card({ id: 1, starts_at: '2099-11-08T14:00:00Z' }) // 서울 11/8 23:00
    const b = card({ id: 2, starts_at: '2099-11-08T15:30:00Z' }) // 서울 11/9 00:30

    expect(splitNextMeetups([a, b]).next.map((m) => m.id)).toEqual([1])
  })

  it('취소된 모임은 next 기준에서 빼고 rest에 남긴다', () => {
    const cancelled = card({ id: 1, cancelled: true })
    const later = card({ id: 2, starts_at: '2099-11-11T11:00:00Z' })

    const { next, rest } = splitNextMeetups([cancelled, later])

    expect(next.map((m) => m.id)).toEqual([2])
    expect(rest.map((m) => m.id)).toEqual([1])
  })

  it('모임이 없으면 둘 다 비어 있다', () => {
    expect(splitNextMeetups([])).toEqual({ next: [], rest: [] })
  })
})

describe('LiteHome 다음 모임 카드', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    global.fetch = vi.fn()
    push.mockReset()
  })

  it('같은 날 세션은 노란 카드 하나에, 이후 모임은 목록에 보인다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    fetch.mockResolvedValue(jsonResponse({
      meetups: [
        card({ id: 1, title: '거래소 탈출' }),
        card({ id: 2, title: '셀프 커스터디', starts_at: '2099-11-08T06:00:00Z', my_status: 'going' }),
        card({ id: 3, title: '온라인 AI 밋업', starts_at: '2099-11-11T11:00:00Z', location: '온라인', capacity: 30 }),
      ],
      my_seminar: null, seminars: [], ready_request_count: 0, is_open: true,
    }))
    const { default: LiteHome } = await import('@/lite/views/LiteHome.vue')

    const wrapper = mount(LiteHome)
    await flushPromises()

    const hero = wrapper.find('.l-next')
    expect(hero.findAll('.l-next-title').map((t) => t.text())).toEqual(['거래소 탈출', '셀프 커스터디'])
    // 정원과 장소는 홈 카드에 두지 않고 자세히(모임 화면)에서 보여 준다
    expect(hero.text()).not.toContain('정원')
    expect(hero.text()).not.toContain('석우동카페')
    // 응답하지 않은 모임은 참석하기, 참석한 모임은 참석 중으로 보인다
    const actions = hero.findAll('.l-next-actions').map((a) => a.find('.l-go-chat, .l-attend-chip').text())
    expect(actions).toEqual(['참석하기', '참석 중'])
    // 다가오는 모임 목록에도 참석하기가 있다
    expect(wrapper.find('.l-mrow .l-go-chat').text()).toBe('참석하기')
    expect(hero.findAll('.l-more').map((b) => b.text())).toEqual(['자세히', '자세히'])
    expect(wrapper.findAll('.l-mrow-title').map((t) => t.text())).toEqual(['온라인 AI 밋업'])

    // 다가오는 모임도 참석하기 옆에 자세히가 있고, 줄과 자세히 모두 모임 정보 화면으로 간다
    const row = wrapper.find('.l-mrow')
    expect(row.find('.l-mrow-actions .l-more').text()).toBe('자세히')
    await row.find('.l-mrow-actions .l-more').trigger('click')
    expect(push).toHaveBeenLastCalledWith('/m/3/info')
    await row.find('.l-mrow-open').trigger('click')
    expect(push).toHaveBeenLastCalledWith('/m/3/info')
  })

  it('운영자에게는 참석하기를 보이지 않는다', async () => {
    useLiteStore().member = { id: 9, name: '운영', is_host: true }
    fetch.mockResolvedValue(jsonResponse({ meetups: [card()], my_seminar: null, seminars: [], ready_request_count: 0, is_open: true }))
    const { default: LiteHome } = await import('@/lite/views/LiteHome.vue')

    const wrapper = mount(LiteHome)
    await flushPromises()

    expect(wrapper.find('.l-next').exists()).toBe(true)
    expect(wrapper.find('.l-go-chat').exists()).toBe(false)
  })
})

describe('LiteNextCard 사진', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useLiteStore().isOpen = true
  })

  it('같은 날 모임이 여럿이면 줄마다 자기 썸네일을 보여 주고, 사진이 없는 모임은 썸네일 자리를 두지 않는다', async () => {
    const { default: LiteNextCard } = await import('@/lite/components/LiteNextCard.vue')

    const wrapper = mount(LiteNextCard, { props: { meetups: [
      card({ id: 1, thumb_url: '/media/lite/thumbs/exit.webp' }),
      card({ id: 2, title: '셀프 커스터디', thumb_url: '/media/lite/thumbs/custody.webp' }),
      card({ id: 3, title: '사진 없는 모임' }),
    ] } })

    const slots = wrapper.findAll('.l-next-slot')
    expect(slots.map((s) => s.find('img.l-next-thumb').exists() ? s.find('img.l-next-thumb').attributes('src') : null))
      .toEqual(['/media/lite/thumbs/exit.webp', '/media/lite/thumbs/custody.webp', null])
  })
})

describe('LiteNextCard 참석하기와 자세히', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useLiteStore().isOpen = true
    global.fetch = vi.fn()
    push.mockReset()
  })

  it('참석하기는 닉네임 입력을 연 모임 화면으로, 자세히는 모임 화면으로 간다', async () => {
    useLiteStore().member = { id: 1, name: '지민', is_host: false }
    const { default: LiteNextCard } = await import('@/lite/components/LiteNextCard.vue')

    const wrapper = mount(LiteNextCard, { props: { meetups: [card({ id: 7, my_status: 'no' })] } })
    await wrapper.find('.l-go-chat').trigger('click')
    expect(push).toHaveBeenLastCalledWith({ path: '/m/7/info', query: { join: '1' } })

    await wrapper.find('.l-more').trigger('click')
    expect(push).toHaveBeenLastCalledWith('/m/7/info')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('모임마다 원형 배지에 "11/8 (일)"과 "오후 1시"를 두고 옆에 제목을 쓴다', async () => {
    const { default: LiteNextCard } = await import('@/lite/components/LiteNextCard.vue')
    // 2099-11-08T04:00Z = 서울 11월 8일 일요일 오후 1시, 06:30Z = 오후 3시 30분
    const wrapper = mount(LiteNextCard, { props: { meetups: [card(), card({ id: 2, title: '셀프 커스터디', starts_at: '2099-11-08T06:30:00Z' })] } })
    const badges = wrapper.findAll('.l-next-badge')
    expect(badges.map((b) => [b.find('b').text(), b.find('span').text()])).toEqual([['11/8 (일)', '오후 1시'], ['11/8 (일)', '오후 3시 30분']])
    expect(wrapper.findAll('.l-next-title').map((t) => t.text())).toEqual(['거래소 탈출', '셀프 커스터디'])
  })
})
