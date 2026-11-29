# BoSo Frontend

BoSo는 K-패스·기후동행카드 등 교통 정책의 정보와 변경 사항을 모아 제공하는 웹서비스입니다. 프론트엔드는 HTML, CSS, Vanilla JavaScript로 구현했으며, FastAPI 백엔드 연동과 서버 없이 실행하는 단일 HTML 시연을 지원합니다.

## 주요 기능

| 기능 | 제공 내용 |
| --- | --- |
| 회원 인증 | 회원가입·로그인·로그아웃·세션 복원, 보호 페이지 접근 제어 |
| 내 정보 | 생년월일·거주 지역·보유 교통카드·주요 이동 수단 조회 및 수정 |
| 정책 | 목록·검색·필터·상세·저장된 요약·공식 출처·버전 이력·변경 전후 비교 |
| 맞춤 안내 | 서버가 판정한 대상 조건 충족·미충족·추가 확인 상태와 사유 표시 |
| To-Do | 목록·상세·상태 필터·완료/취소, 정책 게시 후 서버에서 갱신된 결과 조회 |
| 정책 상담 | 질문 전송·대화 기록·답변 근거·관련 To-Do 이동·실패 후 재전송 |
| 알림 | 정책 소식과 할 일 알림 분리, 읽음 필터·개별 읽음·미읽음 배지·관련 버전 이동 |

정책의 적용 대상·기한·To-Do 생성과 갱신은 서버가 판단합니다. 프론트에서 자격을 확정하거나 AI를 직접 호출하지 않습니다. 정책 알림과 완료된 To-Do는 해당 게시 버전으로 연결하며, 이전 버전 상세의 개인 판정에는 현재 버전 기준임을 표시합니다.

## 기술 스택과 요구 환경

- HTML + CSS + Vanilla JavaScript, 일반 script/IIFE 및 해시 기반 화면 이동
- Node.js 22.14.0 기준(`.nvmrc`), npm 10 이상
- Node 내장 개발 서버·단일 HTML 통합기·테스트, ESLint
- 실제 API 이용: 최신 Chrome·Edge 등 Web Crypto, Web Locks, BroadcastChannel 지원 브라우저
- 백엔드: [BoSo-server](https://github.com/BoSo-dev/BoSo-server), AI 패키지: [BoSo-Ai](https://github.com/BoSo-dev/BoSo-Ai)

Node.js는 개발과 빌드에만 필요합니다. 제출용 HTML을 직접 여는 사용자는 Node.js를 설치하지 않아도 됩니다.

## 로컬 실행

프론트엔드 루트에서 실행합니다. Windows PowerShell 기준이며 macOS/Linux에서는 `npm.cmd` 대신 `npm`을 사용합니다.

```powershell
npm.cmd ci
npm.cmd run dev
```

브라우저에서 http://localhost:5173 으로 접속합니다. 기본 API 주소는 http://localhost:8000 입니다. 실제 기능을 사용하려면 백엔드의 의존성·DB·마이그레이션·인증 설정이 준비되어 있어야 합니다. 실행 방법은 [서버 안내](https://github.com/BoSo-dev/BoSo-server/blob/develop/README.md)를 참고하세요.

실제 회원 인증에는 서버의 `AUTH_JWT_KEY`, `AUTH_CSRF_KEY` 설정이 필요합니다. 둘 중 하나라도 누락되면 인증 API가 `503 AUTH_NOT_CONFIGURED`를 반환합니다. 두 키는 서버에서만 관리하며 프론트엔드에 넣지 않습니다.

기본 `npm.cmd run dev`는 API 모드이므로 백엔드가 없으면 API 요청이 실패합니다. 백엔드 없이 확인하려면 `npm.cmd run build` 후 `dist/BoSo.html`을 브라우저에서 직접 열고, 로그인 화면의 시연 계정으로 진입하세요.

서버 기본 CORS에 맞춰 `localhost:5173`을 사용합니다. `127.0.0.1:5173` 및 preview의 `localhost:4173`은 서로 다른 origin이므로 기본 허용 대상이 아닙니다. 특히 쿠키 인증에서는 localhost와 127.0.0.1을 혼용하지 않습니다.

실제 정책 상담에는 서버의 `GEMINI_API_KEY`, `GEMINI_MODEL`이 필요합니다. 주기적 정책 수집에는 서버의 `PUBLIC_DATA_API_KEY` 등 별도 설정이 필요합니다. 키를 프론트에 넣거나 AI 저장소의 .env가 서버에 자동 적용된다고 가정하지 않습니다.

## 단일 HTML 빌드와 제출

```powershell
npm.cmd run build
```

제출 파일은 `dist/BoSo.html` 하나입니다. CSS·JavaScript·PNG를 포함하므로 다른 빈 폴더로 복사한 뒤 브라우저에서 직접 열 수 있습니다. 개발용 index.html, node_modules, 서버 환경 파일은 제출용 HTML에 포함하지 않습니다.

파일을 직접 열면 항상 Demo 모드로 실행되며 API 요청을 보내지 않습니다. 로그인 화면의 시연 계정 진입을 이용하거나 예시 계정을 만든 후 프로필·정책·To-Do·챗봇·알림을 확인할 수 있습니다. 시연 정책과 답변은 실제 정책·자격 판정·Gemini 결과가 아닙니다.

- 시연 계정과 로그인은 메모리에만 있어 새로고침하면 초기화됩니다.
- 시연 프로필·To-Do·대화·알림은 사용자별 브라우저 저장소를 사용하고, 저장소를 사용할 수 없으면 현재 창에서만 유지합니다.
- 푸터의 `내 시연 기록 초기화`는 현재 시연 계정의 기록만 초기화하고 로그아웃합니다.
- 실제 인증·DB·AI 기능은 HTTP(S)와 백엔드에서 실행합니다. 단일 HTML만으로 제공되는 기능과 구분합니다.

빌드 결과를 HTTP로 확인할 때는 `npm.cmd run preview`를 사용할 수 있습니다. 이때 기본 주소는 http://localhost:4173 이며 실제 API 인증에는 서버의 해당 origin 허용 설정이 필요합니다.

## 공개 API 설정과 보안

index.html의 `boso-config` JSON에서 공개 설정을 관리합니다. 변경 후 다시 빌드합니다.

```json
{"mode":"auto","apiBaseUrl":"http://localhost:8000"}
```

| 설정 | 동작 |
| --- | --- |
| auto | HTTP(S)는 API 모드, file://는 Demo 모드 |
| demo | 서버를 호출하지 않는 시연 모드 |
| live | HTTP(S)에서 API 모드. file://에서는 Demo 모드 유지 |
| apiBaseUrl | 경로 없는 HTTP(S) origin. `/api/v1`을 붙이지 않음 |

프론트는 .env를 자동으로 읽지 않습니다. 공개 설정과 HTML에 DB 주소·비밀번호·JWT 서명 키·Supabase service role·Gemini 키를 넣지 않습니다. access token과 CSRF 값은 메모리에만 보관하고 refresh 쿠키는 서버가 관리합니다. 실제 프로필·To-Do·대화·알림 응답은 브라우저 영구 저장소에 저장하지 않습니다.

API 오류를 Demo 성공으로 대체하지 않습니다. 알림 최초 조회가 실패해도 탭과 새로고침을 유지하며, 정책 소식의 개별 읽음과 할 일 알림의 모두 읽음 범위를 구분합니다.

## 테스트와 검증 결과

```powershell
npm.cmd test
npm.cmd run check
```

`test`는 각 테스트의 이름과 결과를 출력합니다. `check`는 ESLint → Node 테스트 → 단일 HTML 빌드 → Git 공백 검사를 실행합니다.

2026-11-29 기준으로 보존한 검증 결과입니다.

| 검증 | 결과 |
| --- | --- |
| Node 회귀·API 계약 테스트 | 49통과·0실패·0제외 |
| 실제 FastAPI/SQLite + Edge 브라우저 | 20개 확인 항목 통과 |
| 화면 캡처 | 데스크톱·모바일 12장 |
| 소스 밖 단일 HTML 직접 실행 | Demo 정상, HTTP 요청0, 미처리 브라우저 오류0 |

[최신 검증 보고서·실행 로그·화면 캡처](docs/evidence/notification-recovery-20261129/README.md)와 [초기 최종 연동 증빙](docs/evidence/final-integration-20261129/README.md)을 보존했습니다. 선택적 브라우저 검증 환경과 재현 명령도 증빙 문서에 있습니다.

Node 테스트는 API 대역을 사용합니다. 브라우저 통합 검증은 실제 FastAPI와 폐기 가능한 SQLite에 합성 정책·계정을 사용했으며, AI 분석 단계에는 모델 대역을 사용했습니다. 정책 게시 후 미완료 To-Do 갱신, 완료 이력 보존, 종료 시 보관, 알림 읽음·배지·장애 복구를 확인했습니다. 챗봇은 실제 API의 근거 부족 응답까지 확인했습니다.

실제 Gemini 답변 품질, 운영 PostgreSQL/Supabase, 운영 부하·배포는 이 검증 결과에 포함하지 않습니다. main 반영이 운영 배포나 외부 서비스 검증 완료를 의미하지 않습니다.

위 결과는 로컬 검증 기록입니다. GitHub Actions 실행 기록은 확인하지 않았으므로 CI 통과 결과로 해석하지 않습니다.

## 소스 구조

```text
index.html                    공통 레이아웃·화면 template·공개 설정
src/app.js                    해시 이동·화면 조립
src/services.js               HTTP 요청·모드·공통 상태
src/auth.js, src/profile.js   인증·사용자 정보
src/policies.js               정책·맞춤 판정·버전 표시
src/todos.js                  개인별 To-Do
src/chat.js                   정책 상담
src/notifications.js          정책/할 일 알림
src/feature-kit.js            공통 DOM·요청 소유권·시연 저장
src/styles.css, src/assets/   스타일·캐릭터 이미지
scripts/                      개발 서버·빌드·선택적 통합 검증
tests/                       회귀·계약·격리 연동 검증
docs/                        개발 안내·검증 결과·캡처
```

## 개발과 릴리스

기능은 작업 브랜치에서 개발해 develop으로 통합하고, 릴리스는 `develop → main` PR로 반영합니다. main에 직접 기능을 추가하거나 강제 Push하지 않습니다. 빌드 생성물인 dist와 node_modules, 개인 .env는 Git에서 제외합니다.

- [개발 지침](AGENTS.md)
- [구조와 확장](docs/architecture.md)
- [개발 계획](docs/development-plan.md)
- [커밋 스킬](.agents/skills/boso-commit/SKILL.md) · [PR 스킬](.agents/skills/boso-pr/SKILL.md)
