# 알림 첫 조회 실패 후 복구 검증

2026-11-29. PR #10의 `3a066e4` 재검토에서 발견한 초기 503 복구 문제를 보완했다.
기존 [최종 연동 증빙](../final-integration-20261129/README.md)과 캡처는 덮어쓰지 않았다.

## 수정

이전에는 목록과 미읽음 개수 요청이 모두 성공해야 탭·새로고침을 만들었다.
최초 정책 이벤트 조회가 실패하면 오류 문구만 표시되어 다른 알림으로 이동하거나 재시도할 수 없었다.
이제 탭·필터·새로고침을 요청 전에 한 번 구성하고 실패·로딩·재조회 중에도 유지한다.
화면 구조·디자인·API·Demo 동작·읽음 처리 범위는 유지했다.

## 검증

- `npm.cmd run check`: ESLint 통과, Node **49통과·0실패·0제외**, 빌드·공백 검사 통과.
- 신규 Node 회귀: 첫 503 이후 제어 UI 유지, 할 일 탭의 이동 경로, 같은 화면에서 새로고침으로 빈 목록 복구.
- 격리 FastAPI/SQLite + Edge 브라우저 **20개 확인 항목 통과**, 캡처12장.
- 장애 주입 중 정책/할 일 탭·새로고침 표시 확인.
- 정책 API가 계속 503인 상태에서 정상 할 일 알림 탭 이동 확인.
- 정책 탭으로 돌아온 뒤 장애를 해제하고 같은 URL의 새로고침으로 정상 목록 복구 확인.
- 기존 정책·서버 적격 상태·버전·게시 후 To-Do 갱신/완료 보존·종료 보관·읽음·배지 검증도 통과.
- 소스 밖 `file://` 단일 HTML 직접 실행: Demo·HTTP 요청0·미처리 브라우저 오류0.

실행 명령:

```powershell
npm.cmd run check
$env:BOSO_EVIDENCE_DIR = 'docs/evidence/notification-recovery-20261129'
node scripts/verify-integration.mjs
```

선택적 브라우저 검증 환경 준비는 [기존 재현 안내](../final-integration-20261129/README.md#재현-명령)를 따른다.
기본 Node 검사에 Python/브라우저를 추가 의존성으로 요구하지 않는다.

## 증빙과 한계

- [수정 후 503 화면: 탭·새로고침 유지](api-error.png)
- [같은 화면의 새로고침 후 목록 복구](api-error-recovered.png)
- [수정 전 503 화면](../final-integration-20261129/api-error.png)
- 전체 확인 항목·HTTP 경로/상태·빌드 SHA256: `browser-results.json`
- 린트·49개 테스트·빌드 로그: `check-output.txt`

서버 `b58835c6f99320e6c74383cac6b82539dcdb54a1`, AI 고정 패키지
`173050d5826fb4e62e83a9da04462f48dd92a08f`와 기존 테스트 환경을 사용했다.
503은 Playwright 장애 주입이다. 나머지 정상 HTTP는 실제 FastAPI와 폐기 가능한 SQLite를 사용한다.
정책·계정·AI 분석은 합성 자료이며 챗봇은 근거 부족 응답까지 확인했다.
실제 Gemini·운영 PostgreSQL/Supabase 성공으로 보고하지 않는다. 원본 서버·AI·운영 DB는 변경하지 않았다.
