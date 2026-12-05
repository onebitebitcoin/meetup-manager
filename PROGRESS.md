# 구현 진행 상황
계획: /Users/nsw/.claude/plans/replicated-meandering-cherny-of-6bec738c-5329-460c-a830-fb6c3b53b8ba.md
(계획 파일에 확정된 결정 사항과 Phase별 세부 작업이 있다. 재개할 때 먼저 읽는다.)
## 완료된 Phase
- [x] Phase 0: 미커밋 변경(로딩·토스트·세미나 안 읽은 수·읽음 표시·아이콘) 정리 커밋 — dc06f33 (push 안 함)
- [x] Phase 1: Backend - 모임 채팅방 제거(DB 포함), Meetup.join_guide·chat_url 추가 (커밋은 이 파일과 함께)
## 현재 진행 중
- [ ] Phase 2: Frontend - 닉네임 입력 → 참석 → 안내·오픈채팅 링크, 홈 카드·운영자 폼 정리
## 남은 Phase
- [ ] Phase 3: SPEC 정리, 운영 DB 백업, v1.18.0 배포·확인
## 메모
- 운영 중: v1.17.0 (공지 배너 + 참석 신청 마감 LITE_RSVP_CLOSED 기본 true). origin/main = e4583a2
- nginx(/etc/nginx/sites-enabled/meet.onebitebitcoin.com)에 index.html·sw.js 등 no-cache 적용 완료(저장소 밖)
- 작업 부산물(.omc/, .omx/, .playwright-mcp/, .claude/*, frontend/src/lite/.omc/)은 커밋하지 않는다
