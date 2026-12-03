# Who’s Lying?

[English](./README.md)

Who’s Lying?은 Reddit 게시글 안에서 하는 데일리 추리 게임입니다. 가상의 동네 게시판에서 프로필, 출처, 수정 기록을 조사해 어느 댓글이 알고도 거짓말했는지 알아냅니다. 사건 14개를 영어, 한국어, 일본어, 중국어로 풀 수 있습니다.

Reddit을 보면서 접하는 가짜 정보를 구별하는 연습을 할 수 있도록 만들었습니다. 각 사건에서 첫인상으로 판단한 뒤, 원출처와 글이 올라온 시각, 수정 기록을 다시 확인합니다. 결과 화면에서는 같은 증거를 바탕으로 단순한 착각과 의도적인 거짓말을 어떻게 구별할 수 있는지 보여 줍니다.

## 심사용 데모 플레이

1. [전용 Reddit 데모 게시글](https://www.reddit.com/r/whos_lying_game_dev/comments/1y3nfvj/whos_lying_1_is_the_saturday_night_market/)에서 **조사 시작**을 누릅니다. 이미 풀었다면 **내 결과 보기**를 선택합니다. 언어 선택기의 **한**을 누르면 한국어로 바뀝니다.
2. **쉬움**은 거짓말한 댓글을, **탐정**은 댓글과 결정적 근거를 함께 고르는 모드입니다. 탐정 모드에서는 증거 보드에서 **근거로 선택**을 누릅니다. 어려움 사건은 거짓말 유형도 묻습니다.
3. 처음 읽고 가장 믿음이 가는 댓글에 **추천**을 누른 다음 프로필, 출처, 수정 기록을 열어 조사합니다. 연결된 항목을 먼저 열면 나타나는 증거도 있습니다.
4. 용의자 댓글을 고르고 **지목하기**를 누릅니다. 결과 화면에서 사건의 시간표와 근거를 확인할 수 있습니다. **다시 풀기 (연습)**로 다른 추리를 시도할 수 있고, 데일리 게시글과 데모 1번에서는 **결과 공유**로 정답이 가려진 카드를 만들 수 있습니다.
5. 데모 결과에서 **다음 사건**을 누르면 같은 게시글 안에서 다음 판이 열립니다. 데모는 1번부터 14번까지 이어집니다. 데일리 게시글에는 다음 사건이 있으면 예고가 표시됩니다.

[테스트 서브레딧](https://www.reddit.com/r/whos_lying_game_dev/)은 비공개 Devvit 테스트 커뮤니티입니다. Reddit 관리자 접근을 위해 공식 [Devvit Admin Helper App](https://developers.reddit.com/apps/devvit-dev-bot)을 설치했습니다. [Devvit 앱 상세](https://developers.reddit.com/apps/whos-lying-game)

## 게임 구조

데일리 게시글은 요일별 일정에 따라 쉬움 6건, 보통 6건, 어려움 2건에서 사건을 고릅니다. 같은 사건을 푼 플레이어의 직감 추천과 결과를 비교할 수 있습니다. 저장된 데일리 결과는 연속 기록에 반영되며, 전용 데모에서는 사건별로 진행 상태를 따로 저장합니다.

Devvit Web이 Reddit 게시글에 React와 TypeScript 화면을 띄웁니다. Hono 서버는 Devvit Redis에 게시글과 사건의 연결, 플레이 진행 상태, 집계 결과를 저장합니다. 정답과 아직 열지 않은 근거는 플레이 중 필요한 시점에 서버에서 제공합니다.

**스포일러 주의** `src/server/cases/`의 소스 파일에는 전체 사건의 정답이 있습니다.

## 로컬 개발

Node.js 24.18 이상을 사용합니다.

| 명령 | 설명 |
| --- | --- |
| `npm ci` | 의존성 설치 |
| `npm run preview` | 로컬 미리보기 실행 (<http://127.0.0.1:5199>) |
| `npm run test:unit` | 사건, 판정, 진행, 연속 기록, 데일리 큐 테스트 |
| `npm run validate:cases` | 사건 검증 테스트 |
| `npm run test:types` | TypeScript 타입 검사 |
| `npm run lint` | ESLint 검사 |
| `npm run build` | `dist/client`와 `dist/server` 빌드 |
| `npm run dev` | 앱 등록 후 Reddit에서 플레이테스트 |

로컬 미리보기는 게임 클라이언트와 서버 라우트를 그대로 사용하고 Redis는 메모리 구현, Devvit 클라이언트 API는 모의 구현을 사용합니다. 도구 모음에서 게시글, 테스트 사용자, 화면 크기, 테마, 날짜를 변경하거나 다른 플레이어의 참여를 흉내 낼 수 있습니다. `/game.html`에서 확장 화면을 바로 열 수 있습니다. Reddit의 공유 시트, 로그인 화면, 확장 모드는 Reddit에서 확인합니다. [Devvit 플레이테스트 안내](https://developers.reddit.com/docs/guides/tools/playtest)

| 경로 | 설명 |
| --- | --- |
| `src/server/cases/` | 다국어 사건과 등장인물 데이터, 정답과 근거 |
| `src/server/game/` | 사건 검증, 증거 연결, 판정, 진행, 데일리 일정, 연속 기록 |
| `src/server/routes/api.ts` | Devvit과 로컬 미리보기가 함께 쓰는 Hono 라우트 |
| `src/server/routes/{menu,scheduler,triggers}.ts` | 운영자 게시 메뉴, 00:00 UTC 데일리 게시, 설치 시 데모 게시 |
| `src/shared/api.ts` | 공용 타입과 정답을 숨긴 공유 카드 |
| `src/client/splash.tsx`, `src/client/game.tsx` | 게시글 첫 화면과 확장 조사 화면 |
| `src/client/i18n.ts`, `src/client/components/` | 언어 처리와 게임 화면 구성 |

API 라우트는 `/api/splash`, `/api/init`, `/api/gut`, `/api/look`, `/api/submit`, `/api/practice/look`, `/api/practice/submit`, `/api/archive`입니다. 응답 형식은 `{ ok: true, data }` 또는 `{ ok: false, error: { code, message } }`입니다. 등록된 데모 게시글은 `demoCase` 쿼리로 추가 사건을 엽니다. 연습 판은 첫 결과, 집계, 연속 기록에 영향을 주지 않습니다.

게시글 정보와 통계는 게시글별로 저장합니다. 로그인한 플레이어의 진행·제출은 30일 동안 보관하고 새 제출 시 제출 기록의 만료 시각을 갱신합니다. 연속 기록은 갱신 시점부터 35일 동안 유지합니다. 로그아웃 상태에서는 진행을 브라우저에 저장하고, 로그인하면 서버에서 다시 검증합니다. 데일리 보관함은 지난 사건의 게시글 링크를 제공합니다.

## 크레딧

Reddit Devvit React 스타터, Devvit Web, React, TypeScript, Hono, Vite, Tailwind CSS를 사용했습니다. 화면은 시스템 폰트와 코드로 그린 그래픽을 사용하며 모든 사건은 허구입니다. [공식 스타터](https://github.com/reddit/devvit-template-react) · [스타터 라이선스](./LICENSE)
