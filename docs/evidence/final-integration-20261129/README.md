# 최종 프론트엔드 연동 검증

알림 초기 오류 복구의 후속 수정과 최신 49개/브라우저20개 검증은 [추가 증빙](../notification-recovery-20261129/README.md)을 따른다. 아래는 최초 연동의 48개/17개 검증 기록이며 기존 캡처를 보존한다.

2026-11-29. 프론트 `develop`의 `210b884`에서 생성한 `feat/final-backend-integration` 작업이다.
검토 전 커밋·Push·PR·배포는 수행하지 않았다. 서버·AI 원본 저장소와 운영 DB는 수정하지 않았다.

## 기준과 구현

- 서버 최신 develop: `b58835c6f99320e6c74383cac6b82539dcdb54a1` (1~5단계 병합 기준).
- AI 최신 develop 및 서버의 설치 고정 SHA: `173050d5826fb4e62e83a9da04462f48dd92a08f`.
- 계약: [사용자 반영/API](https://github.com/BoSo-dev/BoSo-server/blob/b58835c6f99320e6c74383cac6b82539dcdb54a1/docs/policy-user-impact.md).
- React·라우터·새 런타임 패키지를 추가하지 않았다. index.html, CSS, 캐릭터, 기존 페이지 구조는 변경하지 않았다.
- 정책 목록은 로그인한 실제 모드에서 서버 맞춤 응답의 대상 상태를 표시한다. 게스트는 공개 목록이다.
  상세는 `/for-me` 응답에서 정책 UUID를 찾아 현재 버전 기준의 적격 상태와 사유를 표시한다.
  이전 버전 상세에서는 **현재 버전 기준**임을 표시하며 과거의 개인 적격 여부를 추정하지 않는다.
- 추가 확인 조건과 미확인 사유는 서버 결과 그대로 표시한다. unknown을 eligible로 바꾸지 않는다.
- 정책 소식/할 일 알림을 기존 화면 안의 탭으로 구분한다. 헤더 배지는 두 종류를 합산한다.
  페이지 조회·읽음 이후 다시 확인하고, 이전 요청이 나중에 끝나도 최신 배지를 덮어쓰지 않는다.
- 정책 이벤트는 개별 읽음을 사용한다. 기존 read-all은 할 일 알림만 처리하며 UI에도 범위를 명시한다.
- 알림과 To-Do의 version_id를 이력 API에서 버전 번호로 찾아 정확한 게시 버전을 연다.
  없는 버전을 최신 버전으로 조용히 대체하지 않는다. 공개 버전 UUID를 프론트가 만들어내지 않는다.
- 게시 후 갱신·보관·완료 보존은 서버 업무 로직을 사용한다. 화면 진입/새로고침/수동 확인으로 읽는다.
  실시간 push·폴링·프론트의 자격 재판정·예약 작업은 추가하지 않았다.

## 연동 API

| 경로 | 용도 |
| --- | --- |
| GET `/api/v1/policies`, `/categories` | 게스트 목록·검색·분류 |
| GET `/api/v1/policies/for-me` | 로그인 목록 및 상세의 현재 서버 적격 상태·사유 |
| GET `/api/v1/policies/{id}` | 현재 유효 버전 상세·저장 요약·출처·조건 |
| GET `/api/v1/policies/{id}/versions`, `/versions/{version}`, `/changes` | 알림/To-Do가 가리키는 버전·이력·전후 비교 |
| GET `/api/v1/notifications/policy-events` | 정책 변경 알림 페이지·읽음 필터 |
| GET `/api/v1/notifications/policy-events/unread-count` | 정책 알림 미읽음 개수 |
| POST `/api/v1/notifications/policy-events/{id}/read` | 개별 읽음 (`{}` JSON) |
| 기존 `/api/v1/notifications` 계열 | 할 일 목록·개수·sync·개별/read-all 유지 |
| 기존 `/api/v1/todos` 계열 | 서버 To-Do 목록·상세·summary·sync·완료 유지 |
| 기존 `/api/v1/auth`, `/api/v1/me`, `/api/v1/chat/conversations` 계열 | 인증·프로필·대화 생성/전송/목록 유지 |

공개 요청은 services.request, 보호 요청은 auth.request를 사용한다. 실제 API 실패를 Demo로 대체하지 않는다.
토큰·실제 응답·프로필·대화는 브라우저 영구 저장소에 저장하지 않는다. 파일 실행은 계속 Demo 전용이다.

## 검증 결과

| 종류 | 결과 | 증빙 |
| --- | --- | --- |
| ESLint | 통과, 경고0 | `check-output.txt` |
| Node 회귀·계약 테스트 | 48통과·0실패·0제외 (기존43 + 신규5) | `check-output.txt`, tests/features.test.mjs |
| 단일 HTML 빌드·Git 공백 검사 | 통과 | `check-output.txt` |
| 실제 브라우저/격리 FastAPI | 17개 확인 항목 통과 | `browser-results.json` |
| 브라우저 미처리 JS 오류 | 0건 | `browser-results.json` |
| 소스 밖 file:// 실행의 HTTP 요청 | 0건 | `browser-results.json` |
| 화면 캡처 | 데스크톱·390px 모바일 11장 | 아래 링크 |

Windows, Node22.14.0, npm10.9.2, Python3.12.13, Playwright1.65.1, Edge158.0.4370.45.
실제 FastAPI·SQLAlchemy·설치된 AI 패키지는 서버 uv.lock으로 구성했다.
브라우저에서는 HTTP 요청을 실제 FastAPI에 보냈으며 DB는 폐기 가능한 SQLite 파일이다.
인증 서명 키는 테스트 프로세스마다 독립 난수로 생성했고 기존 .env/키를 읽거나 복사하지 않았다.
운영 DB·Supabase·실제 Gov24·Gemini 호출은 **0회**다.

### 실제 게시·사용자 반영

1. 합성 정책 v1을 기존 서버의 감지→AI 분석 대역→검수 승인→게시 서비스로 준비.
2. 브라우저에서 서로 다른 두 합성 계정의 실제 가입·로그인·프로필 저장·To-Do sync 실행.
3. 한 계정의 To-Do만 실제 API로 완료 처리.
4. 기존 서버 게시 서비스로 v2 게시: 미완료 계정의 동일 ID/새 version_id 갱신 확인.
5. 완료 계정의 ID·원래 action_id·completed_at·completed 상태 보존 확인.
6. 실제 정책 이벤트 목록·미읽음 합산·개별 읽음·헤더 배지 감소·게시 버전 이동 확인.
7. 종료 v3 게시: 미완료 항목 archived 및 알림 생성 확인.
8. 기존 할 일 read-all이 정책 이벤트를 읽지 않는 것 확인.

정책 원문/판정/계정은 전부 **합성 테스트 자료**이며 실정책의 지급·승인·자격 검증이 아니다.
AI 분석 단계만 모델 대역을 사용한다. DB 게시·사용자 판정·To-Do·알림·인증 API를 대역으로 대체하지 않았다.
챗봇은 실제 대화 생성·질문 전송 API에서 근거 부족 fallback이 저장/표시되는 것을 확인했다.
Gemini가 근거 있는 질문에 응답하는 품질·외부 AI 성공은 이번 테스트 결과에 포함하지 않는다.
503 화면 검사는 Playwright가 응답을 명시적으로 대체한 **장애 주입**이며 정상 실제 HTTP 검증과 구분한다.

### 캡처

- [정책 목록·세 가지 서버 판정](api-policy-list.png)
- [추가 확인 정책 상세](api-policy-unknown.png)
- [v2 게시 후 To-Do 갱신](api-todos-updated.png)
- [정책 이벤트와 미읽음 배지](api-policy-events.png)
- [알림의 게시 버전 상세](api-policy-version.png)
- [종료 후 To-Do 보관](api-todos-archived.png)
- [빈 검색 결과](api-empty.png)
- [API 오류 안내](api-error.png)
- [실제 챗봇 API의 정보 부족 응답](api-chat-insufficient.png)
- [모바일 정책 알림](api-mobile.png)
- [단일 HTML 오프라인 모바일 Demo](single-html-offline-mobile.png)

캡처는 기존 디자인 위에 합성 정책/계정을 표시한 실제 브라우저 화면이다.
`browser-results.json`에는 응답 본문·토큰·쿠키·질문·비밀번호 없이 요청 경로/메서드/상태만 기록했다.
HTML SHA256도 기록해 검사한 소스/빌드와 캡처의 대응을 확인할 수 있다.
기록된 응답88건은 200이83건, 201이3건, 초기 비로그인 갱신의 예상401이1건,
의도적으로 주입한503이1건이다. 후자의 두 응답을 정상 API 성공으로 집계하지 않는다.

## 재현 명령

기본 검증은 기존 명령 그대로다. Node 테스트에는 서버·키·Python·브라우저 설치가 필요 없다.

```powershell
npm.cmd run check
```

선택적 실제 연동 검증은 **.env가 없는 깨끗한 서버 복사본**과 잠긴 설치 환경이 필요하다.
원래 서버 폴더의 작업/환경을 바꾸지 말고 프론트의 무시되는 캐시에 준비한다.
프로젝트 package.json에 Playwright/Python 런타임 의존성을 추가하지 않는다.

```powershell
git clone https://github.com/BoSo-dev/BoSo-server.git node_modules/.cache/boso-final/server
git -C node_modules/.cache/boso-final/server checkout b58835c6f99320e6c74383cac6b82539dcdb54a1
uv sync --project node_modules/.cache/boso-final/server --locked --extra dev
npm.cmd install --prefix node_modules/.cache/boso-final/browser --no-save --package-lock=false playwright@1.65.1
npm.cmd run build
node scripts/verify-integration.mjs
```

기본 브라우저는 설치된 Edge이다. 다른 실행 환경은 BOSO_BROWSER_CHANNEL,
PLAYWRIGHT_MODULE, BOSO_SERVER_ROOT, BOSO_TEST_PYTHON으로 지정할 수 있다.
BOSO_EVIDENCE_DIR로 새 증빙 경로를 지정할 수 있다. 기본 경로로 재실행하면 현재 캡처/결과를 갱신한다.
테스트는 임의 localhost 포트를 사용하며 실제 서버 실행을 종료하거나 8000포트를 점유하지 않는다.
DB 경로는 프론트 캐시 내부의 *_test.db로 제한하고 종료 시 테스트 프로세스·DB를 정리한다.
원래 서버 .env가 있는 경로는 거부한다. 실제 운영 환경/외부 API 검증용 도구가 아니다.

## 남은 검증

- PostgreSQL/Supabase 환경에서 같은 프론트 시나리오 재검증. SQLite 결과를 운영 DB 성공으로 보고하지 않는다.
- 실제 검수 정책과 Gemini 접근 권한을 준비한 상담 응답 검증 및 AI 의미 품질 검수.
- 운영 스케줄러 활성화/지속 실행·부하·배포는 이번 프론트 작업 범위 밖이다.
- 새 알림은 화면 진입/새로고침으로 확인한다. 백그라운드 실시간 알림 전송은 추가하지 않았다.
- 제출 파일 `dist/BoSo.html`은 빌드 생성물이며 Git에서 제외한다. 원본 코드와 증빙만 검토 대상으로 둔다.
