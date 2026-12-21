# react-html5

직접 구현한 여러 프로젝트의 기능을 하나의 클라이언트에서 동작시키는 것이 이 프로젝트의 목적입니다. React와 HTML5 Canvas로 만든 웹 클라이언트이며, 현재 연동하는 프로젝트는 다음과 같습니다. 각 프로젝트의 기능과 동작에 대한 자세한 설명은 해당 저장소를 확인하세요.

| 프로젝트 | 역할 | 이 클라이언트에서 쓰는 기능 |
|---|---|---|
| [kotlin-iam](https://github.com/lemigeo/kotlin-iam) | 자체 IAM(인증·인가) | 가입·로그인, 서비스 권한 확인, 조직 관리자·운영자 화면 |
| [go-socket](https://github.com/lemigeo/go-socket) | 게임 소켓 서버 | 로비·방, 게임(`sanctum`, `sandbox`) 통신(WebSocket 게이트웨이) |

## 구성 개요

- 서비스 이름은 Dango Hiroba입니다. 로그인 전 메인 페이지는 서비스와 플랜을 소개하고, 로그인 후 홈에서는 내 팀과 쓸 수 있는 서비스가 카드로 보입니다. 서비스 카드를 누르면 게임은 게임 로비(아케이드)로 들어갑니다. 서비스와 별개로 '관리' 영역에 팀 소유자에게는 팀 관리가, IAM 운영자에게는 IAM 운영이 보입니다.
- 로그인과 계정은 kotlin-iam을 사용하고, 게임은 IAM에 등록된 서비스(`GAME`) 하나로 존재합니다. `GAME` 서비스 권한이 있는 계정만 게임 메인 페이지(아케이드)에 들어갈 수 있고, 아케이드에는 여러 게임이 붙어 있습니다.
- 같은 화면에서 조직 관리자(OWNER·ADMIN)는 구성원 초대, 역할 생성·부여, 플랜 구매, 좌석 할당을 하고, IAM 운영자는 조직·서비스·플랜을 관리합니다.
- 게임 통신은 go-socket 게이트웨이의 WebSocket에 연결하며, 연결 주소를 설정하지 않으면 서버 없이 메모리 구현(mock)으로 동작합니다.

## 기술 스택

- React, TypeScript
- three.js, React Three Fiber (3D 게임 화면)
- pnpm (패키지 관리)
- Vite
- HTML5 Canvas 2D
- Vitest

## 아키텍처 요약

- `src/iam`: IAM API 클라이언트. 가입, 로그인, 로그아웃, 내 정보와 서비스 권한 조회를 담당합니다.
  - access token(15분)이 만료되면 refresh token으로 한 번 갱신한 뒤 요청을 다시 보냅니다. refresh token은 1회용이고 재사용되면 IAM이 로그인 계열 전체를 폐기하므로, 갱신은 동시에 하나만 보냅니다.
  - 토큰은 `sessionStorage`에 저장하며 탭을 닫으면 로그아웃됩니다.
  - `orgApi.ts`는 조직 관리자(`/api/orgs/...`)와 운영자(`/api/admin/...`) API, 초대 링크 확인·수락을 호출합니다.
- `src/landing`: 로그인 전 메인 페이지(서비스·플랜 소개). `plans.ts`가 IAM 플랜 목록을 카드로 바꾸고, 목록을 받지 못하면 기본 안내를 보여 줍니다.
- `src/home`: 로그인 후 홈. 내 팀(`GET /orgs`)과 서비스 카드를 보여 주고, 카드를 누르면 `services.tsx`의 서비스 화면을 엽니다.
- `src/brand`, `src/theme.css`: 마스코트·아이콘(직접 그린 SVG)과 전역 스타일(시스템 글꼴, 외부 이미지·라이브러리 없음).
- `src/screens`: 로그인·가입, 이메일 인증, 초대 수락(`/invite?token=`), 로비 화면 (DOM)
  - `Console.tsx`: 관리 화면. 팀 소유자는 자기 조직을, 운영자(IAM 서비스 권한)는 모든 조직을 골라 구성원·초대·역할·플랜 탭(`admin/`)을 씁니다. 플랜 탭에서는 구매 요청을 올리고 내역을 보며, IAM 운영자가 운영 탭의 '구매 요청'에서 승인·거절하면 계약됩니다. 운영 탭(조직·서비스·플랜·구매 요청)은 운영자에게만 보입니다. 화면은 권한이 없는 기능을 숨길 뿐이고 실제 권한 검사는 IAM 서버가 합니다.
- `src/services.tsx`: 홈의 서비스 카드 목록. IAM 서비스 하나가 카드 하나이고(`게임 로비`=`GAME`)이고 필요한 서비스 권한이 없으면 잠긴 카드로 보입니다.
- `src/management.tsx`: 서비스가 아닌 관리 영역의 카드(`팀 관리`는 팀 소유자에게만, `IAM 운영`은 IAM 서비스 권한이 있는 운영자에게만 보입니다).
- `src/arcade`: 게임 서비스의 메인 페이지. `registry.ts`의 게임 목록을 카드로 보여 주고, 고른 게임의 화면(`GameScreenProps`)을 띄웁니다. 새 게임은 화면 컴포넌트를 만들고 `registry.ts`에 한 줄 추가합니다. 게임 id는 go-socket의 게임 이름(`-game`)과 같게 둡니다.
- `src/games/sanctum`: go-socket `games/sanctum`(2~6명 턴제 대전)의 클라이언트. 단계(로비 → 대기 → 배치 → 진행 → 결과)가 서버의 `SANCTUM_ROOM_NOTI` 단계와 같습니다.
  - `protocol.ts`: `proto/game.proto`의 sanctum·로비 메시지와 화면이 쓰는 연결 인터페이스(`SanctumLink`).
  - `board.ts`: 지도, 이동 가능 여부, 스킬 범위(서버와 같은 규칙, 화면 표시·미리보기용). 판정은 서버가 합니다.
  - `state.ts`: 서버 알림을 모아 화면 상태로 만드는 reducer. 상대 위치는 서버가 알려 주지 않으므로 내 위치만 가집니다.
  - `mockLink.ts`: 서버 없이 한 판을 돌려 보는 메모리 구현(봇 2명 포함).
  - `wsLink.ts`: go-socket 게이트웨이에 연결하는 `SanctumLink` 구현. 서버 메시지를 화면 이벤트로 바꾸고, 방 만들기·입장·시작과 게임 요청을 보냅니다. IAM access token이 갱신되면 `TOKEN_UPDATE_REQ`로 알리고, 15초마다 하트비트를 보냅니다.
  - `link.ts`: `VITE_GAME_WS_URL`이 있으면 `wsLink`, 없으면 `mockLink`를 고릅니다.
  - `Phases.tsx`, `SanctumLobby.tsx`, `BoardView.tsx`: 단계별 화면과 지도.
- `src/net`: go-socket 게이트웨이와의 통신 계층(게임에 공통).
  - `gateway.ts`: WebSocket 연결, 평문 `LOGIN_REQ`/`LOGIN_RES` 로그인과 X25519 키 교환, 이후 패킷 암호화 전송.
  - `secure.ts`: Web Crypto로 X25519 + HKDF-SHA256 키 파생, AES-128-GCM 봉인(방향별 키, 패킷 카운터 nonce). 브라우저의 X25519 지원이 필요합니다(Chrome 133+, Firefox 130+, Safari 17+).
  - `framing.ts`: `| 길이 u32 | msg_id u16 | protobuf |` 패킷 만들기와, WebSocket 메시지 경계와 무관하게 패킷을 잘라 내는 `PacketReader`.
  - `protobuf.ts`, `proto.ts`: 스키마 기반 proto3 인코더·디코더와 `proto/game.proto`의 메시지 정의(의존 라이브러리 없음).
  - `fakeGateway.ts`: 테스트용 가짜 게이트웨이.
  - `client.ts`, `mockClient.ts`: sandbox 게임의 로비·방 기능 `GameClient` 인터페이스와 mock 구현.
- `src/games/sandbox`, `src/game`: 첫 번째 예제 게임(필드 이동, Canvas 게임 루프)
- `src/App.tsx`: 로그인과 서비스 메뉴 전환
- 개발 서버는 `/api` 요청을 IAM으로 프록시합니다. IAM은 CORS를 열지 않기 때문에, 배포할 때는 같은 출처로 프록시하거나 IAM에 CORS 설정을 추가해야 합니다.

## 환경변수

모두 선택이며 `.env.example`을 복사해 `.env`로 사용합니다.

| 이름 | 용도 | 필수 | 예시 형식 |
|---|---|---|---|
| `IAM_URL` | 개발 서버가 `/api`를 넘길 IAM 주소 | 선택 (기본값 `http://localhost:8080`) | `http://localhost:8080` |
| `VITE_GAME_SERVICE_CODE` | IAM에 등록한 게임 서비스 코드 | 선택 (기본값 `GAME`) | `GAME` |
| `VITE_IAM_BASE_URL` | 브라우저가 호출하는 IAM API 경로 | 선택 (기본값 `/api`) | `/api` |
| `GATEWAY_URL` | 개발 서버가 `/ws`를 넘길 go-socket 게이트웨이(`-ws-listen` 주소) | 선택 (기본값 `http://localhost:7001`) | `http://localhost:7001` |
| `VITE_GAME_WS_URL` | 게임 서버 WebSocket 주소. 비우면 mock을 씁니다. `/`로 시작하면 현재 페이지와 같은 출처로 연결합니다. | 선택 (기본값 비어 있음) | `/ws` |

## 실행 및 테스트

Node.js 22.12 이상과 pnpm이 필요합니다(`corepack enable` 또는 `npm i -g pnpm`; 버전은 `package.json`의 `packageManager` 참고). 실행 전에 kotlin-iam 서버가 떠 있어야 하고, 사용할 계정에 `GAME` 서비스 권한이 있어야 합니다. IAM 설정은 kotlin-iam의 README를 참고하세요.

실제 go-socket 서버에 연결하려면 게이트웨이를 `-ws-listen`으로 띄우고(go-socket README 참고) `.env`에 `VITE_GAME_WS_URL=/ws`를 지정합니다. 개발 서버의 `/ws` 프록시는 Host 헤더를 바꾸지 않으므로 게이트웨이의 기본 출처 검사(같은 호스트만 허용)를 통과합니다. 다른 주소에서 접속하면 게이트웨이의 `-ws-origins`에 추가해야 합니다.

```bash
pnpm install
pnpm dev        # 개발 서버 (기본 http://localhost:5173)
pnpm test       # 단위 테스트
pnpm build      # 타입 검사 및 빌드
```
