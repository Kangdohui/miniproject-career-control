# Career Control

취업 준비 일정을 달력과 메모로 정리하는 개인 일정 관리 서비스입니다. 지원 일정과 다음 할 일을 한 화면에서 확인할 수 있도록 만들었습니다.

![Career Control 로고](public/career-control-logo.png)

## 빠르게 실행하기

### 필요한 환경

- Node.js 22 이상
- npm

```bash
git clone https://github.com/Kangdohui/miniproject-career-control.git
cd miniproject-career-control
npm ci
npm run dev
```

브라우저에서 [http://127.0.0.1:5180](http://127.0.0.1:5180)을 여세요. Vite가 5180 포트를 사용 중이면 서버가 다른 포트로 이동하지 않고 실행 오류를 냅니다.

## 주요 기능

- 연간·월간·주간·일간 달력과 한국 공휴일 표시
- 일정 등록, 수정, 삭제와 개인 분류별 색상 관리
- 일정에 회사·공고·직무·전형 단계·결과 기록
- 지원 건수, 일정 분류, 마감 및 전형 집중도 통계
- 메모 작성과 Google Docs 문서 보관
- CSV 내보내기, 날짜 계산, 달력 인쇄
- 다크 모드, 한국어·영어, 컴퓨터·모바일 보기, 시간대와 알림 설정
- 선택 가능한 달력 단축키
- 사용자 ChatGPT 계정을 연결하는 GPT 대화 화면

## 화면 미리보기

홈 화면과 GPT 화면은 `public/career-control-home.mp4`, `public/gpt-page-background.mp4` 영상을 배경으로 사용합니다. Career Control 로고 원본은 `public/career-control-logo.png`에 있습니다.

## Google OAuth 설정

로그인과 Google Docs·Sheets 연동에는 Google OAuth 앱이 필요합니다. 개발용 OAuth 클라이언트에 아래 리디렉션 URI를 등록하세요.

```text
http://127.0.0.1:5180/auth/provider/callback
```

프로젝트 루트에 `.env.local`을 만들고 값을 채웁니다.

```dotenv
GOOGLE_CLIENT_ID=your-google-oauth-client-id
GOOGLE_CLIENT_SECRET=your-google-oauth-client-secret
```

Google Cloud에서 Google 로그인에 필요한 사용자 정보와 Docs·Sheets API를 활성화해야 합니다. ChatGPT 연결은 별도 OAuth 흐름을 사용하며 Google OAuth 설정과는 독립적입니다.

이 저장소의 Vite 플러그인은 개발용입니다. 세션을 서버 메모리에 보관하므로 서버를 재시작하면 연결이 풀리고, 여러 사용자가 동시에 쓰는 운영 환경에는 적합하지 않습니다. 실제 배포 전에는 사용자별 인증 세션과 안전한 토큰 저장소를 갖춘 백엔드로 옮겨야 합니다. OAuth 비밀 키는 저장소에 올리지 마세요.

## 기술 구성

- React 19, TypeScript 7, Vite 8
- CSS와 Lucide React 아이콘
- 브라우저 저장소 기반 일정·화면 설정
- 개발 서버 플러그인 기반 Google 및 ChatGPT OAuth 연동

## 폴더 구조

```text
.
├── public/                  # 로고와 화면 배경 영상
├── src/
│   ├── pages/               # 일정·GPT 화면
│   ├── App.tsx              # 화면 및 페이지 흐름
│   ├── index.css            # 공통 스타일
│   └── main.tsx             # 앱 시작점
├── chatgptPlanPlugin.ts     # 개발용 ChatGPT 연결
├── providerAuthPlugin.ts   # 개발용 Google OAuth와 Docs·Sheets API
└── vite.config.ts
```

## 자주 쓰는 명령

```bash
npm run dev       # 개발 서버
npm run build     # TypeScript 검사와 프로덕션 빌드
npm run preview   # 빌드 결과 미리보기
npm run lint      # oxlint 실행
```

## 알려진 범위

- 일정과 화면 설정은 브라우저에 저장됩니다. 다른 기기와 자동 동기화되지 않습니다.
- Google 연동은 각 사용자의 OAuth 연결과 문서 URL 등록이 필요합니다.
- OAuth와 ChatGPT 서버 코드는 로컬 데모용이며, 다중 사용자 서비스에 필요한 계정별 세션·영구 저장 기능은 아직 갖추지 않았습니다.

## 기여

작업 브랜치에서 변경하고, 빌드와 lint를 확인한 뒤 변경 이유와 화면 영향을 적어 Pull Request를 열어 주세요.

## 라이선스

현재 별도 라이선스를 지정하지 않았습니다. 사용이나 재배포가 필요하면 저장소 소유자에게 먼저 확인해 주세요.
