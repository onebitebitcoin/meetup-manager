import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import LiteNoticeBanner from '@/lite/components/LiteNoticeBanner.vue'

describe('항시 공지 배너', () => {
  it('12월 밋업 접수 오류 안내와 메일 주소 링크를 보여 준다', () => {
    const wrapper = mount(LiteNoticeBanner)

    expect(wrapper.text()).toContain('12월 밋업')
    expect(wrapper.text()).toContain('셀프 커스터디')
    expect(wrapper.text()).toContain('거래소 탈출')
    expect(wrapper.find('a').attributes('href')).toBe('mailto:onebitebitcoin@proton.me')
  })
})
