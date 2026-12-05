import { liteApi } from './api'

// 홈 목록은 회원 확인(me/)을 기다리지 않아도 받을 수 있다.
// 레이아웃이 회원을 확인하는 동안 미리 요청해 두면 왕복 한 번만큼 홈이 빨리 뜬다.
let pending = null

export const prefetchHome = () => {
  pending = liteApi.home()
  // 실패는 takeHome()으로 받아 쓰는 홈 화면이 처리한다. 버려진 요청이 콘솔 경고를 남기지 않게 막는다.
  pending.catch(() => {})
}

// 저장해 둔 토큰이 무효로 판명되면 그 토큰으로 받은 목록도 버린다
export const dropHome = () => {
  pending = null
}

export const takeHome = () => {
  const request = pending ?? liteApi.home()
  pending = null
  return request
}
