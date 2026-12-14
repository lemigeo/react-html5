# react-html5

React와 HTML5 Canvas로 만드는 웹 게임 클라이언트입니다. 로그인과 계정은 [kotlin-iam](https://github.com/lemigeo/kotlin-iam)(자체 IAM)을 사용하고, 게임은 IAM에 등록된 서비스(`GAME`) 하나로 존재합니다. `GAME` 서비스 권한이 있는 계정만 로비와 게임 화면에 들어갈 수 있습니다. 같은 화면에서 조직 관리자(OWNER·ADMIN)는 구성원 초대, 역할 생성·부여, 플랜 구매, 좌석 할당을 하고, IAM 운영자는 조직·서비스·플랜을 관리합니다. 방 목록·생성·입장은 아직 서버 없이 메모리 구현(mock)으로 동작합니다.

## 기술 스택

- React, TypeScript
- Vite
- HTML5 Canvas 2D
- Vitest

## 아키텍처 요약

- `src/iam`: IAM API 클라이언트. 가입, 로그인, 로그아웃, 내 정보와 서비스 권한 조회를 담당합니다.
  - access token(15분)이 만료되면 refresh token으로 한 번 갱신한 뒤 요청을 다시 보냅니다. refresh token은 1회용이고 재사용되면 IAM이 로그인 계열 전체를 폐기하므로, 갱신은 동시에 하나만 보냅니다.
  - 토큰은 `sessionStorage`에 저장하며 탭을 닫으면 로그아웃됩니다.
  - `orgApi.ts`는 조직 관리자(`/api/orgs/...`)와 운영자(`/api/admin/...`) API, 초대 링크 확인·수락을 호출합니다.
- `src/screens`: 로그인·가입, 이메일 인증, 초대 수락(`/invite?token=`), 로비 화면 (DOM)
  - `Console.tsx`: 관리 화면. 조직 관리자는 자기 조직을, 운영자(IAM 서비스 권한)는 모든 조직을 골라 구성원·초대·역할·플랜 탭(`admin/`)을 씁니다. 운영 탭(조직·서비스·플랜 관리)은 운영자에게만 보입니다. 화면은 권한이 없는 기능을 숨길 뿐이고 실제 권한 검사는 IAM 서버가 합니다.
- `src/game`: Canvas 게임 루프와 이동 계산
- `src/net`: 로비·방 기능의 `GameClient` 인터페이스와 mock 구현
- `src/App.tsx`: 로그인 후 게임 탭(`GAME` 권한이 있을 때: 로비 → 방 화면)과 관리 탭 전환
- 개발 서버는 `/api` 요청을 IAM으로 프록시합니다. IAM은 CORS를 열지 않기 때문에, 배포할 때는 같은 출처로 프록시하거나 IAM에 CORS 설정을 추가해야 합니다.

## 환경변수

모두 선택이며 `.env.example`을 복사해 `.env`로 사용합니다.

| 이름 | 용도 | 필수 | 예시 형식 |
|---|---|---|---|
| `IAM_URL` | 개발 서버가 `/api`를 넘길 IAM 주소 | 선택 (기본값 `http://localhost:8080`) | `http://localhost:8080` |
| `VITE_GAME_SERVICE_CODE` | IAM에 등록한 게임 서비스 코드 | 선택 (기본값 `GAME`) | `GAME` |
| `VITE_IAM_BASE_URL` | 브라우저가 호출하는 IAM API 경로 | 선택 (기본값 `/api`) | `/api` |

## 실행 및 테스트

Node.js 22 이상이 필요합니다. 실행 전에 kotlin-iam 서버가 떠 있어야 하고, 사용할 계정에 `GAME` 서비스 권한이 있어야 합니다. IAM 설정은 kotlin-iam의 README를 참고하세요.

```bash
npm install
npm run dev     # 개발 서버 (기본 http://localhost:5173)
npm test        # 단위 테스트
npm run build   # 타입 검사 및 빌드
```
