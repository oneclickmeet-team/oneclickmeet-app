# 원클릭밋 앱 (oneclickmeet-app)

> 흩어진 저장 장소를 모아, 둘이 걸어서 다닐 데이트 코스를 추천받는 Android 앱

인스타그램·네이버 지도·스크린샷에 흩어 저장한 장소를 한곳에 모으고, 그 장소나 지역을 기준으로 도보 데이트 코스(3~5곳, 장소 사이 도보 10분 이내)를 추천받아 편집·저장한 뒤 상대와 함께 봅니다.

딸깍코딩단 · 한성대학교 오픈소스 AI·SW 융합 프로젝트(2026-2학기)

<p align="center">
  <img src="docs/images/screen-add-place.png" width="160" alt="장소 추가">
  <img src="docs/images/screen-recommend.png" width="160" alt="코스 추천 결과">
  <img src="docs/images/screen-course-amount.png" width="160" alt="코스 메뉴·금액">
  <img src="docs/images/screen-shared-place.png" width="160" alt="공동 보관함 장소">
  <img src="docs/images/screen-couple.png" width="160" alt="커플 연결">
</p>

## 목차

- [주요 기능](#주요-기능)
- [기술 스택](#기술-스택)
- [시스템 구성](#시스템-구성)
- [시작하기](#시작하기)
- [폴더 구조](#폴더-구조)
- [관련 저장소](#관련-저장소)
- [팀](#팀)

## 주요 기능

| 기능 | 내용 |
|---|---|
| 카카오 로그인 | 카카오 계정으로 로그인 |
| 장소 저장 | 링크·공유 문구 붙여넣기, 다른 앱에서 공유 받기, 스크린샷, 이름 검색. AI 서버가 장소 이름을 찾고 카카오 검색 후보로 확인한 뒤 저장 |
| 보관함 | 개인·공동 보관함, 종류·하트 필터, 장소 상세(원본 링크·메모) |
| 코스 추천 | 기본 조건(첫 지역·3곳·맛집 → 카페·디저트 → 자연·산책)이 채워져 있어 바로 추천. "조건 바꾸기"로 시작 장소/지역(6곳), 들를 곳 수(3~5), 방문 순서별 카테고리 변경. 장소 상세의 "이 장소로 코스 추천"으로도 시작 |
| 코스 편집·저장 | 순서 변경(위로·아래로)·교체·빼기·추가, 앞 후보를 뺀 다시 추천, 장소별 메뉴·금액(2인 기준) 입력과 체크한 항목 합계 |
| 커플 공유 | 초대 코드(24시간)로 연결, 장소·코스를 공동 보관함·공동 코스로 공유하고 둘 다 편집, 메모(나만 보기)·첨언(둘이 보기), 연결 해제 시 30일 유예 |

인스타그램 게시물은 글에 상호명이나 주소가 있을 때만 장소를 찾습니다. 약속(날짜·시간) 잡기와 알림·푸시는 구현 범위에서 뺐습니다.

## 기술 스택

| 구분 | 사용 기술 |
|---|---|
| 앱 | React Native 0.86, Expo SDK 57, TypeScript, Expo Router |
| 상태·데이터 | TanStack Query 5(서버 데이터·캐시), Zustand 5(화면 간 상태) |
| 공유 수신 | expo-share-intent 8.0.1 (링크·텍스트·이미지) |
| 로그인 | @react-native-seoul/kakao-login 6 |
| 기타 | expo-image-picker(스크린샷 선택), expo-secure-store(토큰 저장) |

## 시스템 구성

```mermaid
flowchart LR
  App["앱<br/>React Native (Expo)"] -- "REST /api/v1" --> Server["서버<br/>Spring Boot"]
  Server --> DB[("MySQL 8.4")]
  Server -- "내부 API /internal/v1" --> AI["AI 서버<br/>FastAPI"]
  Server --> Kakao["카카오 로그인·로컬 API"]
  AI --> Ext["카카오 로컬 · 네이버 블로그 · OpenAI"]
```

앱은 서버(Spring Boot)하고만 통신합니다. 장소 인식과 코스 추천은 서버가 AI 서버에 요청합니다.

## 시작하기

### 요구 사항

- Node.js LTS, JDK 17, Android Studio(Android SDK)
- USB 디버깅을 켠 Android 기기

공유 수신·카카오 로그인 때문에 Expo Go가 아니라 개발용 빌드로 실행합니다.

### 설치와 실행

```bash
npm install
cp .env.example .env          # 값 수정 (아래 표)
npx expo prebuild --clean
npx expo run:android
```

### 환경 변수 (`.env`)

| 변수 | 설명 | 예시 |
|---|---|---|
| `EXPO_PUBLIC_API_BASE_URL` | 서버 주소 + `/api/v1` | `http://192.168.0.10:8080/api/v1` |
| `EXPO_PUBLIC_USE_MOCK` | `true`면 가짜 서버(mock)로 실행, 실서버는 `false` | `false` |

서버 주소와 mock 전환은 앱의 **마이 → 개발자 설정**에서도 바꿀 수 있어, 노트북 IP가 바뀌어도 다시 빌드하지 않아도 됩니다. `EXPO_PUBLIC_` 값은 앱에 그대로 들어가므로 비밀키를 넣지 않습니다.

### 실서버로 시연할 때

1. [oneclickmeet-server](https://github.com/oneclickmeet-team/oneclickmeet-server)와 [oneclickmeet-ai](https://github.com/oneclickmeet-team/oneclickmeet-ai)를 각 README대로 실행합니다.
2. 폰을 서버 PC와 같은 와이파이에 연결하거나, USB로 연결한 뒤 `adb reverse tcp:8080 tcp:8080`을 실행합니다.
3. 개발자 설정에서 서버 주소를 맞추고 mock을 끕니다.

## 폴더 구조

```text
src/
├─ app/          화면 라우트 (Expo Router) — (auth) 로그인, (tabs) 홈·보관함·코스·마이, place, courses, couples
├─ features/     기능별 화면·훅·API (place, course, couple, share, auth, home, my, notes, activity)
├─ components/   공통 UI 컴포넌트
├─ server/       서버 API 호출 (응답 형식 변환 포함)
├─ mocks/        mock 서버 데이터
├─ stores/       Zustand 상태 (개발자 설정 등)
├─ lib/          공통 유틸 (API 요청, 오류 처리, 보안 저장소)
├─ theme/        색·글꼴·간격
└─ types/        공통 타입
```

## 관련 저장소

| 저장소 | 내용 |
|---|---|
| [oneclickmeet-server](https://github.com/oneclickmeet-team/oneclickmeet-server) | Spring Boot API 서버 (회원·커플·장소·코스·공유, MySQL) |
| [oneclickmeet-ai](https://github.com/oneclickmeet-team/oneclickmeet-ai) | FastAPI AI 서버 (장소 인식·OCR·도보 코스 추천) |

## 팀

| 이름 | 역할 | GitHub |
|---|---|---|
| 백승진 | 팀장 · 백엔드 (회원·장소·추천 연동) | [SeungJeans](https://github.com/SeungJeans) |
| 이재원 | 백엔드 (코스·커플·공통·CI) | [jwon0523](https://github.com/jwon0523) |
| 강연경 | 앱 프론트엔드 · 사용자 조사 | [yeon-03](https://github.com/yeon-03) |
| 정한솔 | AI 서버 | [hansol980](https://github.com/hansol980) |
