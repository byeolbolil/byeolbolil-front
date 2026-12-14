# 별볼일

> 오늘 밤 별볼일 있나요?

오늘 밤 어디서 언제 별을 보면 좋은지 알려주는 서비스의 웹 프론트엔드다. 첫 화면에서 가장 좋은 곳 하나와 추천 시간대를
보여주고, 나머지 후보는 짧은 목록과 지도로 둔다. 백엔드는 별도 저장소(`stargazer`)에 있고, 화면의 기준은 그 저장소의
`docs/mockup/`이다.

## 화면

| 화면 | 내용 |
|---|---|
| 목록 | 그 밤을 고르는 날짜 줄(그 밤 전국에서 가장 좋은 곳의 등급), 가장 좋은 곳, 내 장소(로그인했을 때, 줄마다 일곱 밤), 후보 순위 |
| 장소 | 목록, 지도, 내 장소에서 누르면 열린다. 맨 위에 그 밤 후보 가운데 몇 번째로 좋은 곳인지 한 줄로 적는다("오늘 밤 별 보기 가장 좋은 곳", "내일 밤 별 보기 3번째로 좋은 곳"). 목록의 번호와 같은 순서이고, 이 장소의 다른 밤을 고르거나 목록에 없는 곳이면 적지 않는다. 좁은 화면에서는 그 아래에 그 밤 후보를 옆으로 넘기는 한 줄로 둔다. 번호는 목록과 같고, 누르면 목록의 줄을 누른 것과 같으며, 끝의 "모두 보기"는 아래 목록을 다 펼친다. 이 장소의 다른 밤을 골랐으면 그 줄 대신 "그 밤 후보 보기" 버튼을 두고, 누르면 후보 목록을 그 밤으로 맞춘다. 위의 날짜 줄은 그 장소의 일곱 밤이고 날짜를 눌러도 장소는 그대로다. 카드는 그 밤(볼 시간, 밤 띠, 점수와 조건)과 장소 소개 두 탭. 카드 아래에 북마크와 공유, 그 아래 명소의 후기 카드 |
| 후기 | 장소 화면의 후기 카드에서 열린다. 다녀온 밤이 늦은 후기부터 보여 주고, 아래의 "후기 남기기"로 후기 시트를 연다. 닉네임 아래에 다녀온 밤을 적고, 다녀온 밤보다 이틀 넘게 지나 올린 후기는 올린 날을 함께 적는다("2023년 8월 밤 · 11월 30일에 올림", 새벽 4시 기준의 밤으로 센다). 내 후기는 목록에서 바로 수정하고 삭제한다. 사진을 크게 보면 휴대폰은 좌우로 끌어, PC는 화살표와 ←, →로 넘긴다. 뒤로 가기로 닫힌다 |
| 후기 탭 | 전국에서 최근에 올라온 후기를 올라온 순서대로 보여 준다. 닉네임과 달, 다녀온 밤, 후기가 남은 곳, 글, 사진과 영상을 크게 놓는다. 곳을 누르면 명소는 장소 화면이, 위치를 공개한 자리는 지도의 그 자리가 열리고, 뒤로 가면 후기 탭의 그 자리로 돌아온다. 아래에 닿으면 다음 쪽을 받고, 탭을 다시 누르면 맨 위로 가서 새로 받는다. 뒤로 가면 그 전에 보던 탭으로 돌아간다 |
| 지도 | 광해(하늘 밝기), 구름, 일반 지도 레이어. 표식을 누르면 장소 화면이 열리고, 빈 곳을 누르면 그 자리의 하늘 밝기를 보고 내 장소로 저장할 수 있다. 그 카드와 명소 카드의 "더 어두운 곳 찾기"(실험)는 지도를 찾기 모드로 바꾼다. 다른 장소의 표식을 숨기고 차로 닿을 수 있는 더 어두운 곳만 가까운 순서로 보여 주며(찾는 범위는 30, 50, 100, 200km 가운데 고르고 처음은 100km), 고른 곳마다 카카오맵 로드뷰와 길찾기, 이번 주 보기를 연다. 닫거나 뒤로 가면 보던 카드로 돌아온다. 위의 검색창은 지명과 좌표(소수, 반구 글자, 도분초)를 받고, 비어 있으면 최근에 고른 곳을 보여 준다(이 브라우저에만 저장). 깔때기 버튼으로 명소를 하늘의 세 단계(국내 순위로 상위 20%, 20~40%, 그 밖)와 태그로 걸러 보고, 고른 것은 이 브라우저에 남는다 |
| 별 사진 찍기 | 머리의 사진기 버튼으로 여는 시트. 갤럭시와 아이폰을 골라 순서와 설정을 본다 |
| 처음 별 보러 간다면 | 사이트에 들어올 때마다 뜨는 시트. 추천은 참고용이라는 것과 가기 전에 확인할 것(최근 후기와 사진, 로드뷰로 주차장과 화장실, 겉옷, 돗자리), 관측지에서 지킬 것(미등으로 들어가기, 빨간 셀로판을 붙인 손전등, 적색 화면)을 그림과 함께 적는다. 같은 방문(탭)에서는 새로 고쳐도 한 번만 뜨고, "다시 보지 않기"를 고르면(`localStorage`의 `bb.firstGuide`) 설정의 "처음 별 보러 간다면"으로만 연다 |
| 설정 | 몇 시까지 볼 수 있는지, 얼마나 멀리 갈 수 있는지, 출발 위치, 고급 기준 |
| 추천 기준과 출처 | 기준값마다 근거와 상태(출처 있음, 정책, 추정, 출처 없음) |
| 명소 모음 | `/spots`. 열린 관측지를 시도별로 묶어 이름, 차를 대는 곳, 하늘 밝기 등급을 적고 명소 주소로 잇는다. 서버가 다 그리는 페이지이고, 설정 아래의 "지역별 명소"로 연다 |

장소와 밤은 주소로도 연다. `/s/{명소 ID}/{yyyy-MM-dd}`는 그 명소의 그 밤, `/at/{위도},{경도}/{yyyy-MM-dd}`는 그 자리의
그 밤이고, 날짜가 없으면 오늘 밤이다. 지난 밤이나 예보가 닿지 않는 밤이면 오늘 밤을, 없는 명소나 깨진 주소면 목록을 연다.
겨울 통제로 그 밤의 평가가 빠진 명소면 목록을 그 밤에 두고 길이 막혀 있다고 알린다.
명소 주소는 서버가 그 명소의 장소 화면을 HTML에 그려 보내고, 앱이 같은 화면을 이어받는다(아래 "검색").
화면 안에서 장소나 밤을 바꾸면 주소창도 그 장소와 밤으로 바뀌고(기록은 쌓지 않는다), 첫 화면은 `/`다. 장소 화면의 공유 버튼은 휴대폰의
공유 창을 열고, PC에서는 공유 창 없이 글과 주소를 함께 복사한다. 메신저에 붙이면 그 밤의 등급과 맑은 시간이 미리보기 카드로
보인다(`/og/...`가 그린다, 아래 "공유 카드").

1080px 이상에서는 왼쪽에 지도, 가운데에 장소, 오른쪽에 그 밤의 목록이 놓이고, 머리의 추천/후기 탭으로 오른쪽을
후기 탭으로 바꾼다. 그보다 좁으면 한 줄 화면에 아래의 추천/지도/후기 탭이 붙는다. 로그인은 보던 화면 위의 시트로 뜬다. `/login`, `/oauth/callback`은 이전 그대로다.

## 기술 스택

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS 4, shadcn/ui (로그인과 가이드 화면)
- MapLibre GL JS, 바탕 지도는 [OpenFreeMap](https://openfreemap.org/)
- zustand (인증 상태, 설정), axios (인증과 북마크 API)
- vitest (단위 테스트), Playwright (브라우저 점검)
- 패키지 관리자는 pnpm

## 시작하기

Node.js 20 이상과 pnpm이 필요하다.

```bash
pnpm install
```

`.env.local`에 백엔드 주소를 적는다. 키는 필요 없다.

```bash
# 로컬 백엔드 (기본값)
NEXT_PUBLIC_API_URL=http://localhost:8080
# 운영 백엔드로 볼 때
# NEXT_PUBLIC_API_URL=https://api.byeolbolil.com
```

```bash
pnpm dev          # http://localhost:3000
```

Vercel에서는 `vercel.json`이 `NEXT_PUBLIC_API_URL`을 운영 백엔드로 넣어 준다.

로그인 창에 보일 소셜 로그인은 `NEXT_PUBLIC_SOCIAL_PROVIDERS`로 고른다. 제공자의 앱이 개발 상태이면 등록한 계정만
로그인되므로, 누구나 로그인되는 것만 적는다(백엔드 이슈 #53). 빌드할 때 읽으므로 값을 바꾸면 다시 배포한다.

```bash
NEXT_PUBLIC_SOCIAL_PROVIDERS=kakao,google   # 적은 순서대로 보인다. 모르는 이름은 버린다
# 없으면 카카오, 네이버, 구글 셋 다 보이고, 비워 두면(NEXT_PUBLIC_SOCIAL_PROVIDERS=) 소셜 영역과 그 아래 고지를 숨긴다
```

검색 사이트의 소유 확인 값은 Vercel 프로젝트의 환경변수로 넣는다. 둘 다 없어도 되고, 없으면 그 `<meta>`를 내지 않는다.
빌드할 때 읽으므로 값을 바꾸면 다시 배포한다.

```bash
GOOGLE_SITE_VERIFICATION=...   # 구글 서치콘솔의 HTML 태그 방식 확인 값(content="..."의 값)
NAVER_SITE_VERIFICATION=...    # 네이버 서치어드바이저의 HTML 태그 방식 확인 값
```

## 명령

```bash
pnpm dev          # 개발 서버
pnpm build        # 빌드. 타입 검사를 함께 한다
pnpm start        # 빌드한 것을 실행. 서비스 워커는 여기서만 등록된다
pnpm test         # 단위 테스트 (vitest)
pnpm typecheck    # tsc --noEmit
pnpm lint:css     # 화면 CSS가 디자인 토큰만 쓰는지 검사 (stylelint)
pnpm lint:copy    # 화면 문구에 쓰지 않기로 한 말이 없는지 검사 (docs/DESIGN.md의 "문구")
pnpm walkthrough  # 브라우저로 화면 흐름을 따라가며 점검 (개발 서버가 떠 있어야 한다)
pnpm scenarios    # 쓰는 흐름을 따라 하며 화면끼리 어긋나지 않는지 점검 (개발 서버가 떠 있어야 한다)
pnpm crawl        # 검색 로봇처럼 HTML만 받아 robots.txt, 사이트맵, 명소 본문을 점검 (서버가 떠 있어야 한다)
```

`pnpm walkthrough`와 `pnpm scenarios`는 Playwright의 Chromium을 쓴다. 처음 한 번 `npx playwright install chromium`으로 받는다.
둘 다 `--base http://localhost:3000`으로 개발 서버의 주소를 바꿀 수 있다.
지도를 GPU 없이 그려서 한 번의 실행이 코어 여러 개를 쓰기 때문에, 한 PC에서는 한 번에 하나만 돈다. 다른 워크트리에서
먼저 시작한 실행이 있으면 끝날 때까지 기다렸다가 시작한다(`scripts/run-queue.mjs`, `BROWSER_TEST_QUEUE=off`로 끈다).

`pnpm walkthrough`는 모바일(390x844)과 PC(1440x900)에서 오늘 밤 추천, 후보 고르기, 밤 띠 훑기, 자세히 보기, 별 사진 찍기,
지도의 세 레이어와 표식, 설정 바꾸기, 추천 기준과 출처를 차례로 열어 `walkthrough-shots/`에 화면을 찍는다. 설정을 바꾼 뒤
요청 쿼리가 바뀌었는지, 지도 표식과 목록의 선택이 맞는지, 콘솔 오류가 없는지도 확인한다. 인증 API 호출은 브라우저 안에서 막는다.

`pnpm scenarios`는 여러 화면을 오가는 흐름을 따라 한다. 시트와 뒤로 가기, 장소 화면과 후보 목록과 지도가 같은 밤을
말하는지, 좁은 화면의 지도 탭, 좁은 화면의 장소 화면 맨 위 후보 줄로 다른 곳과 다른 밤의 후보로 가기, 지도를 꾹 눌러 고르기, 구름 시간 막대의 날짜 순서, 달빛 달력과 촬영 안내의 입구(가볼 만한 곳이 없는 밤 포함), 유성우 안내에서 그 밤이나 달력의 그 날짜로 가는 흐름,
닉네임 바꾸기와 소셜 첫 가입의 닉네임 시트, 이메일 가입의 닉네임 검사, 장소 화면의 후기 카드에서 후기 화면을 열어 관측 후기를
남기고 고치고 지우기(로그인과 회원, 관측 후기 API는 브라우저 안에서 흉내 낸다, `scripts/fake-reports.mjs`), 지난 밤을 날짜로
고르고 사진의 촬영 날짜로 밤을 채우기, 후기에 사진과 영상을 붙이고 촬영 정보와 장비 묶음을 고르고 시트 안에서 묶음을 만들고 고치기,
크게 보고 더 확대해 보기(두 번 누르기, 두 손가락, 휠, 확대한 동안 넘기지 않기)와 신고하기, 후기 탭에서 최근 후기를 내려 보고 사진을 크게 넘겨 보고 명소의 장소 화면에 다녀오기, 후기 화면에서 이 장소와 근처 후기를 나눠 보고 전국으로 바꾸고 위치 보기로 지도의 그 자리로 가기, 지도에서
고른 자리의 근처 후기를 열어 좌표 후기를 남기고 고치기(위치 공개, 사진의 촬영 위치로 옮기기, 하루 개수), 지도의 후기 레이어에서
묶음을 눌러 그 근처 후기를 열기, 내 장비 묶음 관리(사진 저장소도 브라우저 안에서 흉내 내고, 사진은 `scripts/fixtures/star-photo.jpg`,
영상은 그 자리에서 녹화한 MP4에 촬영 위치를 넣어 올린 파일에서 지워졌는지 본다),
명소에 올라온 사진이 장소 화면 맨 위와 목록 줄에 보이고 사진·후기 탭의 격자에서 큰 사진을 넘겨 보는 흐름(사진 요약을 받지 못한 때 포함),
지도에서 명소를 하늘 단계와 태그로 걸러 보고 새로 열어도 남는지(단계와 태그는 응답에 넣어 준다),
목록 줄의 국내 순위가 장소 카드의 하늘 칸과 같은 숫자인지, 카드의 이슬 주의 칸과 불빛 칸을 눌러 할 일 한 줄을 펼치고 접기,
지도 검색의 최근 기록(고르고 다시 열기, 하나씩과 모두 지우기)과 좌표 입력으로 그 자리 카드를 열기,
고른 자리와 명소의 카드에서 지도의 더 어두운 곳 찾기 모드를 켜서 찾은 곳만 보고, 줄과 표식으로 고르고, 찾는 범위를 바꿔 다시 찾고, 닫거나 뒤로 가서 보던 카드로 돌아오기(찾지 못했을 때 다시 찾기 포함),
겨울 통제로 길이 막힌 명소의 흐린 표식을 눌러 경고창 보기(올겨울 공지가 있는 곳과 없는 곳),
공유 주소로 들어와 장소 화면이 뜨고 뒤로 가면 사이트를 나가는지와 공유 버튼이 넘기는 주소(`?ref=share`가 붙는다)를 본다.
공유 주소로 들어와 장소 화면 열기, 다른 밤 고르기, 길찾기, 공유를 하면 그 이름을 한 번씩만 세고 새로 고쳐도 다시 세지 않는지도 본다.
명소 모음에서 명소를 눌러 그 명소의 오늘 밤 장소 화면이 뜨는지도 본다(명소 모음과 명소 페이지의 서버 쪽은 녹화본이 아니라
`NEXT_PUBLIC_API_URL`의 백엔드에 묻는다).
검색한 자리를 북마크한 뒤 같은 곳을 다시 검색하면 북마크됨으로 보이고 목록에 한 줄만 남는지, 백엔드가 409로 막으면 이미 북마크한 곳으로 다루는지도 본다.
좋은 밤 알림을 켜고 끄는 흐름(로그인 전, 북마크가 없을 때, 홈 화면에 추가하지 않은 아이폰 포함)도 본다. 알림 API와 브라우저의
서비스 워커, PushManager는 `scripts/fake-alerts.mjs`가 흉내 내고, 알림 권한은 창을 만들 때 미리 준다.
`--only 이름`(back, visitRef, usageEvents, share, shareFallback, nights, mapTab, candStrip, longPress, cloudTimes, moon, emptyNight, skyEvents, nickname, welcome, register, report, reportWelcome, reportPhoto, reportVideo, reportFlag, reviewCard, reportAnyNight, nearbyReviews, pointReport, reviewLayer, moonProfile, profileOpenSpot, placedProfile, reportGear, gearSets, alertsOnOff, alertsNeedLogin, alertsNoPlaces, alertsIphoneTab, shortNight, loadingSky, whyWindow, photoFirst, photoFirstEmpty, customBookmarkOnce, recentSearch, coordSearch, reviewFeed, darkerPlaces, mapFilter, rowRank, factTips, staleTokenFeed, photoZoom, placeReviewActions, adjacentReviewActions, feedPhotoFit, spotsIndex)으로 하나만 돌릴 수 있다.

둘 다 추천, 구름, 장소, 검색 API를 실제 백엔드에 묻지 않고 `scripts/fixtures/`의 녹화본으로 답하며, 브라우저 시계도 녹화한
시각에 맞춘다(`scripts/api-tape.mjs`). 실제 예보로 돌리면 가볼 만한 곳이 없는 밤에는 장소 화면이 뜨지 않아 그 위의 흐름을
하나도 따라 할 수 없고, 장마철에는 그런 밤이 몇 주씩 이어진다. 녹화본에 없는 요청을 화면이 부르면 실패로 끝나며, 그때는
가볼 만한 곳이 여럿인 밤에 `--record`를 붙여 실제 백엔드로 다시 녹화하고 녹화본을 함께 커밋한다. 백엔드의 응답 모양이
바뀌었을 때도 다시 녹화한다. 녹화본은 주소가 같은 요청만 알아보므로, 응답 모양이 바뀐 것은 스스로 알아채지 못한다.

`pnpm crawl --base http://localhost:3000`은 네이버 로봇(Yeti)의 이름으로 `/robots.txt`, `/sitemap.xml`, `/spots`와
사이트맵의 앞 10개 주소를 받아 200인지 보고, 명소 페이지 두 곳의 `<script>` 밖 글에 명소 이름과 그 밤의 등급이 있는지,
대표 주소가 있는지 본다. 운영 주소에도 쓸 수 있고(`--base https://www.byeolbolil.com`), `--spot 1,19`로 볼 명소를 고른다.

화면을 바꾸면 커밋하기 전에 `pnpm test`, `pnpm typecheck`, `pnpm lint:css`, `pnpm lint:copy`, `pnpm walkthrough`, `pnpm scenarios`를 모두 통과시킨다.
글자 크기, 간격, 모서리, 그림자, 색은 [`docs/DESIGN.md`](docs/DESIGN.md)의 토큰으로만 쓴다.
새 상호작용을 만들거나 화면 사이의 버그를 고치면, 그 흐름을 따라 하는 시나리오를 `scripts/scenarios.mjs`에 더한다.
고친 버그의 시나리오는 고치기 전의 코드에서 실패하는지 한 번 확인한다.

## 구조

```
app/
  layout.tsx, globals.css   글꼴(Noto Sans KR), 다크 단일 테마의 색
  page.tsx                  메인 화면
  s/[spotId]/[[...date]]/   명소와 밤을 여는 주소. 제목과 설명, 서버가 그리는 첫 장소 화면, 구조화 데이터
  at/[coords]/[[...date]]/  좌표와 밤을 여는 공유 주소(색인하지 않는다)
  spots/                    명소 모음
  robots.ts, sitemap.ts     검색 로봇에게 알리는 것
  og/                       공유 주소의 미리보기 카드(next/og). 페이지 주소 앞에 /og를 붙인 주소다
  manifest.ts               웹 앱 매니페스트
  login/, oauth/callback/   로그인 (이전 그대로)
components/
  tonight/                  메인 화면
    tonight-app.tsx         탭, 선택 상태, 설정과 추천을 잇는 곳
    tonight-view.tsx        오늘 밤 추천 (장소 카드, 순위가 붙은 후보 목록, 가볼 만한 곳이 없는 밤)
    hero-card.tsx           장소 하나의 밤 (사진, 추천 시간대, 짧은 설명)
    night-band.tsx          밤 시간 띠
    more-block.tsx, hour-strip.tsx                    자세히 보기
    settings-sheet.tsx, sources-sheet.tsx             설정, 추천 기준과 출처
    my-section.tsx, place-view.tsx, save-place-sheet.tsx   내 장소 묶음, 장소 화면, 저장
    map/                    MapLibre 지도와 레이어
    tonight.css             화면 스타일
  share/                    공유 주소의 페이지와 미리보기 카드
  spots/                    명소 모음
  auth/, ui/, header.tsx    인증 초기화, shadcn/ui, 로그인과 가이드 화면의 머리
  pwa/                      서비스 워커 등록
lib/
  tonight/                  밤 추천 API와 화면 로직
    api.ts, types.ts        API 클라이언트와 응답 타입
    wording.ts              등급, 밤 패턴, 주의 사항의 문구
    time.ts, hours.ts, place.ts, facts.ts   시각 표기, 시간 칸 고르기, 장소 표기, 카드 문구
    settings.ts             설정과 API 쿼리 사이의 변환
    sources.ts              추천 기준과 출처의 내용
    spot-page.ts            명소 페이지의 첫 장소 화면, 검색용 제목과 설명, 사이트맵, 명소 모음
    night-overlay.ts        광해 지도 자료의 위치와 지도 스타일
    *.test.ts               단위 테스트
  api/, store/              인증과 북마크 클라이언트, zustand 저장소 (이전 그대로)
  site.ts                   운영 주소와 검색 사이트 소유 확인 값
public/
  sky/                      하늘 사진
  map/                      광해 지도 그림(어두운 하늘, 도시 빛무리, 위성 불빛)
  icon.svg, favicon.ico     파비콘
  icons/, sw.js, offline.html   로고(워드마크)와 설치용 아이콘, 서비스 워커, 연결이 없을 때의 화면
scripts/
  render_light_layers.py    광해 지도 자료 만들기
  render-icons.mjs          로고와 아이콘 만들기 (워드마크, 파비콘, 설치용 아이콘)
  walkthrough.mjs           브라우저 점검
  scenarios.mjs             쓰는 흐름 시나리오 점검
  lint-copy.mjs             화면 문구 검사 (pnpm lint:copy)
  check-crawl.mjs           검색 로봇의 눈으로 받아 보는 점검 (pnpm crawl)
  api-tape.mjs, fixtures/   두 점검이 트는 백엔드 응답 녹화본
```

## API

밤 추천은 `GET /api/v1/recommendations/tonight`과 `GET /api/v1/recommendations/nights/{date}`를 쓴다.
요청과 응답은 백엔드 저장소의 `docs/MOBILE_DEVELOPER_GUIDE.md` 5.10에 있다.

- 이 두 API는 같은 출처의 `/api/...`로 부르고 `next.config.mjs`의 rewrite가 백엔드로 넘긴다. 백엔드 CORS가
  운영 도메인과 `localhost:3000`만 허용해서, 브라우저가 백엔드를 직접 부르면 Vercel 미리보기 주소에서 막힌다.
- 로그인, 회원, 북마크, 관측 후기(`lib/api/reports.ts`, 좌표 후기와 근처, 전국, 지도 레이어 포함), 후기 사진(`lib/api/media.ts`), 장비 묶음(`lib/api/gear.ts`)은
  `lib/api`의 axios 클라이언트가 백엔드를 직접 부른다. 사진과 영상의 바이트만은 업로드 주소로 저장소(R2)에 `fetch`로 바로 올린다.
- 들어온 링크의 출처(`?ref=`)와 화면에서 일어난 일(장소 화면 열기, 다른 밤 고르기, 길찾기, 공유, 북마크, 알림 켜기,
  다음 좋은 밤 안내 누르기, 로그인 창 열기, 가입)은 `POST /api/v1/visits`, `/events`로 탭마다 이름별로 한 번 센다
  (`lib/tonight/visit-ref.ts`, `lib/tonight/usage-events.ts`). 쿠키 없이 `keepalive`로 보내고 실패해도 화면에는 아무 일이 없다.
  공유 버튼이 넘기는 주소에는 `?ref=share`가 붙고, 들어온 주소의 `ref`는 화면 안에서 다른 장소나 밤으로 옮길 때 주소창에서 뗀다.
  시나리오와 점검의 녹화본은 이 두 요청을 백엔드에 보내지 않고 받았다고만 답한다.
- 등급, 밤 패턴, 주의 사항은 enum 이름으로 온다. 문구는 `lib/tonight/wording.ts`에서 붙인다.
- 설정은 쿼리로 옮겨 보낸다. 몇 시까지는 `preferBefore`, 얼마나 멀리는 `maxTravelMinutes`, 맑은 시간 기준은
  `minClearHours`다. 출발 위치는 소수 둘째 자리(약 1km)로 줄여서 `lat`, `lon`으로 보낸다.
- API가 주지 않는 값은 화면에 만들어 넣지 않는다. 예보의 출처와 생성 시각은 목록 아래와 자세히 보기에 적는다.

## 지도와 이미지

- 바탕 지도는 OpenFreeMap의 공개 스타일(`dark`, `liberty`)이다. 가입이나 키 없이 쓸 수 있고 출처 표기가 필요하다.
  MapLibre가 지도 오른쪽 아래에 "OpenFreeMap © OpenMapTiles Data from OpenStreetMap"을 적는다.
- 광해 지도는 스팟을 찾는 데 쓰도록 두 가지를 겹친다. 하늘 밝기(백엔드의 `skyglow_korea.bin.gz`, 밤 추천이 장소마다
  읽는 값)로는 어느 지역의 하늘이 어두운지를, 위성 불빛(VIIRS 2024)으로는 그 둘레에 마을이나 도로 불빛이 있는지를 본다.
  하늘 밝기는 양 끝만 칠한다. 어두운 곳은 푸르게(5배 아래, 어두울수록 진하게), 은하수가 안 보이는 10배 이상은 빛무리로.
  숫자는 지도에 적지 않고, 지도를 누르면 고른 자리 카드에 나온다. 푸른빛은 바다 레이어 아래에 깔아 땅에만 보인다.
  자료를 다시 만들려면 다음을 실행한다. `rasterio`가 필요하다. 출력된 범위가 `lib/tonight/night-overlay.ts`와
  다르면 그 좌표도 바꾼다.

  ```bash
  python scripts/render_light_layers.py <백엔드 저장소>/src/main/resources/skyglow/skyglow_korea.bin.gz <vnl2024_korea.tif> public/map
  ```

  `vnl2024_korea.tif`는 백엔드 저장소의 `scripts/lightpollution/crop_radiance.py`가 위성 원본에서 잘라 만든다.

- 구름 레이어는 구름의 모양을 그리지 않는다. 고른 시각에 각 장소의 예보 구름량으로 표식을 칠한다.
- 하늘 사진은 재사용이 허락된 자료만 내려받아 쓴다. 작가와 라이선스는 사진 위와 "추천 기준과 출처"에 적는다.

  | 파일 | 출처 | 라이선스 |
  |---|---|---|
  | `sky-clear.jpg` | ["밤하늘의 은하수"](https://commons.wikimedia.org/wiki/File:%EB%B0%A4%ED%95%98%EB%8A%98%EC%9D%98_%EC%9D%80%ED%95%98%EC%88%98.jpg), 이원웅(INSOLMAE) | CC BY-SA 3.0 |
  | `sky-moon.jpg` | ["덕유산의 밤"](https://commons.wikimedia.org/wiki/File:%EB%8D%95%EC%9C%A0%EC%82%B0%EC%9D%98_%EB%B0%A4.jpg), Mg shin | CC BY-SA 3.0 |
  | `sky-cloudy.jpg` | ["Night Clouds"](https://commons.wikimedia.org/wiki/File:Night_Clouds_(11424694453).jpg), Bureau of Land Management Oregon and Washington | 퍼블릭 도메인 |

## 공유 카드

공유 주소의 미리보기 카드(1200×630)는 `app/og/`의 라우트 핸들러가 `next/og`로 그린다. 장소 이름, 날짜와 요일, 등급,
추천 시간대, 달 모양, 예보를 받은 시각을 담는다. 서버가 백엔드의 `/week`(명소는 `spotId`, 좌표는 `lat`, `lon`)를 불러
만들고, 카드와 페이지 제목은 한 시간 동안 다시 만들지 않는다. 메신저는 한 번 받은 미리보기를 한동안 그대로 쓰므로 카드에
예보 시각을 적는다. 예보를 받지 못했으면 장소 이름과 날짜만 그리고, 그 카드는 캐시하지 않는다(글꼴을 받지 못한 카드도 같다).

- 카드는 기본 기준(맑은 시간 3시간, 새벽 2시 전)으로 매긴다. 보낸 사람이 고급 기준을 바꿨다면 그가 본 등급과 다를 수
  있다. 주소를 누구에게나 같게 두려는 선택이다(백엔드 `docs/decisions.md` 2026-11-29).

- 한글 글꼴은 Google Fonts에 카드에 쓰는 글자만 담은 Noto Sans KR을 달라고 해서(`text=`) 받는다. Satori는 woff2를 읽지
  못하고, 글꼴 파일을 저장소에 두면 한 벌에 수 MB다. 받지 못하면 한글이 빈칸으로 나온다.
- 카드 PNG는 150KB 안팎이다. 카카오톡의 미리보기 이미지 제한(5MB)과 거리가 멀다.
- `opengraph-image` 파일 규칙을 쓰지 않은 것은 선택적 캐치올(`[[...date]]`) 안에 둘 수 없고, 날짜 있는 경로와 없는 경로를
  나눠 두면 개발 서버(Next 16.0.10, Turbopack)가 그 페이지를 닫을 때 메모리를 다 쓰고 죽었기 때문이다.
- 카드 주소는 `metadataBase`(운영 주소 `https://www.byeolbolil.com`)가 앞에 붙는다. 서비스 워커는 페이지와 `/og` 그림을
  캐시하지 않는다.

### 기본 미리보기

장소가 아닌 주소(첫 화면 등)는 `public/og-default.png`(1200×630, 밤하늘 위의 워드마크와 한 줄 문구)를 쓴다. `app/layout.tsx`가
`metadataBase`, Open Graph, 트위터 카드(`summary_large_image`)를 정하고, 그림은 `node scripts/render-og.mjs`로 다시 만든다.
카카오톡이 가운데를 잘라 쓰므로 글자는 가운데 630px 안에 있다. 문구 글꼴은 Noto Sans KR(SIL OFL 1.1)이고, 워드마크는 도형이라
글꼴이 필요 없다.

## 검색

네이버 로봇(Yeti)은 스크립트를 거의 돌리지 않으므로 검색에 걸려야 할 내용은 서버가 HTML에 그려 보낸다. 이슈 #49와
백엔드 `docs/decisions.md` 2026-12-15에 있다.

- 명소 주소(`/s/{명소 ID}`)가 검색에 걸리는 페이지다. 서버가 그 명소의 이번 주(`/week?spotId=`, 한 시간 캐시)와
  명소 목록(`/spots`, 하루 캐시)을 받아 처음 열 밤의 장소 화면을 그린다. 이름과 지역, 그 밤의 등급과 추천 시간, 하늘 밝기가
  보이고, 소개와 가는 법은 "장소" 탭에 숨겨 둔 채로 HTML에 있다(탭을 누르면 보이는 같은 글이다). 로봇에게만 보이는 글은 없다.
- 브라우저의 앱은 주소의 장소를 여는 동안 이 장소 화면을 그대로 두고, 같은 밤의 추천을 받으면 같은 키의 장소 화면이
  이어받는다. 다시 그려지지 않고 값만 바뀐다. 서버는 기본 기준으로 매기므로 기준을 바꾼 사람의 등급은 이어받은 뒤에 바뀐다.
  겨울 통제로 그 밤의 평가가 없는 명소는 앱이 장소 화면을 열지 않으므로 서버도 그리지 않는다.
- 날짜 없는 명소 주소의 제목은 "{명소} 별 보기: 오늘 밤 날씨와 추천 시간 | 별볼일"이고, 설명은 지역과 차를 대는 곳,
  오늘 밤의 등급과 맑은 시간, 하늘 밝기, 명소 소개로 만든다. 날짜가 붙은 주소의 제목과 미리보기 카드는 공유 카드 그대로다.
- 대표 주소(canonical)는 날짜가 붙은 명소 주소도 날짜 없는 주소다. 좌표 주소(`/at/...`)는 색인하지 않고, 첫 화면은 `/`다.
- 명소 페이지에 schema.org `Place`(이름, 좌표, 주소, 소개, 페이지 주소)를 싣는다. 받은 값만 넣는다.
- `robots.txt`는 `/og/`, `/oauth/`, `/login`, `/at/`를 막는다. `/api/`는 막지 않는다. 구글은 페이지를 그려 보고 색인하는데,
  앱이 부르는 `/api/...`를 막으면 장소 화면 대신 오류 화면을 읽는다.
- 사이트맵은 첫 화면, 명소 모음, 열린 관측지마다의 명소 주소다. 명소 목록은 하루 캐시이고 사이트맵은 요청마다 만든다.
  백엔드에 닿지 못하면 앞의 두 주소만 싣는다.
- 사이트맵, 명소 모음, 명소와 좌표 주소는 페이지째 캐시하지 않고(`dynamic = "force-dynamic"`) 백엔드 응답만 데이터 캐시에
  둔다. 데이터 캐시는 성공한 응답만 담으므로 백엔드가 멈춘 동안의 요청은 그 요청만 비고, 다음 요청은 다시 묻는다. 한 시간씩
  다시 만들게 두었을 때 백엔드가 다시 뜨는 동안 빌드한 빈 사이트맵과 빈 명소 모음이 배포 뒤에도 나갔다.
  `lib/tonight/route-cache.test.ts`가 이 설정을 지킨다.

## 설치형 웹 앱 (PWA)

매니페스트와 아이콘, 서비스 워커가 있어서 홈 화면에 설치할 수 있다. 서비스 워커(`public/sw.js`)의 캐시 정책은 다음과 같다.

- `/api` 응답과 페이지 HTML은 캐시하지 않는다. 예보는 시간이 지나면 틀린 정보가 되기 때문이다.
- 연결이 끊기면 지난 추천 대신 연결이 없다는 화면(`offline.html`)을 보여준다.
- 주소에 해시가 들어 있는 빌드 산출물(`/_next/static/`)은 캐시에서 먼저 답한다.
- 사진, 광해 지도 이미지, 아이콘은 캐시로 먼저 답하고 뒤에서 새로 받아 둔다.

개발 서버에서는 서비스 워커를 등록하지 않는다. 다만 좋은 밤 알림을 켜면 구독하려고 그 자리에서 등록하므로, 서비스 워커는
`localhost`에서 아무것도 캐시하지 않는다.

서비스 워커는 좋은 밤 알림(백엔드 저장소 `docs/API.md` "좋은 밤 알림")도 받는다. `push`에서 본문의 `title`, `body`를 띄우고
`tag`로 같은 밤의 앞선 알림을 대신한다. 알림을 누르면(`notificationclick`) 이미 열린 창을 본문의 `url`로 옮기고, 열린 창이
없으면 새 창으로 연다. 아이폰과 아이패드는 홈 화면에 추가해 연 앱에서만 받는다(iOS 16.4부터).
