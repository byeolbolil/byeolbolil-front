/**
 * 별 보기 안내의 글. 앱 안의 두 시트("처음 별 보러 간다면", "별 사진 찍기")와 `/guide` 아래 페이지가 이 파일의 글을 함께 쓴다.
 * 시트의 문구를 고치면 페이지도 같이 바뀐다. 페이지는 시트보다 길게 풀어 쓰지만 시트와 다른 말을 하지 않는다.
 *
 * 숫자는 새로 정하지 않는다. 모두 앱에 이미 있는 글이나 백엔드 저장소의 `docs/SCORING.md`에서 왔다.
 * - 구름 30%, 20%, 맑은 시간 3시간과 2시간, 새벽 2시, 달 25%와 반달 약 9%, 태양 고도 12°와 18°, 하늘 밝기 10배,
 *   습도 80%, 예보 오차 73%에서 58%: `lib/tonight/sources.ts`("추천 기준과 출처")와 SCORING.md의 같은 항목
 * - 눈이 어둠에 익는 5~8분과 40분: 같은 파일의 "눈이 어둠에 익는 시간"(Kalloniatis & Luu, Webvision)
 * - 촬영 설정(ISO, 셔터, 색온도, 노출, 타이머): 별 사진 찍기 시트에 있던 값. 시트는 예전 촬영 가이드 페이지에서 옮겼다.
 *   셔터를 20초까지로 둔 것과 ISO를 높이면 주변 불빛이 크게 번진다는 설명은 직접 찍어 본 경험이고, 문헌에서 온 값이 아니다
 *   뒤에 찾아보니 삼성 카메라 개발팀도 넓은 렌즈(W)의 셔터로 20초를, ISO는 800에서 시작하라고 권한다(아래 2022년 글)
 * - 갤럭시 안내(`galaxy`)의 값은 2026-12-16에 확인했다.
 *   - 20초짜리 12장이 4분, 별에 맞춘 겹치기와 하늘과 땅의 분리, 맨눈으로 별이 열 개 이상: 삼성 CamCyclopedia "Astrophotography"
 *     (community.samsung.com/in, r2_13150695). 처음 나왔을 때의 글은 삼성 멤버스 2022-10-26 "Expert RAW 특별한 촬영 기법 2탄"(r1_19280465)
 *   - 플래시 약 3초, 밝기에 따라 달라지는 촬영 시간, 멀면 사람을 못 알아봄, 중간에 멈춰도 저장: CamCyclopedia "Astro Portrait"(r2_16745736)
 *   - 12M에서만 되는 것, 실험실과 천체 가이드, JPEG와 RAW: 삼성 멤버스 "손쉬운 해결 방법" 2024-07-18(r1_28210550)
 *   - 3분, 6분, 12분: 공식 값이 아니라 삼성 멤버스 후기 둘(r1_28460315, r1_38581419). 밝은 방의 길게 3분은 직접 해 본 값
 *   - 야간 300x와 별 궤적, 1시간이 12초: 갤럭시 S26 사용 설명서와 삼성전자 뉴스룸 2023-12-22(S23 울트라 하이퍼랩스)
 * - 아이폰 안내(`iphone`)의 값은 2026-12-16에 애플 글에서 확인했다. 글마다 주소는 `SOURCES`에 있다.
 *   - 야간 모드 기종, 최대, 타임랩스와 인물 사진, 플래시와 Live Photo를 켜면 꺼지는 것: 지원 문서 102519(한국어판 2026-04-20)
 *   - 타이머 3초, 5초, 10초와 카메라 모드를 쓸어올려 여는 도구: iOS 27용 사용 설명서 "카메라 도구"
 *   - 삼각대에 세우면 촬영 시간이 길어지는 것: 애플 뉴스룸 2020-01-08. 애플은 몇 초까지인지 적지 않는다. 30초는 사진을 찍은 사람의 설명이다
 *   - ProRAW를 야간 모드로 찍으면 12MP로 저장되는 것: 지원 문서 119916
 * - 되는 기종은 제조사가 적은 것만 옮기고 출처를 페이지에 잇는다. 규칙은 `docs/DESIGN.md`의 "휴대폰 기종과 출처"에 있다
 * - 달빛 달력의 6주: 달빛 달력 시트(백엔드 `/moon`이 여섯 주를 준다)
 * - AI 안내(`ai`)의 연결 순서는 2026-12-20에 Claude와 ChatGPT(무료 계정 포함)에서 직접 따라 해 보고 적었다. 메뉴 이름은 그날의 화면이다.
 *   주소와 방식(Streamable HTTP, 인증 없음)은 백엔드의 MCP 서버(`/mcp`)와 같다. 숫자는 쓰지 않았다
 * 바깥에서 새로 찾아 넣은 숫자는 없다. 근거가 없는 숫자(기온, 밤길 시간 같은)는 숫자 없이 적었다.
 */

/** 시트와 페이지가 함께 쓰는 한 줄 안내. `id`는 시트가 그림을 고르는 이름이다 */
export interface GuideTip {
  id: string
  title: string
  body: string
}

// ---------------------------------------------------------------------------------------------------------------------
// 처음 별 보러 간다면 (시트와 /guide/first-night)

export const FIRST_NIGHT_BEFORE: readonly GuideTip[] = [
  {
    id: "reference",
    title: "추천은 참고만 하세요",
    body: "예보가 빗나가는 날도 있고, 명소 정보가 지금 현장과 다를 수도 있어요.",
  },
  {
    id: "reviews",
    title: "최근 후기와 사진을 꼭 찾아보세요",
    body: "블로그나 카페에서 최근 글을 몇 개 보고 가세요. 그사이 가로등이 생겼거나 출입이 막힌 곳도 있어요.",
  },
  {
    id: "roadview",
    title: "로드뷰로 주차장과 화장실을 확인하세요",
    body: "밤에 가면 입구 찾기도 어려워요. 차 댈 곳과 화장실, 들어가는 길을 미리 봐 두면 편해요.",
  },
  {
    id: "layers",
    title: "옷은 한 겹 더 챙기세요",
    body: "산 위는 여름밤에도 쌀쌀해요. 가만히 앉아 있으면 생각보다 금방 추워져요.",
  },
  {
    id: "mat",
    title: "돗자리나 캠핑 의자가 있으면 좋아요",
    body: "서서 올려다보면 목이 금방 아파요. 누워서 보는 게 제일 편해요.",
  },
]

export const FIRST_NIGHT_THERE: readonly GuideTip[] = [
  {
    id: "car",
    title: "주차장에는 미등만 켜고 천천히 들어가세요",
    body: "전조등 불빛 한 번에 옆 사람이 찍던 사진이 날아가요. 오는 길에는 당연히 켜고, 관측지에 다 와서만 줄이면 돼요. 주차하면 시동과 실내등도 꺼 주세요.",
  },
  {
    id: "torch",
    title: "손전등에는 빨간 셀로판을 붙이세요",
    body: "흰 불빛을 보면 한동안 별이 안 보여요. 빨간빛은 덜해요. 그래도 발밑만 비추고 사람 쪽으로는 들지 마세요.",
  },
  {
    id: "eyes",
    title: "눈이 어둠에 익을 때까지 기다리세요",
    body: "처음엔 별이 몇 개 안 보여도, 불빛을 안 보고 있으면 점점 많이 보여요. 휴대폰을 한 번 보면 다시 기다려야 해요.",
  },
  {
    id: "quiet",
    title: "쓰레기는 되가져가고 조용히 있다 오세요",
    body: "근처에 사는 분들이 있어요. 민원이 쌓이면 출입이 막히기도 해요.",
  },
]

/** 휴대폰 밝기. 시트는 이 뒤에 적색 화면 버튼을 붙인다 */
export const PHONE_SCREEN_TIP: GuideTip = {
  id: "phone",
  title: "휴대폰 밝기는 최대한 낮추세요",
  body: "화면 불빛도 옆 사람에게는 눈부셔요.",
}

function tip(list: readonly GuideTip[], id: string): GuideTip {
  const found = list.find((item) => item.id === id)
  if (!found) throw new Error(`안내 ${id}가 없다`)
  return found
}

// ---------------------------------------------------------------------------------------------------------------------
// 별 사진 찍기 (시트와 /guide/phone-photo)

export type Phone = "galaxy" | "iphone"

export interface PhonePhotoGuide {
  label: string
  steps: readonly string[]
  /** 설정 표 위의 한 줄. 표가 무엇의 값인지 적는다 */
  intro?: string
  settings: ReadonlyArray<readonly [string, string]>
  note: string
}

/** 휴대폰마다 다른 설정. 값은 예전 촬영 가이드 페이지에서 옮겼다 */
export const PHOTO_PHONES: Readonly<Record<Phone, PhonePhotoGuide>> = {
  galaxy: {
    label: "갤럭시",
    steps: ["카메라 앱의 더보기에서 Expert RAW를 열어요", "위쪽의 별자리 아이콘을 눌러 천체 사진을 켜요", "삼각대에 세우고 찍어요. 몇 분 동안 여러 장을 찍어 합쳐요"],
    intro: "천체 사진은 ISO와 셔터를 휴대폰이 알아서 정해요. 이 기능이 없는 기종은 프로 모드에서 아래 값으로 찍어요.",
    settings: [
      ["ISO", "800 ~ 3200"],
      ["셔터", "10 ~ 20초"],
      ["초점", "수동, 무한대(∞)"],
      ["화이트밸런스", "3800 ~ 4500K"],
      ["파일", "RAW"],
    ],
    note: "주변 불빛이 너무 크게 찍히면 ISO를 낮추고, 셔터는 20초를 넘기지 않아요. 더 길면 별이 움직인 궤적까지 찍혀요.",
  },
  iphone: {
    label: "아이폰",
    steps: ["어두운 곳에서 카메라를 켜면 야간 모드가 저절로 켜져요", "야간 모드의 노출을 최대로 골라요", "삼각대에 세우고 찍어요. 손으로 들 때보다 더 오래 빛을 모아요"],
    settings: [
      ["노출", "최대 (삼각대)"],
      ["앱", "Halide, ProCamera, NightCap"],
      ["앱 설정", "ISO 1600 ~ 3200, 15 ~ 20초, 초점 무한대, RAW"],
    ],
    note: "기본 카메라로도 충분히 찍혀요. 더 다듬고 싶을 때 앱을 써요.",
  },
}

export const PHOTO_BRING: readonly string[] = [
  "삼각대. 없으면 바닥에 휴대폰을 세워 둬도 돼요",
  "2~10초 타이머. 누를 때 휴대폰이 흔들려요",
  "케이스나 스트랩이 렌즈를 가리지 않는지 봐요. 가리면 사진 가장자리가 어두워져요",
]

export const PHOTO_AFTER =
  "Lightroom이나 Snapseed에서 노출과 대비를 조금 올리고, 밝은 곳은 낮추고 어두운 곳은 올려요. 노이즈 감소는 약하게, 색온도는 조금 차갑게 하면 하늘이 맑아 보여요."

export const PHOTO_MISTAKES: readonly string[] = [
  "자동 초점에 맡기기. 별에는 초점이 잘 안 잡혀요",
  "렌즈의 손자국과 김. 찍기 전에 한 번 닦아요",
  "달이 밝은 밤. 은하수는 달 없는 밤에 찍어요",
]

// ---------------------------------------------------------------------------------------------------------------------
// 페이지

/**
 * 페이지의 그림 이름. 사진은 `photo-`로 시작하고 `lib/guides/photos.ts`에 출처가 있다. 나머지는 `components/guide/figures.tsx`가
 * 그리는 그림이다. 그림은 낯선 말을 보여 주는 데 먼저 쓴다(구름 30%, 해의 고도, 광해 지도, 밤 띠, 촬영 설정 같은)
 */
export type GuideFigureId =
  | "photo-stargazer"
  | "photo-country-city"
  | "photo-light-map"
  | "photo-taegisan"
  | "photo-phone"
  | "cloud-amounts"
  | "clear-run"
  | "moon-month"
  | "half-moon"
  | "moon-pair"
  | "horizons"
  | "twilight"
  | "packing"
  | "dew"
  | "dark-adapt"
  | "red-light"
  | "red-screen"
  | "parking"
  | "grade-nights"
  | "sky-classes"
  | "forecast-week"
  | "milky-way-height"
  | "camera-gear"
  | "galaxy-steps"
  | "iphone-steps"
  | "setting-effects"
  | "edit-before-after"
  | "camera-mistakes"
  | "photo-galaxy-astro"
  | "photo-galaxy-portrait"
  | "photo-galaxy-trails"
  | "galaxy-modes"
  | "galaxy-topbar"
  | "stacking"
  | "capture-time"
  | "portrait-steps"
  | "trail-time"
  | "photo-iphone-milky-way"
  | "photo-iphone-cottage"
  | "photo-iphone-maine"
  | "iphone-modes"
  | "iphone-hold"
  | "iphone-silhouette"
  | "iphone-timelapse"
  | "iphone-tools"
  | "iphone-cross"
  | "checks"
  | "ai-chat"
  | "ai-questions"
  | "ai-address"
  | "ai-claude"
  | "ai-chatgpt"
  | "ai-tools"
  | "ai-limits"

/** 그림 하나. `alt`는 화면 읽기 프로그램이 읽는 설명이고 `caption`은 그림 아래 한두 줄이다 */
export interface GuideFigure {
  id: GuideFigureId
  alt: string
  caption: string
}

/**
 * 글 한 덩이. 문단, 점 목록, 순서 목록, 제목과 설명이 붙은 안내 목록, 이름과 값의 표, 글 사이의 그림, 복사할 한 줄.
 * 복사할 한 줄(`copy`)은 주소나 명령처럼 그대로 옮겨 적을 글이다. `label`은 복사 단추의 이름이다
 */
export type GuideBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: readonly string[] }
  | { kind: "steps"; items: readonly string[] }
  | { kind: "tips"; items: readonly GuideTip[] }
  | { kind: "table"; rows: ReadonlyArray<readonly [string, string]> }
  | { kind: "note"; text: string }
  | { kind: "figure"; figure: GuideFigure }
  | { kind: "copy"; text: string; label: string }

/** 절 끝에서 그 물음에 답하는 곳으로 가는 줄. 앱의 화면이나 다른 둘러보기 페이지다 */
export interface GuideLink {
  href: string
  label: string
  sub: string
}

/**
 * 바깥의 출처. 휴대폰 기종과 기능처럼 우리가 확정할 수 없는 말은 누가 언제 적은 것인지 페이지에 링크로 보여 준다.
 * `official`은 휴대폰을 만든 회사의 글이고, 아니면 쓴 사람의 후기나 앱을 만든 곳의 글이다
 */
export interface GuideSource {
  label: string
  href: string
  official: boolean
}

export interface GuideSection {
  id: string
  heading: string
  /** 절 머리의 그림. 글을 읽지 않고 내려도 그림과 제목, 설명 한 줄로 요점이 읽히게 한다 */
  figure: GuideFigure
  blocks: readonly GuideBlock[]
  links?: readonly GuideLink[]
  sources?: readonly GuideSource[]
}

export interface Guide {
  slug: string
  /** `<title>`. 검색 결과에 나가는 제목이다 */
  title: string
  description: string
  h1: string
  /** 첫 문단 */
  lead: string
  /** 안내 모음의 줄에 쓰는 한 줄 */
  summary: string
  /** 제목 아래의 큰 그림. 안내 모음의 칸에도 쓴다 */
  hero: GuideFigure
  /** 제목 아래에 확인할 네 가지(구름, 달, 장소, 시간)를 절로 가는 링크로 둔다 */
  checks?: boolean
  /** 이 안내의 출처를 마지막으로 열어 본 날. 없으면 `SOURCES_CHECKED`다 */
  sourcesChecked?: string
  sections: readonly GuideSection[]
}

/** 확인할 네 가지. 처음 가는 날 안내의 머리와 별 사진 안내의 마지막 절이 쓴다. `section`은 처음 가는 날 안내의 절이다 */
export const GUIDE_CHECKS: ReadonlyArray<{ id: "cloud" | "moon" | "place" | "time"; label: string; sub: string; section: string }> = [
  { id: "cloud", label: "구름", sub: "밤 시간마다 몇 %인지", section: "clouds" },
  { id: "moon", label: "달", sub: "달 없는 시간이 언제인지", section: "moon" },
  { id: "place", label: "장소", sub: "불빛에서 먼 곳인지", section: "dark-place" },
  { id: "time", label: "시간", sub: "해가 충분히 졌는지", section: "dark-hours" },
]

/** 촬영 설정 표의 이름 옆에 붙이는 풀이. 페이지에만 쓰고 시트에는 없다 */
export const PHOTO_SETTING_GLOSS: Readonly<Record<string, string>> = {
  ISO: "빛을 얼마나 예민하게 받을지예요. 높이면 별이 많이 찍히지만 주변 불빛도 아주 크게 번져요. 낮추면 불빛은 작아지고 별도 덜 찍혀요",
  셔터: "빛을 받는 시간이에요. 길수록 별이 많이 찍혀요. 20초까지가 알맞고, 더 길면 별이 움직인 궤적까지 찍혀요",
  초점: "선명하게 맞출 거리예요. 무한대는 아주 먼 곳이에요",
  화이트밸런스: "사진의 색 기준이에요. 값이 낮을수록 푸르게 찍혀요",
  파일: "RAW는 보정하기 좋게 손대지 않은 원본이에요",
  노출: "빛을 받는 시간이에요. 길수록 밝게 찍혀요",
  앱: "설정을 직접 정할 수 있는 카메라 앱이에요",
}

export const SITE_NAME = "별볼일"
export const GUIDE_INDEX_PATH = "/guide"

// 두 안내가 함께 쓰는 그림. 한 페이지에는 같은 그림을 두 번 두지 않는다
const CLOUD_AMOUNTS: GuideFigure = {
  id: "cloud-amounts",
  alt: "같은 밤하늘 세 장. 구름이 거의 없는 하늘, 구름이 조금 낀 하늘, 구름이 하늘 대부분을 덮어 별이 거의 안 보이는 하늘",
  caption: "구름 몇 %는 하늘을 구름이 얼마나 덮었는지예요. 하늘의 30% 이하만 덮은 시간까지 맑은 시간으로 쳐요.",
}
const CLEAR_RUN: GuideFigure = {
  id: "clear-run",
  alt: "한 시간씩 나눈 밤의 구름 막대. 구름이 30% 선 아래로 내려간 칸이 초저녁부터 이어져 맑은 시간으로 묶여 있어요",
  caption: "칸 하나가 한 시간이에요. 구름 막대가 30% 선 아래인 칸이 맑은 시간이고, 이런 칸이 길게 이어질수록 별 보기 좋은 밤이에요.",
}
const TWILIGHT: GuideFigure = {
  id: "twilight",
  alt: "해 진 뒤 하늘이 어두워지는 순서. 해가 지평선 아래 12°에 이르면 밝은 별과 별자리가, 18°에 이르면 은하수가 보여요",
  caption: "12°와 18°는 해가 지평선 아래로 내려간 각도예요. 해가 져도 한동안은 남은 햇빛이 하늘을 밝혀요.",
}
const HALF_MOON: GuideFigure = {
  id: "half-moon",
  alt: "반달과 보름달. 반달 주변의 빛은 보름달보다 훨씬 작고 옅어요",
  caption: "반달은 빛나는 면이 절반이지만 밝기는 보름달의 약 9%예요.",
}
const LIGHT_MAP: GuideFigure = {
  id: "photo-light-map",
  alt: "한국의 밤 불빛 지도. 수도권과 큰 도시는 밝게 빛나고, 강원과 경북 산간에는 푸르게 칠한 어두운 곳이 넓어요",
  caption: "별볼일 광해 지도와 같은 자료로 그린 그림이에요. 위성이 본 불빛은 밝게, 하늘이 어두운 곳은 푸르게 칠했어요.",
}
const CHECKS: GuideFigure = {
  id: "checks",
  alt: "확인할 네 가지. 구름, 달, 장소, 시간",
  caption: "사진을 찍을 때도 맨눈으로 볼 때와 같은 네 가지를 확인해요.",
}

/** 출처를 마지막으로 열어 본 날. 출처를 다시 확인하면 함께 고친다 */
export const SOURCES_CHECKED = "2026년 12월 16일"

const SOURCES = {
  expertRaw: { label: "삼성 카메라 개발팀, Expert RAW (2026년 2월 기준)", href: "https://community.samsung.com/kr/conversations/camcyclopedia/expert-raw/r1_19975876", official: true },
  expertRawHelp: { label: "삼성 멤버스 손쉬운 해결 방법, Expert RAW (2024년 7월)", href: "https://community.samsung.com/kr/conversations/x/expert-raw/r1_28210550", official: true },
  astro: { label: "삼성 카메라 개발팀, 천체 사진 (영어)", href: "https://community.samsung.com/in/conversations/camcyclopedia/Astrophotography/r2_13150695", official: true },
  astroPortrait: { label: "삼성 카메라 개발팀, 천체 인물 사진 (영어)", href: "https://community.samsung.com/in/conversations/camcyclopedia/Astro-Portrait/r2_16745736", official: true },
  hyperlapse: { label: "삼성 카메라 개발팀, 하이퍼랩스 (2023년)", href: "https://community.samsung.com/kr/conversations/camcyclopedia/%ED%95%98%EC%9D%B4%ED%8D%BC%EB%9E%A9%EC%8A%A4/r1_21235728", official: true },
  hyperlapseNews: {
    label: "삼성전자 뉴스룸, 갤럭시 S23 울트라 하이퍼랩스 (2023년 12월)",
    href: "https://news.samsung.com/kr/%EB%B3%84%EC%9D%98-%ED%9D%94%EC%A0%81%EA%B9%8C%EC%A7%80-%EB%8B%B4%EB%8A%94%EB%8B%A4-%EA%B0%A4%EB%9F%AD%EC%8B%9C-s23-%EC%9A%B8%ED%8A%B8%EB%9D%BC-%ED%95%98%EC%9D%B4%ED%8D%BC",
    official: true,
  },
  astroReview1: { label: "삼성 멤버스 사용자 후기, 천체 인물 사진", href: "https://community.samsung.com/kr/conversations/x/x/r1_28460315", official: false },
  astroReview2: { label: "삼성 멤버스 사용자 후기, 굴업도 천체 사진", href: "https://community.samsung.com/kr/conversations/x/x/r1_38581419", official: false },
  nightMode: { label: "애플 지원, iPhone에서 야간 모드 사용하기 (2026년 4월)", href: "https://support.apple.com/ko-kr/102519", official: true },
  nightGuide: { label: "iPhone 사용 설명서, 야간 모드 사진 찍기", href: "https://support.apple.com/ko-kr/guide/iphone/iph1a3c5b4c3/ios", official: true },
  nightModels: { label: "iPhone 사용 설명서, 야간 모드를 지원하는 모델", href: "https://support.apple.com/ko-kr/guide/iphone/aside/iph673745552/ios", official: true },
  nightSelfieModels: { label: "iPhone 사용 설명서, 셀피와 타임랩스에서 야간 모드를 지원하는 모델", href: "https://support.apple.com/ko-kr/guide/iphone/aside/iphda55605fe/ios", official: true },
  nightPortraitModels: { label: "iPhone 사용 설명서, 인물 사진 모드에서 야간 모드를 지원하는 모델", href: "https://support.apple.com/ko-kr/guide/iphone/aside/iphbaefb01b6/ios", official: true },
  cameraTools: { label: "iPhone 사용 설명서, 카메라 도구 사용하기", href: "https://support.apple.com/ko-kr/guide/iphone/iph3dc593597/ios", official: true },
  proTools: { label: "iPhone 사용 설명서, 고급 카메라 도구 사용하기", href: "https://support.apple.com/ko-kr/guide/iphone/ipht182e41vsz41/ios", official: true },
  portraitGuide: { label: "iPhone 사용 설명서, 인물 사진 찍기", href: "https://support.apple.com/ko-kr/guide/iphone/iphd7d3a91a2/ios", official: true },
  timelapseGuide: { label: "iPhone 사용 설명서, 타임랩스 비디오 녹화하기", href: "https://support.apple.com/ko-kr/guide/iphone/iph61f49e4bb/ios", official: true },
  nightTips: { label: "애플 뉴스룸, 야간 모드 촬영 팁 (2020년 1월, 영어)", href: "https://www.apple.com/newsroom/2020/01/share-your-best-iphone-night-mode-photos/", official: true },
  iphone18: { label: "애플 뉴스룸, iPhone 18 Pro 공개 (2026년 9월)", href: "https://www.apple.com/kr/newsroom/2026/09/apple-debuts-iphone-18-pro-and-iphone-18-pro-max/", official: true },
  proRaw: { label: "애플 지원, Apple ProRAW에 관하여", href: "https://support.apple.com/ko-kr/119916", official: true },
  nightCap: { label: "앱스토어, NightCap 카메라", href: "https://apps.apple.com/kr/app/id754105884", official: false },
  halide: { label: "앱스토어, Halide", href: "https://apps.apple.com/kr/app/id885697368", official: false },
  claudeConnector: {
    label: "Anthropic 지원 센터, 원격 MCP를 사용하여 사용자 정의 커넥터 시작하기",
    href: "https://support.claude.com/ko/articles/11175166-%EC%9B%90%EA%B2%A9-mcp%EB%A5%BC-%EC%82%AC%EC%9A%A9%ED%95%98%EC%97%AC-%EC%82%AC%EC%9A%A9%EC%9E%90-%EC%A0%95%EC%9D%98-%EC%BB%A4%EB%84%A5%ED%84%B0-%EC%8B%9C%EC%9E%91%ED%95%98%EA%B8%B0",
    official: true,
  },
  chatgptConnect: { label: "OpenAI 개발자 문서, ChatGPT에 연결해 시험하기 (영어)", href: "https://developers.openai.com/plugins/deploy/connect-chatgpt", official: true },
} as const satisfies Record<string, GuideSource>

const TONIGHT: GuideLink = { href: "/", label: "오늘 밤 추천", sub: "밤마다 별 보기 좋은 곳을 순서대로 보여 줘요" }

/** AI 도구에 넣는 별볼일 MCP 서버의 주소. 백엔드의 `/mcp`다 */
export const MCP_URL = "https://api.byeolbolil.com/mcp"

export const GUIDES: readonly Guide[] = [
  {
    slug: "first-night",
    title: `처음 별 보러 갈 때 확인할 것: 구름, 달, 장소, 준비물 | ${SITE_NAME}`,
    description:
      "별 보러 처음 가는 사람이 확인할 것을 순서대로 적었어요. 구름과 달, 하늘이 어두운 곳, 어두워지는 시간, 옷과 준비물, 눈이 어둠에 익는 시간, 빨간 불빛, 밤길까지요.",
    h1: "처음 별 보러 간다면",
    lead: "별 보기는 어렵지 않아요. 맑고 달 없는 밤에 불빛에서 먼 곳으로 가서, 눈이 어둠에 익을 때까지 기다리면 돼요. 처음이라 무엇부터 봐야 할지 모를 뿐이에요. 가기 전에 정할 것부터 도착해서 할 일까지 순서대로 적었어요.",
    summary: "구름, 달, 어두운 곳, 시간, 옷, 빨간 불빛, 밤길까지 처음 가는 날 확인할 것",
    hero: { id: "photo-stargazer", alt: "산등성이 바위에 선 사람의 실루엣 위로 은하수가 세로로 길게 뻗은 밤하늘", caption: "스위스의 외시넨 호숫가에서 별을 보는 사람이에요. 사진은 카메라가 빛을 오래 모아 찍어서, 맨눈으로 보는 은하수는 이보다 훨씬 흐리고 색도 거의 없어요." },
    checks: true,
    sections: [
      {
        id: "clouds",
        heading: "구름부터 봐요",
        figure: CLOUD_AMOUNTS,
        blocks: [
          { kind: "p", text: "별이 보일지는 구름에 달렸어요. 다른 조건이 다 좋아도 구름이 덮으면 아무것도 안 보여요. 날씨 앱에 맑음이라고 나와도 밤 시간마다 구름이 몇 %인지 확인해요." },
          { kind: "p", text: "별볼일은 구름이 30% 이하인 시간을 맑은 시간으로 쳐요. 맑은 시간이 3시간 이상 이어지고 나머지 시간에도 구름이 적으면 \"별 보기 아주 좋아요\", 2시간 이상이면 \"별 보기 좋아요\"예요." },
          { kind: "figure", figure: CLEAR_RUN },
          { kind: "p", text: "구름 예보는 먼 날일수록 자주 빗나가요. 며칠 뒤의 밤은 참고로만 보고, 가는 날 한 번 더 확인해요." },
        ],
        links: [TONIGHT, { href: "/weekend", label: "이번 주말", sub: "금요일과 토요일 밤에 갈 만한 곳" }],
      },
      {
        id: "moon",
        heading: "달이 언제 뜨는지 봐요",
        figure: { id: "moon-month", alt: "한 달 동안 달 모양이 그믐에서 보름으로 차고 다시 기우는 줄. 줄 위의 밤하늘은 보름 무렵에 별이 거의 지워지고 그믐 무렵에 별이 가득해요", caption: "달은 한 달에 한 번 차고 기울어요. 보름 무렵에는 달빛이 희미한 별을 지우고, 그믐 무렵에는 밤새 달이 없어요. 별 개수는 실제와 달라요." },
        blocks: [
          { kind: "p", text: "밝은 달은 하늘 전체를 밝혀서 희미한 별과 은하수를 지워요. 보름 무렵에는 밤새 달이 떠 있고, 그믐 무렵에는 밤새 없어요. 그 사이에는 달이 뜨기 전이나 진 뒤에 달 없는 시간이 생겨요." },
          { kind: "p", text: "반달이라고 보름달의 절반만큼 밝지는 않아요. 반달의 밝기는 보름달의 약 9%예요. 그래도 처음이라면 달 없는 시간에 맞춰 가는 게 가장 확실해요." },
          { kind: "figure", figure: HALF_MOON },
          { kind: "p", text: "별볼일은 보름달 밝기의 25% 이상인 달이 추천 시간의 절반 넘게 떠 있으면 등급을 한 단계 낮추고 달이 밝다고 알려 드려요." },
        ],
        links: [{ href: "/", label: "달빛 달력", sub: "장소 화면의 달빛 달력에서 앞으로 6주의 달 없는 시간을 봐요" }],
      },
      {
        id: "dark-place",
        heading: "불빛에서 먼 곳으로 가요",
        figure: { id: "photo-country-city", alt: "같은 남쪽 하늘을 찍은 두 장. 위는 시골 마을에서 은하수가 또렷하고, 아래는 큰 도시에서 하늘이 주황빛으로 밝아 별이 몇 개만 보여요", caption: "위는 미국 유타주의 작은 시골 마을, 아래는 큰 도시권에서 본 같은 남쪽 하늘이에요. 찍은 사람이 눈에 보이던 밝기에 맞췄다고 해요." },
        blocks: [
          { kind: "p", text: "도시의 불빛은 하늘에 번져서 별을 가려요. 시내에서는 밝은 별과 별자리만 보이고, 불빛에서 멀어질수록 보이는 별이 늘어요. 인공 불빛 때문에 하늘이 불빛 하나 없는 자연 밤하늘보다 10배 넘게 밝으면 은하수는 안 보여요." },
          { kind: "figure", figure: LIGHT_MAP },
          { kind: "p", text: "한국은 어두운 곳이 많지 않아요. 그래서 별볼일은 장소마다 국내 땅에서 몇 번째로 어두운지를 \"국내 상위 몇 %\"로 함께 적어요. 산이 도시 쪽을 가려 주는 곳은 불빛이 눈에 곧바로 들어오지 않아서 더 좋아요." },
          { kind: "figure", figure: { id: "horizons", alt: "도시, 도시 근교, 산속의 밤하늘 세 장. 도시는 지평선이 주황빛으로 밝고 별이 몇 개뿐이에요. 산속은 산이 먼 도시의 불빛을 가려 별과 은하수가 보여요", caption: "불빛에서 멀어질수록 보이는 별이 늘어요. 산이 도시 쪽을 가려 주면 그 불빛이 눈에 바로 들어오지 않아요. 이해를 돕는 그림이에요." } },
          { kind: "p", text: "주차장 가로등 같은 작은 불빛은 위성 자료에 잡히지 않아요. 현장의 불빛은 최근 후기와 사진으로 확인해요." },
        ],
        links: [
          { href: "/", label: "광해 지도", sub: "지도를 열면 처음 보이는 그림이에요. 푸른빛이 진할수록 하늘이 어두운 곳이에요" },
          { href: "/spots", label: "지역별 명소", sub: "관측지를 시도별로 모아 봐요" },
        ],
      },
      {
        id: "dark-hours",
        heading: "어두워지는 시간을 알아 둬요",
        figure: TWILIGHT,
        blocks: [
          { kind: "p", text: "해가 진 직후에는 하늘이 아직 밝아요. 해가 지평선 아래 12°보다 내려가야 밝은 별과 별자리가 잘 보이고, 18° 아래로 내려가 남은 햇빛이 다 사라져야 은하수처럼 희미하게 퍼진 것이 보여요. 낮이 긴 여름에는 그만큼 늦게 어두워져요." },
          { kind: "p", text: "새벽까지 있기 어렵다면 이른 시간에 맑은 밤을 골라요. 별볼일은 처음 가는 사람도 무리 없이 다녀오도록 새벽 2시 전의 맑은 시간을 먼저 추천해요. 설정에서 바꿀 수 있어요." },
        ],
        links: [{ href: "/", label: "오늘 밤 추천", sub: "장소 화면의 밤 띠에서 시간마다 어두운지와 맑은지를 봐요" }],
      },
      {
        id: "gear",
        heading: "옷과 챙길 것",
        figure: { id: "packing", alt: "챙길 것 여섯 가지 그림. 겉옷, 돗자리나 캠핑 의자, 빨간 셀로판을 붙인 손전등, 따뜻한 마실 것, 깔개 밑에 깔 비닐, 렌즈 닦을 천", caption: "처음 가는 날 챙기면 좋은 것들이에요. 가만히 앉아 있는 밤이라 생각보다 춥고 축축해요." },
        blocks: [
          { kind: "tips", items: [tip(FIRST_NIGHT_BEFORE, "layers"), tip(FIRST_NIGHT_BEFORE, "mat")] },
          { kind: "p", text: "손전등은 빨간 셀로판을 붙여서 가져가요. 휴대폰 손전등은 너무 밝아요. 따뜻한 마실 것이 있으면 오래 버티기 좋아요." },
          { kind: "figure", figure: { id: "dew", alt: "물방울이 맺힌 돗자리와 렌즈, 그리고 장소 카드의 이슬 주의 표시", caption: "습한 밤에는 공기보다 차가워진 돗자리와 렌즈에 물방울이 맺혀요. 장소 카드에 이슬 주의가 보이면 그런 밤이에요." } },
          { kind: "p", text: "습한 밤에는 돗자리와 옷, 렌즈에 이슬이 맺혀요. 별볼일은 추천 시간의 습도가 80% 이상이면 장소 카드에 \"이슬 주의\"를 적어요. 그런 밤에는 깔개 밑에 비닐을 한 장 깔고, 렌즈 닦을 천을 챙겨요." },
        ],
        links: [{ href: "/", label: "오늘 밤 추천", sub: "이슬이 맺힐 밤은 장소 카드에 이슬 주의로 적혀 있어요" }],
      },
      {
        id: "eyes",
        heading: "눈을 어둠에 익혀요",
        figure: { id: "dark-adapt", alt: "같은 하늘 세 장. 도착했을 때는 별이 몇 개뿐이고, 5~8분 뒤에는 더 많아지고, 40분 뒤에는 희미한 별과 은하수까지 보여요", caption: "눈이 어둠에 익을수록 같은 하늘에서 보이는 별이 늘어요. 별 개수는 실제와 달라요." },
        blocks: [
          { kind: "tips", items: [tip(FIRST_NIGHT_THERE, "eyes")] },
          { kind: "p", text: "어둠에 들어가고 5~8분이 지나면 눈이 한 번 크게 예민해지고, 다 익는 데는 40분쯤 걸려요. 별볼일이 3시간 이상 맑은 밤을 가장 좋게 치는 것도, 이 시간을 빼고도 2시간 넘게 볼 수 있게 하려는 거예요." },
          { kind: "tips", items: [tip(FIRST_NIGHT_THERE, "torch"), PHONE_SCREEN_TIP] },
          { kind: "figure", figure: { id: "red-light", alt: "흰 손전등과 빨간 손전등. 흰 불빛은 앞을 넓게 비춰 주변 별이 묻히고, 빨간 불빛은 발밑만 비춰 별이 그대로 보여요", caption: "흰 불빛을 보면 눈이 금방 부셔요. 빨간빛을 발밑으로만 비춰요." } },
          { kind: "p", text: "별볼일에는 화면 전체를 빨갛게 바꾸는 적색 화면이 있어요. 관측지에 도착하기 전에 켜 두면 화면을 봐도 눈이 덜 부셔요." },
          { kind: "figure", figure: { id: "red-screen", alt: "같은 화면을 보통 화면과 적색 화면으로 나란히 놓은 휴대폰 두 대. 적색 화면은 글자와 그림이 모두 어두운 빨강이에요", caption: "적색 화면은 별볼일 화면 전체를 어두운 빨강으로 바꾸는 기능이에요. 관측지에서 화면을 봐도 눈이 덜 부셔요." } },
        ],
        links: [{ href: "/", label: "적색 화면", sub: "설정의 적색 화면을 켜면 화면이 붉게 바뀌어요" }],
      },
      {
        id: "getting-there",
        heading: "가는 길과 밤길",
        figure: { id: "parking", alt: "별이 뜬 관측지 주차장. 차는 전조등을 끄고 미등만 켠 채 서 있고, 사람은 빨간 손전등으로 발밑만 비추며 걸어요", caption: "관측지 주차장에서는 전조등 대신 미등만 켜요. 미등은 차 앞뒤의 작고 어두운 등이에요." },
        blocks: [
          { kind: "tips", items: [tip(FIRST_NIGHT_BEFORE, "reference"), tip(FIRST_NIGHT_BEFORE, "reviews"), tip(FIRST_NIGHT_BEFORE, "roadview")] },
          { kind: "p", text: "처음 가는 산길은 밤에 훨씬 헷갈려요. 해가 있을 때 도착해서 길과 차 댈 곳을 봐 두면 마음이 편해요. 산속에는 휴대폰 신호가 약한 곳이 있으니 어디 가는지 누군가에게 알려 두고, 처음이라면 혼자보다 둘 이상이 좋아요." },
          { kind: "p", text: "겨울에는 길이 얼거나 통제되는 곳이 있어요. 별볼일은 올겨울 통제 기간을 아는 명소를 그 기간에 후보에서 빼지만, 통제는 해마다 달라지니 가기 전에 확인해요." },
          { kind: "tips", items: [tip(FIRST_NIGHT_THERE, "car"), tip(FIRST_NIGHT_THERE, "quiet")] },
        ],
        links: [{ href: "/spots", label: "지역별 명소", sub: "명소마다 차를 대는 곳과 길찾기가 있어요" }],
      },
    ],
  },
  {
    slug: "when-to-go",
    title: `별 보기 좋은 날 고르는 법: 구름, 달, 어둠으로 보는 등급 | ${SITE_NAME}`,
    description:
      "별 보기 좋은 날인지는 구름과 달, 하늘이 얼마나 어두운지를 보면 알 수 있어요. 별볼일이 밤마다 등급을 어떻게 매기는지, 예보를 며칠 뒤까지 믿어도 되는지 적었어요.",
    h1: "별 보기 좋은 날 고르는 법",
    lead: "별 보기 좋은 날은 세 가지가 맞아야 해요. 구름이 없고, 달이 없고, 하늘이 어두워야 해요. 별볼일은 장소마다 밤을 한 시간씩 나눠 이 셋을 보고 등급을 매겨요. 등급을 어떻게 매기는지 알면 언제 갈지 직접 고를 수 있어요.",
    summary: "구름, 달, 어둠으로 정하는 등급을 읽는 법과 예보를 믿을 수 있는 날",
    hero: { id: "photo-taegisan", alt: "산 정상의 비석과 정자 위로 은하수가 비스듬히 지나가는 밤하늘", caption: "태기산 정상에서 찍은 은하수예요. 구름 없고 달 없는 밤에, 불빛에서 먼 곳이라 이만큼 보여요. 사진은 맨눈보다 밝게 찍혀요." },
    sections: [
      {
        id: "grades",
        heading: "등급은 네 가지예요",
        figure: { id: "grade-nights", alt: "등급 네 가지의 예시 밤 띠. 별 셋은 맑은 칸이 길게 이어지고, 별 둘은 맑은 칸이 조금 짧고, 별 하나는 맑은 칸이 하나뿐이고, 구름은 모든 칸이 구름이에요", caption: "장소 화면의 밤 띠를 옮긴 예시예요. 밤 띠는 해 진 뒤부터 해 뜨기 전까지를 한 시간 칸으로 나눈 띠예요. 별은 맑은 시간, 구름은 흐린 시간, 금색 테두리는 추천 시간이에요." },
        blocks: [
          {
            kind: "table",
            rows: [
              ["별 셋", "별 보기 아주 좋아요. 새벽 2시 전에 맑은 시간이 3시간 이상이고, 나머지 시간에도 구름이 적어요"],
              ["별 둘", "별 보기 좋아요. 맑은 시간이 2시간 이상이에요"],
              ["별 하나", "별 보기 아쉬워요. 맑은 시간이 그보다 짧거나 구름 사이의 잠깐이에요"],
              ["구름", "별 보기 어려워요. 밤새 맑은 시간이 없어요"],
            ],
          },
          { kind: "p", text: "밤의 절반도 맑지 않거나 추천 시간의 앞뒤가 모두 구름이면 별 둘까지, 둘 다면 별 하나까지만 줘요. 예보가 한두 시간만 어긋나도 못 보기 쉬운 밤이에요. 맑은 시간이 길어도 밝은 달이 오래 떠 있거나 하늘이 밝은 곳이면 등급이 내려가요. 아래에 차례로 적었어요. 3시간과 새벽 2시는 설정에서 바꿀 수 있어요." },
        ],
        links: [TONIGHT],
      },
      {
        id: "clear-hours",
        heading: "맑은 시간은 구름 30% 이하",
        figure: CLEAR_RUN,
        blocks: [
          { kind: "p", text: "하늘의 30% 넘게 구름이 덮으면 별을 보기 어려워요. 별볼일은 구름이 30% 이하인 시간만 맑은 시간으로 세고, 그 안에서 20% 미만이면 \"구름 거의 없음\", 그 위면 \"구름 조금\"으로 나눠 불러요." },
          { kind: "figure", figure: CLOUD_AMOUNTS },
          { kind: "p", text: "맑은 시간이 밤에 몇 번 끊겨 있으면 그 가운데 가장 좋은 구간을 추천 시간으로 골라요. 새벽 2시 뒤의 맑은 시간은 절반으로 쳐서, 같은 값이면 이른 시간을 앞에 둬요." },
        ],
        links: [{ href: "/", label: "오늘 밤 추천", sub: "장소 카드에 추천 시간과 그 시간의 구름이 적혀 있어요" }],
      },
      {
        id: "darkness",
        heading: "어두운 시간만 따져요",
        figure: TWILIGHT,
        blocks: [
          { kind: "p", text: "해가 지평선 아래 12°보다 낮은 시간부터 어두운 시간으로 봐요. 이때부터 대부분의 사람에게 하늘이 어둡게 느껴지고 밝은 별과 별자리가 잘 보여요. 은하수처럼 희미하게 퍼진 것은 18° 아래로 내려가야 잘 보여서, 12°와 18° 사이의 시간은 같은 등급 안에서 순서를 정할 때 조금 낮게 쳐요." },
        ],
      },
      {
        id: "moon",
        heading: "밝은 달은 한 단계 낮춰요",
        figure: { id: "moon-pair", alt: "같은 밤하늘 두 장. 밝은 달이 뜬 하늘은 달 주변이 환하고 별이 몇 개만 보여요. 달이 없는 하늘에는 별이 가득해요", caption: "같은 하늘이라도 밝은 달이 뜨면 희미한 별이 묻혀요. 보름 대비 밝기는 그날 밤 달빛이 보름달의 몇 %만큼인지예요. 이해를 돕는 그림이에요." },
        blocks: [
          { kind: "p", text: "달의 밝기는 빛나는 면적에 비례하지 않아요. 반달은 면적이 절반이지만 밝기는 보름달의 약 9%예요. 별볼일은 달이 차고 기운 정도로 보름 대비 밝기를 계산해요." },
          { kind: "figure", figure: HALF_MOON },
          { kind: "p", text: "보름 대비 밝기가 25% 이상인 달이 추천 시간의 절반 넘게 떠 있으면 등급을 한 단계 낮춰요. 25%라는 경계는 별볼일이 정한 값이에요." },
        ],
        links: [{ href: "/", label: "달빛 달력", sub: "장소 화면의 달빛 달력에서 앞으로 6주의 달 없는 시간을 봐요" }],
      },
      {
        id: "sky",
        heading: "하늘이 밝은 곳은 한계가 있어요",
        figure: { id: "sky-classes", alt: "하늘 밝기 다섯 단계를 그린 밤하늘 다섯 장. 첫 장은 은하수가 또렷하고, 뒤로 갈수록 지평선의 불빛이 번지고 별이 줄어 마지막에는 밝은 별만 남아요", caption: "하늘 밝기 다섯 단계를 그림으로 옮겼어요. 앞의 그림일수록 인공 불빛이 적은 하늘이에요. 실제 사진은 아니에요." },
        blocks: [
          { kind: "p", text: "하늘 밝기는 인공 불빛이 불빛 하나 없는 자연 밤하늘의 몇 배인지로 나타내요. 10배가 넘는 하늘에서는 은하수가 안 보여서, 맑은 밤이어도 \"별 보기 아쉬워요\"까지만 줘요. 하늘이 어두워도 서 있는 곳 주변이 밝으면 마찬가지로 등급을 낮춰요." },
          { kind: "p", text: "하늘 밝기는 다섯 단계로 불러요." },
          {
            kind: "list",
            items: [
              "은하수가 또렷한 하늘. 인공 불빛이 거의 닿지 않아 은하수의 무늬까지 보여요",
              "은하수가 잘 보이는 하늘. 지평선 몇 군데에만 불빛이 비쳐요",
              "은하수가 보이는 하늘. 머리 위에서는 보이지만 흐리고, 지평선 쪽은 불빛에 묻혀요",
              "은하수가 안 보이는 하늘. 밝은 별과 별자리는 보여요",
              "밝은 별만 보이는 하늘. 눈이 어둠에 익지 못할 만큼 밝아요",
            ],
          },
          { kind: "p", text: "이 단계는 미국 국립공원을 기준으로 만든 것이라 한국은 거의 두 단계 안에 들어가요. 그래서 국내 땅에서 몇 번째로 어두운지를 \"국내 상위 몇 %\"로 함께 적어요. 산 너머 도시의 불빛이 눈에 곧바로 보이는 곳은 순위를 낮추고 불빛이 직접 보인다고 알려 드려요." },
          { kind: "figure", figure: LIGHT_MAP },
        ],
        links: [
          { href: "/", label: "광해 지도", sub: "지도를 열면 처음 보이는 그림이에요. 푸른빛이 진할수록 하늘이 어두운 곳이에요" },
          { href: "/spots", label: "지역별 명소", sub: "관측지마다 하늘 밝기를 적었어요" },
        ],
      },
      {
        id: "forecast",
        heading: "예보는 가까운 날일수록 맞아요",
        figure: { id: "forecast-week", alt: "앞으로 일주일의 날짜 칸 일곱 개. 오늘과 내일은 별이 또렷하고, 모레와 사흘 뒤에는 \"예보는 바뀔 수 있어요\"라는 말이 붙고, 그 뒤의 날은 별이 흐려요", caption: "가까운 밤일수록 예보가 잘 맞아요. 먼 밤은 날짜 칸의 별이 흐리게 그려져요." },
        blocks: [
          { kind: "p", text: "구름 예보의 오차가 30% 안에 들 확률은 먼 날의 예보일수록 73%에서 58%로 떨어져요. 별볼일은 모레부터 사흘 뒤까지의 밤에는 \"예보는 바뀔 수 있어요\"를 함께 적고, 그보다 먼 밤은 날짜 칸의 별을 흐리게 그려요. 이번 주의 좋은 밤을 미리 골라 두고, 가는 날 다시 확인해요." },
        ],
        links: [{ href: "/weekend", label: "이번 주말", sub: "금요일과 토요일 밤에 갈 만한 곳" }],
      },
      {
        id: "milky-way",
        heading: "은하수와 유성우는 따로 적어요",
        figure: { id: "milky-way-height", alt: "지평선 위로 비스듬히 선 은하수. 가장 밝고 두꺼운 중심이 지평선에서 10° 선보다 높이 떠 있어요", caption: "은하수 중심은 은하수에서 가장 밝고 두꺼운 부분이에요. 이 부분이 지평선에서 10°보다 높이 뜨고 하늘이 완전히 어두운 동안을 \"은하수 보여요\"로 적어요." },
        blocks: [
          { kind: "p", text: "은하수의 밝은 중심이 지평선에서 10°보다 높이 있고 하늘이 완전히 어두운 동안을 장소 카드에 \"은하수 보여요\"로 적어요. 하늘이 밝아 은하수가 안 보이는 곳에서는 적지 않아요. 유성우와 월식은 한국천문연구원이 발표하는 것을 싣고, 그날 밤에 그 장소에서 언제 보이는지 적어요." },
          { kind: "p", text: "둘 다 날씨와 상관없는 값이라 등급에는 넣지 않아요. 은하수가 보이는 시간이어도 구름이 덮으면 안 보이니, 등급과 같이 봐요." },
        ],
        links: [{ href: "/events", label: "천문 현상", sub: "다가오는 유성우와 월식" }],
      },
    ],
  },
  {
    slug: "phone-photo",
    title: `스마트폰으로 별 사진 찍는 법: 갤럭시와 아이폰 설정 | ${SITE_NAME}`,
    description:
      "스마트폰으로 별 사진을 찍는 순서와 설정을 갤럭시와 아이폰으로 나눠 적었어요. 삼각대와 타이머, ISO와 셔터, 초점, 찍은 뒤 보정과 자주 하는 실수까지요.",
    h1: "스마트폰으로 별 사진 찍는 법",
    lead: "스마트폰으로도 별 사진을 찍을 수 있어요. 휴대폰을 흔들리지 않게 세우고, 노출을 길게 주고, 초점을 무한대에 두면 돼요. 갤럭시와 아이폰은 여는 메뉴가 달라서 나눠 적었어요.",
    summary: "갤럭시와 아이폰의 설정, 챙길 것, 찍은 뒤 보정과 자주 하는 실수",
    hero: { id: "photo-phone", alt: "야자나무 잎 사이로 보이는 은하수. 휴대폰으로 찍은 사진", caption: "안드로이드 휴대폰 카메라로 노출을 길게 주어 찍은 은하수예요. 휴대폰으로도 이만큼 찍혀요. 맨눈으로는 이보다 흐려요." },
    sections: [
      {
        id: "bring",
        heading: "챙길 것",
        figure: { id: "camera-gear", alt: "찍기 전에 챙길 것 네 가지 그림. 삼각대에 세운 휴대폰, 바닥에 돌을 받쳐 세운 휴대폰, 타이머 화면, 케이스를 끼웠지만 렌즈 앞은 트인 휴대폰", caption: "찍는 동안 휴대폰이 조금도 흔들리지 않게 세우는 게 가장 중요해요." },
        blocks: [{ kind: "list", items: PHOTO_BRING }],
      },
      {
        id: "galaxy",
        heading: "갤럭시",
        figure: { id: "galaxy-steps", alt: "휴대폰 화면 세 장. 카메라 앱의 더보기에서 Expert RAW를 고르고, 위쪽의 별자리 아이콘을 누르고, 촬영 시간을 골라 찍어요", caption: "갤럭시 카메라에서 누르는 곳을 단순하게 그렸어요. 기종과 버전에 따라 메뉴 위치가 조금씩 달라요." },
        blocks: [
          { kind: "steps", items: PHOTO_PHONES.galaxy.steps },
          { kind: "p", text: PHOTO_PHONES.galaxy.intro ?? "" },
          { kind: "table", rows: PHOTO_PHONES.galaxy.settings },
          { kind: "figure", figure: { id: "setting-effects", alt: "같은 별을 설정만 바꿔 찍은 그림 네 쌍. ISO가 낮으면 불빛이 작고 별도 적어요. 높으면 별이 많지만 불빛이 크게 번져요. 셔터를 20초 넘게 열면 별이 선으로 늘어나요. 초점이 안 맞으면 별이 뿌연 원이 돼요. 화이트밸런스 값이 낮으면 푸르고 높으면 누래요", caption: "설정마다 사진이 이렇게 달라져요. 이해를 돕는 그림이에요." } },
          { kind: "note", text: PHOTO_PHONES.galaxy.note },
        ],
        links: [{ href: "/guide/galaxy", label: "갤럭시로 별 사진 찍는 법", sub: "사람과 함께 찍기, 별 궤적 영상, 삼성이 밝힌 기종" }],
        sources: [SOURCES.expertRaw, SOURCES.expertRawHelp],
      },
      {
        id: "iphone",
        heading: "아이폰",
        figure: { id: "iphone-steps", alt: "휴대폰 화면 세 장. 어두운 곳에서 야간 모드 아이콘이 켜지고, 노출을 최대로 고르고, 삼각대에 세워 찍어요", caption: "아이폰 카메라에서 누르는 곳을 단순하게 그렸어요. 버전에 따라 아이콘 위치가 조금씩 달라요." },
        blocks: [
          { kind: "steps", items: PHOTO_PHONES.iphone.steps },
          { kind: "table", rows: PHOTO_PHONES.iphone.settings },
          { kind: "note", text: PHOTO_PHONES.iphone.note },
        ],
        links: [{ href: "/guide/iphone", label: "아이폰으로 별 사진 찍는 법", sub: "노출 시간, 사람과 함께 찍기, 별이 움직이는 영상" }],
        sources: [SOURCES.nightMode, SOURCES.nightTips],
      },
      {
        id: "after",
        heading: "찍고 나서",
        figure: { id: "edit-before-after", alt: "같은 별 사진의 보정 전과 후. 보정 전은 흐리고 누렇고, 보정 후는 하늘이 깊고 별이 또렷해요", caption: "보정 전과 후를 그림으로 옮겼어요. 노이즈는 어두운 사진에 생기는 자글자글한 얼룩이에요." },
        blocks: [{ kind: "p", text: PHOTO_AFTER }],
      },
      {
        id: "mistakes",
        heading: "자주 하는 실수",
        figure: { id: "camera-mistakes", alt: "별 사진이 망가지는 세 경우. 초점이 안 맞아 뿌연 별, 렌즈에 김이 서려 번진 별, 밝은 달빛에 묻힌 별", caption: "찍고 나서 확대해 보면 바로 알 수 있어요. 별이 점으로 찍혔는지 먼저 봐요." },
        blocks: [{ kind: "list", items: PHOTO_MISTAKES }],
      },
      {
        id: "when",
        heading: "찍기 좋은 밤",
        figure: CHECKS,
        blocks: [
          { kind: "p", text: "사진도 맨눈으로 볼 때와 같아요. 구름 없고 달 없는 밤에, 하늘이 어두운 곳에서 잘 찍혀요. 찍는 동안에는 화면 밝기를 낮추고, 옆에서 찍는 사람이 있으면 손전등과 전조등을 조심해요." },
        ],
        links: [TONIGHT],
      },
    ],
  },
  {
    slug: "galaxy",
    title: "갤럭시로 별 사진 찍는 법: 천체 사진, 천체 인물 사진, 별 궤적 | 별볼일",
    description:
      "갤럭시의 Expert RAW 천체 사진과 천체 인물 사진, 하이퍼랩스 별 궤적을 쓰는 법이에요. 삼성이 밝힌 기종, 누르는 순서, 세 가지 촬영 시간의 차이, 잘 안 될 때 볼 것까지 적었어요.",
    h1: "갤럭시로 별 사진 찍는 법",
    lead: "갤럭시 카메라에는 별을 찍는 기능이 셋 있어요. 별이 가득한 사진, 사람과 별이 함께 나온 사진, 별이 원을 그리며 도는 영상이에요. 설정은 휴대폰이 거의 다 맞춰서, 삼각대에 세우고 기다리면 돼요.",
    summary: "천체 사진, 천체 인물 사진, 별 궤적 영상을 찍는 순서와 삼성이 밝힌 기종",
    hero: {
      id: "photo-galaxy-astro",
      alt: "나무와 산 능선 위로 별이 가득한 밤하늘. 갤럭시 S26의 천체 사진으로 찍은 사진",
      caption: "진안 연화제에서 갤럭시 S26의 천체 사진으로 찍었어요. 맨눈으로는 이보다 흐려요.",
    },
    sections: [
      {
        id: "models",
        heading: "내 갤럭시로 되는 것",
        figure: {
          id: "galaxy-modes",
          alt: "세 기능의 결과를 그린 그림. 천체 사진은 별이 점으로 가득하고, 천체 인물 사진은 별 아래 사람이 밝게 서 있고, 별 궤적은 별이 원을 그려요",
          caption: "앞의 둘은 Expert RAW 앱에, 별 궤적은 기본 카메라의 하이퍼랩스에 있어요.",
        },
        blocks: [
          {
            kind: "p",
            text: "같은 기종이라도 업데이트를 했는지에 따라 되는 기능이 달라요. 먼저 휴대폰과 Expert RAW를 최신으로 업데이트하고, 내 휴대폰에 그 메뉴가 있는지 봐요. 이게 가장 정확해요.",
          },
          {
            kind: "steps",
            items: [
              "천체 사진과 천체 인물 사진은 Expert RAW 위쪽의 별자리 아이콘을 눌러 봐요",
              "아이콘이 없으면 Expert RAW 설정의 실험실을 열어 봐요",
              "별 궤적은 하이퍼랩스의 속도에 야간 300x가 있는지 봐요",
            ],
          },
          { kind: "p", text: "아래는 삼성이 글에 적은 기종을 그대로 옮긴 거예요. 글을 쓴 뒤에 나온 기종이나 업데이트로 늘어난 기종은 빠져 있어요." },
          {
            kind: "table",
            rows: [
              ["Expert RAW 앱", "S22~S26 시리즈, S25 엣지, S20 울트라, S21 울트라, Z 폴드2~7, Z 폴드 SE, Z 트라이폴드, Z 플립6~7, Z 플립7 FE. 2026년 2월 글"],
              ["천체 사진", "위 앱 안의 기능이에요. 2024년 7월 글에는 안드로이드 14 이상이라고만 적었어요"],
              ["천체 인물 사진", "Z 폴드6, Z 플립6. 2024년 7월 글이고, 기종을 늘릴지 검토한다고 적었어요"],
              ["별 궤적 영상", "S23 시리즈. 2023년 글이고, 다른 기종은 검토한다고 적었어요"],
            ],
          },
          { kind: "note", text: "메뉴가 없는 기종은 프로 모드에서 ISO와 셔터를 직접 맞춰 찍어요." },
        ],
        links: [{ href: "/guide/phone-photo#galaxy", label: "프로 모드로 찍기", sub: "ISO와 셔터 값, 값마다 달라지는 사진" }],
        sources: [SOURCES.expertRaw, SOURCES.expertRawHelp, SOURCES.hyperlapse],
      },
      {
        id: "astro-photo",
        heading: "천체 사진",
        figure: {
          id: "galaxy-steps",
          alt: "휴대폰 화면 세 장. 카메라 앱의 더보기에서 Expert RAW를 고르고, 위쪽의 별자리 아이콘을 누르고, 촬영 시간을 골라 찍어요",
          caption: "누르는 곳을 단순하게 그렸어요. 기종과 버전에 따라 메뉴 위치가 조금씩 달라요.",
        },
        blocks: [
          {
            kind: "steps",
            items: [
              "카메라 앱의 더보기에서 Expert RAW를 열어요. 처음이면 앱을 설치해요",
              "위쪽의 별자리 아이콘을 누르고 천체 사진을 골라요. 아이콘이 없으면 Expert RAW 설정의 실험실에서 켜요",
              "촬영 시간을 짧게, 보통, 길게 가운데서 골라요",
              "천체 가이드를 켜면 화면에 별자리 선이 나와서 방향을 잡기 좋아요",
              "삼각대에 세우고 타이머로 찍어요. 끝날 때까지 건드리지 않아요",
            ],
          },
          {
            kind: "figure",
            figure: {
              id: "stacking",
              alt: "여러 장을 합치는 그림. 별이 적고 거친 사진 여러 장을 별자리에 맞춰 겹치면 별이 많고 깨끗한 사진 한 장이 돼요",
              caption: "짧게 찍은 여러 장을 별 위치에 맞춰 겹쳐요. 예전에는 컴퓨터로 하던 일이에요.",
            },
          },
          {
            kind: "p",
            text: "셔터를 한 번 길게 여는 대신 짧게 여러 장을 찍어 합쳐요. 4분이면 20초짜리 12장이에요. 별은 그동안에도 움직이니까 하늘은 별에 맞추고 땅은 땅대로 맞춰 합쳐서, 별도 풍경도 번지지 않아요. 거친 점을 줄이고 색을 다듬는 보정까지 휴대폰이 해요.",
          },
          {
            kind: "p",
            text: "ISO와 셔터는 휴대폰이 알아서 정해서 바꿀 수 없어요. 직접 바꿀 수 있는 건 초점, 화이트밸런스, 촬영 시간이에요. 사진은 JPEG와 RAW 두 장으로 저장돼서 나중에 더 보정할 수도 있어요.",
          },
        ],
        links: [TONIGHT],
        sources: [SOURCES.astro, SOURCES.expertRawHelp],
      },
      {
        id: "capture-time",
        heading: "짧게, 보통, 길게",
        figure: {
          id: "capture-time",
          alt: "똑같이 \"길게\"를 골랐을 때의 촬영 시간 막대. 아주 어두운 곳에서는 12분쯤, 밝은 곳에서는 3분쯤이에요",
          caption: "똑같이 \"길게\"를 골라도 주변이 밝으면 일찍 끝나요.",
        },
        blocks: [
          {
            kind: "table",
            rows: [
              ["짧게", "3분쯤"],
              ["보통", "6분쯤"],
              ["길게", "12분쯤"],
            ],
          },
          {
            kind: "p",
            text: "써 본 사람들이 어두운 곳에서 잰 시간이에요. 삼성은 정확한 시간을 밝히지 않고, 주변 밝기에 따라 달라진다고만 해요. 방 안에서 시험해 보면 \"길게\"도 3분이면 끝나요. 고장이 아니에요.",
          },
          {
            kind: "list",
            items: [
              "길수록 사진이 밝아지는 게 아니라 거친 점이 줄고 희미한 별이 살아나요",
              "달이 밝거나 구름이 몰려오면 \"짧게\"로 찍어요",
              "시간이 넉넉하면 \"짧게\"로 먼저 찍어 방향과 초점을 본 다음 \"길게\"로 찍어요",
              "중간에 멈춰도 그때까지 찍은 것으로 사진을 만들어요",
            ],
          },
        ],
        sources: [SOURCES.astroPortrait, SOURCES.astroReview1, SOURCES.astroReview2],
      },
      {
        id: "portrait",
        heading: "천체 인물 사진",
        figure: {
          id: "photo-galaxy-portrait",
          alt: "별이 뜬 밤하늘 아래에서 네 사람이 뒤돌아 두 팔을 들고 선 사진. 갤럭시 S26의 천체 인물 사진으로 찍었어요",
          caption: "갤럭시 S26의 천체 인물 사진이에요. 맨 오른쪽처럼 어두운 옷은 잘 안 보여요. 별도 맨눈으로는 이보다 흐려요.",
        },
        blocks: [
          {
            kind: "steps",
            items: [
              "Expert RAW의 별자리 아이콘을 누르고 천체 인물 사진을 골라요",
              "사람이 하늘을 등지고 서요. 혼자면 타이머를 써요",
              "셔터를 누르면 플래시가 3초쯤 켜져요. 그동안 움직이지 않아요",
              "플래시가 꺼지면 화면 밖으로 나가요. 휴대폰은 그대로 두고 별을 이어서 찍어요",
            ],
          },
          {
            kind: "figure",
            figure: {
              id: "portrait-steps",
              alt: "천체 인물 사진이 찍히는 순서 세 장. 플래시가 켜진 동안 사람이 서 있고, 꺼지면 사람이 나가고 별만 찍고, 둘을 합쳐 별 아래 사람이 선 사진이 돼요",
              caption: "사람은 처음 3초만 서 있으면 돼요. 그 뒤로는 별만 찍어서 합쳐요.",
            },
          },
          {
            kind: "list",
            items: [
              "사람이 너무 멀면 빛이 모자라 사진에서 사라지기도 해요. 가까이 서서 먼저 한 장 찍어 봐요",
              "밝은 옷이 잘 나와요",
              "플래시가 옆에서 별 보는 사람에게는 눈부셔요. 찍기 전에 먼저 말해요",
            ],
          },
        ],
        sources: [SOURCES.astroPortrait],
      },
      {
        id: "star-trails",
        heading: "별 궤적 영상",
        figure: {
          id: "photo-galaxy-trails",
          alt: "북극성을 가운데 두고 별들이 원을 그린 밤하늘 영상의 마지막 장면. 오른쪽 아래에 소나무가 있어요",
          caption: "갤럭시 S22의 별 궤적으로 찍은 8초짜리 영상이에요. 거의 움직이지 않는 별이 북극성이에요. 맨눈으로는 별이 점으로 보여요.",
        },
        blocks: [
          {
            kind: "steps",
            items: [
              "카메라 앱의 더보기에서 하이퍼랩스를 열어요",
              "화질을 UHD로 바꿔요",
              "속도를 야간 300x로 맞춰요. 그래야 별 궤적 아이콘이 나와요",
              "별 궤적을 켜고, 촬영 시간은 무한으로 둬요",
              "삼각대에 세우고 찍기 시작해요. 1시간은 그대로 둬요",
            ],
          },
          {
            kind: "figure",
            figure: {
              id: "trail-time",
              alt: "찍은 시간과 영상 길이를 견준 그림. 30분은 6초, 1시간은 12초, 2시간은 24초가 되고, 오래 찍을수록 별이 그리는 선이 길어져요",
              caption: "오래 찍을수록 선이 길어져요. 300배로 빨라져서 1시간이 12초가 돼요.",
            },
          },
          {
            kind: "list",
            items: [
              "북쪽 하늘을 담으면 별이 북극성을 가운데 두고 원을 그려요",
              "별 궤적을 끄면 선 대신 별이 점으로 움직이는 영상이 돼요",
              "차 불빛이나 손전등이 지나가면 영상에 남아요. 길에서 떨어진 곳에 세워요",
              "배터리가 많이 줄어요. 보조 배터리를 꽂아 둬요",
            ],
          },
        ],
        sources: [SOURCES.hyperlapse, SOURCES.hyperlapseNews],
      },
      {
        id: "trouble",
        heading: "잘 안 될 때",
        figure: {
          id: "galaxy-topbar",
          alt: "Expert RAW 화면 위쪽을 크게 그린 그림. 해상도가 12M인지 보고, 별자리 아이콘을 눌러요",
          caption: "Expert RAW 위쪽에서 해상도와 별자리 아이콘을 봐요.",
        },
        blocks: [
          {
            kind: "tips",
            items: [
              { id: "g-resolution", title: "천체 사진이 안 켜져요", body: "해상도를 12M으로 바꿔요. 실험실 기능은 12M에서만 돼요." },
              { id: "g-bright", title: "너무 밝다고 나와요", body: "가로등이나 달이 없는 쪽으로 돌려요. 맨눈으로 별이 열 개는 보이는 곳이라야 해요." },
              { id: "g-person", title: "사람이 안 나왔어요", body: "너무 멀거나 옷이 어두우면 그래요. 가까이 서서 다시 찍어요." },
              { id: "g-trail", title: "별 궤적 아이콘이 없어요", body: "속도를 300x로 맞춰야 나와요. 300x가 없으면 휴대폰을 업데이트하고 다시 봐요." },
              { id: "g-blur", title: "별이 번졌어요", body: "찍는 동안 휴대폰이 흔들린 거예요. 타이머를 쓰고 바람을 막아요." },
            ],
          },
        ],
        links: [{ href: "/guide/when-to-go", label: "찍기 좋은 날 고르기", sub: "구름과 달을 보고 밤 고르는 법" }],
        sources: [SOURCES.expertRawHelp, SOURCES.astro],
      },
    ],
  },
  {
    slug: "iphone",
    title: "아이폰으로 별 사진 찍는 법: 야간 모드, 노출 시간, 타임랩스 | 별볼일",
    description:
      "아이폰의 야간 모드로 별과 은하수를 찍는 순서예요. 애플이 밝힌 기종, 노출을 길게 하는 법, 사람과 함께 찍기, 타임랩스, ProRAW와 앱까지 애플 글의 링크와 함께 적었어요.",
    h1: "아이폰으로 별 사진 찍는 법",
    lead: "아이폰에서는 야간 모드로 별을 찍어요. 어두운 곳에서 카메라를 열면 저절로 켜져요. 삼각대에 세우고 노출을 최대로 하면 은하수까지 찍혀요.",
    summary: "야간 모드로 별 찍는 순서, 노출 시간, 사람과 함께 찍기, 애플이 밝힌 기종",
    hero: {
      id: "photo-iphone-milky-way",
      alt: "숲 위로 은하수가 비스듬히 뻗은 밤하늘. 아이폰 17 프로의 야간 모드로 찍은 사진",
      caption: "캐나다의 밤하늘 보호 구역에서 아이폰 17 프로의 야간 모드로 찍은 은하수예요. 삼각대에 세우고, 넓게 찍는 렌즈를 덧끼웠다고 해요. 맨눈으로는 이보다 흐려요.",
    },
    sections: [
      {
        id: "models",
        heading: "내 아이폰으로 되는 것",
        figure: {
          id: "iphone-modes",
          alt: "야간 모드로 찍는 세 가지를 그린 그림. 사진은 별이 가득하고, 사람과 함께 찍으면 별 아래 사람이 서 있고, 타임랩스는 별이 조금씩 옮겨 가요",
          caption: "셋 다 기본 카메라 앱에 있어요. 어두우면 야간 모드가 저절로 켜져요.",
        },
        blocks: [
          {
            kind: "p",
            text: "기종과 iOS 버전에 따라 되는 것과 메뉴 위치가 달라요. 먼저 iOS를 최신으로 업데이트하고, 밤에 카메라를 열어 노란 야간 모드 아이콘이 뜨는지 봐요. 이게 가장 정확해요.",
          },
          { kind: "p", text: "아래는 애플이 글에 적은 기종을 그대로 옮긴 거예요." },
          {
            kind: "table",
            rows: [
              ["야간 모드 사진", "아이폰 11과 그 뒤 모델. 사용 설명서의 목록에 아이폰 SE는 없어요"],
              ["야간 모드 타임랩스", "아이폰 12~17 시리즈, 아이폰 에어, 아이폰 16e"],
              ["야간 모드 인물 사진", "아이폰 12~16의 프로와 프로 맥스"],
              ["셔터 속도 직접 조절", "아이폰 18 프로, 아이폰 18 프로 맥스"],
            ],
          },
          {
            kind: "note",
            text: "타임랩스 기종은 애플의 두 글이 서로 달라요. 표는 지원 문서를 따랐어요. 사용 설명서의 목록에는 아이폰 12~15의 기본형이 없고, 아이폰 SE 3세대와 아이폰 17e, 아이폰 18 프로, 아이폰 듀오가 더 있어요.",
          },
        ],
        sources: [SOURCES.nightMode, SOURCES.nightModels, SOURCES.nightSelfieModels, SOURCES.nightPortraitModels, SOURCES.proTools],
      },
      {
        id: "night-mode",
        heading: "야간 모드로 찍기",
        figure: {
          id: "iphone-steps",
          alt: "휴대폰 화면 세 장. 어두운 곳에서 야간 모드 아이콘이 켜지고, 노출을 최대로 고르고, 삼각대에 세워 찍어요",
          caption: "누르는 곳을 단순하게 그렸어요. iOS 버전에 따라 메뉴 위치가 달라요.",
        },
        blocks: [
          {
            kind: "steps",
            items: [
              "휴대폰을 삼각대에 세우고 카메라를 열어요",
              "야간 모드 아이콘이 노란색인지 봐요. 어두우면 저절로 켜져요",
              "화면 아래의 카메라 모드를 쓸어올리고 야간 모드를 눌러 노출을 최대로 골라요. 예전 iOS에서는 화면 위쪽의 화살표를 누르면 나와요",
              "같은 메뉴에서 타이머를 3초, 5초, 10초 가운데서 골라요",
              "셔터를 누르고 남은 시간이 다 줄어들 때까지 건드리지 않아요",
            ],
          },
          {
            kind: "figure",
            figure: {
              id: "photo-iphone-maine",
              alt: "화면을 비스듬히 가로지르는 은하수와 수많은 별. 아이폰 15 프로 맥스로 찍은 사진",
              caption: "미국 메인주의 시골에서 아이폰 15 프로 맥스로 찍었어요. 사진에 남은 촬영 정보로는 노출이 10초예요. 맨눈으로는 이보다 흐려요.",
            },
          },
          {
            kind: "p",
            text: "ISO는 휴대폰이 알아서 정해요. 고른 노출은 다음 야간 모드 사진에도 그대로 남아요. 찍다가 그만두려면 중단 버튼을 눌러요.",
          },
        ],
        links: [TONIGHT],
        sources: [SOURCES.nightGuide, SOURCES.nightMode, SOURCES.cameraTools],
      },
      {
        id: "exposure",
        heading: "삼각대에 세우면 노출이 길어져요",
        figure: {
          id: "iphone-hold",
          alt: "같은 하늘을 손에 들고 찍은 그림과 삼각대에 세워 찍은 그림. 삼각대에 세우면 빛을 더 오래 모아 별이 훨씬 많이 찍혀요",
          caption: "흔들리지 않게 세울수록 오래 열어 둘 수 있고, 별이 많이 찍혀요. 이해를 돕는 그림이에요.",
        },
        blocks: [
          {
            kind: "p",
            text: "야간 모드는 어두운 정도를 보고 노출 시간을 정해서 아이콘 옆에 초로 보여 줘요. 애플은 휴대폰을 받쳐 두거나 삼각대를 쓰면 더 오래 찍는다고 적었어요. 손에 들었을 때와 세웠을 때 최대가 몇 초로 바뀌는지 직접 봐요.",
          },
          {
            kind: "figure",
            figure: {
              id: "photo-iphone-cottage",
              alt: "불 켜진 오두막 위로 은하수가 세로로 선 밤하늘. 아이폰 15 프로로 찍은 사진",
              caption: "아일랜드에서 아이폰 15 프로로 찍었어요. 찍은 사람은 노출을 30초로 적었어요. 맨눈으로는 이보다 흐려요.",
            },
          },
          {
            kind: "p",
            text: "애플은 최대가 몇 초인지 적지 않았어요. 삼각대에 세우고 30초로 찍었다는 사람이 많지만, 기종과 주변 밝기에 따라 다르게 나와요.",
          },
          {
            kind: "list",
            items: [
              "20초보다 길면 별이 조금 늘어나 보이기도 해요. 또렷한 점이 좋으면 최대보다 짧게도 한 장 찍어요",
              "주변에 가로등이 있으면 노출이 길수록 불빛이 크게 번져요. 불빛을 등지고 찍어요",
              "삼각대가 없으면 바위나 가방에 기대 세우고 타이머를 써요",
            ],
          },
        ],
        sources: [SOURCES.nightMode, SOURCES.nightTips],
      },
      {
        id: "people",
        heading: "사람과 함께 찍기",
        figure: {
          id: "iphone-silhouette",
          alt: "별 아래의 사람을 찍는 두 가지. 불빛 없이 찍으면 사람이 검은 그림자로 나오고, 약한 빛을 비추면 얼굴과 옷이 보여요",
          caption: "그림자로 찍는 쪽이 쉬워요. 사람은 찍는 동안 움직이지 않아요. 이해를 돕는 그림이에요.",
        },
        blocks: [
          {
            kind: "p",
            text: "플래시를 켜면 야간 모드가 꺼져요. 그래서 플래시로 사람을 밝히는 방법은 별과 같이 쓰기 어려워요. 별이 뜬 하늘 앞에 선 사람을 그림자로 찍으면 실패가 적어요. 애플이 아이폰 18 프로를 소개할 때 보여 준 야간 모드 사진도 이런 그림자 사진이에요.",
          },
          {
            kind: "steps",
            items: [
              "사람이 하늘을 배경으로 서요. 산등성이나 트인 곳이 좋아요",
              "인물 사진 모드 말고 사진 모드에서 야간 모드로 찍어요",
              "셔터를 누르고 끝날 때까지 사람도 가만히 있어요. 움직이면 흐리게 나와요",
            ],
          },
          {
            kind: "note",
            text: "인물 사진 모드에서도 야간 모드가 되는 기종이 있어요. 배경을 흐리게 하는 모드라 별보다 얼굴을 찍을 때 맞아요.",
          },
        ],
        sources: [SOURCES.nightMode, SOURCES.portraitGuide, SOURCES.iphone18],
      },
      {
        id: "timelapse",
        heading: "별이 움직이는 영상",
        figure: {
          id: "iphone-timelapse",
          alt: "타임랩스의 장면 세 장. 같은 별자리가 장면마다 서쪽으로 조금씩 옮겨 가요",
          caption: "오래 둘수록 별이 많이 옮겨 가요. 이해를 돕는 그림이에요.",
        },
        blocks: [
          {
            kind: "steps",
            items: [
              "카메라를 열고 타임랩스로 넘겨요",
              "삼각대에 세우고 하늘을 넓게 담아요",
              "녹화 버튼을 누르고 오래 그대로 둬요. 다 찍으면 다시 눌러요",
            ],
          },
          {
            kind: "p",
            text: "야간 모드 타임랩스가 되는 기종은 어두운 곳에서 장면마다 빛을 더 오래 모아요. 별이 점으로 움직이는 영상이 돼요. 별이 선을 그리는 별 궤적은 애플 글에서 찾지 못했어요. 별 궤적을 찍으려면 NightCap 같은 앱을 써요.",
          },
          { kind: "note", text: "배터리가 많이 줄어요. 보조 배터리를 꽂아 둬요." },
        ],
        sources: [SOURCES.timelapseGuide, SOURCES.nightMode, SOURCES.nightCap],
      },
      {
        id: "more-control",
        heading: "더 다듬고 싶을 때",
        figure: {
          id: "iphone-tools",
          alt: "직접 바꾸는 세 가지를 크게 그린 그림. 보정하기 좋은 원본 RAW, 셔터 속도 막대, ISO 막대",
          caption: "기본 카메라로 찍어 보고 아쉬울 때 하나씩 써 봐요.",
        },
        blocks: [
          {
            kind: "tips",
            items: [
              { id: "i-raw", title: "ProRAW로 찍어요", body: "보정하기 좋은 원본이에요. 아이폰 12 프로와 그 뒤의 프로 모델에 있고, 야간 모드에서도 돼요. 파일이 커서 저장 공간을 먼저 봐요." },
              { id: "i-app", title: "수동 카메라 앱을 써요", body: "Halide는 ISO와 셔터를 직접 정해요. NightCap에는 별과 별 궤적, 유성 모드가 있어요." },
              { id: "i-pro", title: "아이폰 18 프로는 셔터 속도를 바꿀 수 있어요", body: "카메라 도구에서 조리개와 셔터 속도를 직접 정해요. 몇 초까지 되는지는 애플 글에 없으니, 별은 야간 모드로 먼저 찍어 봐요." },
            ],
          },
        ],
        links: [{ href: "/guide/phone-photo#iphone", label: "앱에서 맞출 값", sub: "ISO와 셔터, 초점. 찍은 뒤 보정하는 법" }],
        sources: [SOURCES.proRaw, SOURCES.proTools, SOURCES.halide, SOURCES.nightCap],
      },
      {
        id: "trouble",
        heading: "잘 안 될 때",
        figure: {
          id: "iphone-cross",
          alt: "화면 가운데의 십자선 두 개. 어긋나 있으면 휴대폰이 움직인 것이고, 겹치게 맞추면 덜 흔들려요",
          caption: "손에 들고 찍을 때 십자선 두 개가 보이면 겹치게 맞춰요. 휴대폰이 움직였다는 표시예요.",
        },
        blocks: [
          {
            kind: "tips",
            items: [
              { id: "i-off", title: "야간 모드가 안 켜져요", body: "플래시나 Live Photo를 켜면 야간 모드가 꺼져요. 둘 다 끄고 다시 봐요." },
              { id: "i-short", title: "노출이 짧게만 나와요", body: "손에 들고 있으면 짧아져요. 삼각대에 세우고 다시 봐요." },
              { id: "i-blur", title: "별이 번졌어요", body: "찍는 동안 흔들렸거나 렌즈에 김이 서린 거예요. 타이머를 쓰고 렌즈를 닦아요." },
              { id: "i-few", title: "별이 몇 개 안 나와요", body: "달이 밝거나 주변이 밝으면 그래요. 달 없는 밤에 어두운 곳에서 다시 찍어요." },
            ],
          },
        ],
        links: [{ href: "/guide/when-to-go", label: "찍기 좋은 날 고르기", sub: "구름과 달을 보고 밤 고르는 법" }],
        sources: [SOURCES.nightMode, SOURCES.nightGuide],
      },
    ],
  },
  {
    slug: "ai",
    title: "AI에게 별 보러 갈 곳 물어보기: Claude와 ChatGPT에 별볼일 연결하기 | 별볼일",
    description:
      "Claude나 ChatGPT에 별볼일을 연결하면 대화하면서 별 보기 좋은 곳과 날을 물어볼 수 있어요. 연결 주소와 연결하는 순서, 물어볼 만한 질문을 적었어요.",
    h1: "AI에게 별 보러 갈 곳 물어보기",
    lead: "Claude나 ChatGPT에 별볼일을 연결하면, 대화하다가 별 보러 갈 곳과 날을 물어볼 수 있어요. 주소 하나만 붙여 넣으면 되고 로그인은 필요 없어요.",
    summary: "Claude와 ChatGPT에 별볼일을 연결하는 순서와 물어볼 만한 질문",
    hero: {
      id: "ai-chat",
      alt: "AI와 나눈 대화 그림. 대전 근처에서 별 보러 갈 곳을 묻는 말풍선 아래에 AI의 답과 별볼일 카드가 있어요. 카드에는 장소 이름, 별 셋 등급, 맑은 시간을 표시한 밤 띠, 별볼일에서 보기 링크가 있어요",
      caption: "질문하면 AI가 별볼일에 물어보고, 답을 카드로 보여 줘요.",
    },
    sourcesChecked: "2026년 12월 20일",
    sections: [
      {
        id: "ask",
        heading: "이렇게 물어봐요",
        figure: {
          id: "ai-questions",
          alt: "AI에게 보내는 질문 말풍선 셋. 주말에 갈 만한 곳, 한 장소의 가장 좋은 날, 우리 동네 하늘 밝기를 물어요",
          caption: "장소, 날짜, 하늘 밝기, 천문 현상을 평소 말로 물어요.",
        },
        blocks: [
          { kind: "p", text: "평소 말하듯 물어보면 돼요. AI가 별볼일의 구름 예보와 달, 하늘 밝기 자료를 받아서 답해요." },
          {
            kind: "list",
            items: [
              "이번 주말에 대전 근처에서 별 보러 갈 만한 곳 알려 줘",
              "안반데기는 앞으로 일주일 중에 언제가 제일 좋아?",
              "평창에 있는 별 보기 명소 찾아 줘",
              "우리 동네 하늘은 얼마나 밝아?",
              "다음 유성우는 언제야?",
            ],
          },
          { kind: "p", text: "갈 만한 밤이 없으면 없다고 답하고, 다음 기회가 언제인지 알려 줘요." },
        ],
        links: [TONIGHT],
      },
      {
        id: "address",
        heading: "연결 주소",
        figure: {
          id: "ai-address",
          alt: "주소 칸 그림. 별볼일의 연결 주소가 적힌 칸 옆에 복사 단추가 있어요",
          caption: "이 주소 하나를 AI 도구의 연결 설정에 붙여 넣어요.",
        },
        blocks: [
          { kind: "copy", text: MCP_URL, label: "주소 복사" },
          { kind: "p", text: "무료이고 로그인이 필요 없어요. AI는 별볼일의 자료를 읽기만 해요." },
        ],
      },
      {
        id: "claude",
        heading: "Claude에 연결하기",
        figure: {
          id: "ai-claude",
          alt: "커넥터 설정을 단순하게 그린 그림. 커스텀 커넥터 추가 창의 서버 URL 칸에 연결 주소가 적혀 있고, 아래에 계속 단추가 있어요",
          caption: "Claude의 설정에서 누르는 곳을 단순하게 그렸어요. 실제 화면과 모양이 달라요.",
        },
        blocks: [
          {
            kind: "steps",
            items: [
              "설정에서 커넥터를 열어요.",
              "추가를 누르고 커스텀 커넥터 추가를 골라요.",
              "서버 URL에 위의 연결 주소를 붙여 넣고 계속을 눌러요.",
              "새 대화에서 별 보러 갈 곳을 물어봐요.",
            ],
          },
          { kind: "p", text: "Claude Code에서는 터미널에서 아래 명령을 실행해요." },
          { kind: "copy", text: `claude mcp add --transport http byeolbolil ${MCP_URL}`, label: "명령 복사" },
        ],
        sources: [SOURCES.claudeConnector],
      },
      {
        id: "chatgpt",
        heading: "ChatGPT에 연결하기",
        figure: {
          id: "ai-chatgpt",
          alt: "사용자 지정 MCP 서버를 더하는 칸을 단순하게 그린 그림. 이름 칸에 별볼일, 서버 URL 칸에 연결 주소가 적혀 있고, 인증은 인증 없음으로 골라져 있어요",
          caption: "ChatGPT에서 적는 칸을 단순하게 그렸어요. 실제 화면과 모양이 달라요.",
        },
        blocks: [
          {
            kind: "steps",
            items: [
              "왼쪽 메뉴에서 플러그인을 열어요.",
              "추가를 누르고 사용자 지정 MCP 서버 추가를 골라요.",
              "이름에 별볼일을 적고, 서버 URL에 위의 연결 주소를 붙여 넣어요. 인증은 인증 없음으로 바꿔요.",
              "안내를 읽고 동의한 뒤 플러그인으로 생성을 눌러요.",
              "채팅에서 사용해 보기를 누르고 물어봐요.",
            ],
          },
          { kind: "note", text: "무료 계정에서도 되는 것을 확인했어요. 메뉴 이름은 ChatGPT가 바뀌면 달라질 수 있어요." },
        ],
        sources: [SOURCES.chatgptConnect],
      },
      {
        id: "others",
        heading: "다른 AI 도구에서 쓰기",
        figure: {
          id: "ai-tools",
          alt: "연결 주소 하나에서 Claude, ChatGPT, Gemini CLI, Cursor, VS Code로 선이 이어진 그림",
          caption: "주소 하나를 여러 도구에서 함께 써요.",
        },
        blocks: [
          { kind: "p", text: "원격 MCP 서버를 받는 도구라면 같은 주소를 붙여 넣으면 돼요. Gemini CLI, Cursor, VS Code가 그래요." },
          {
            kind: "table",
            rows: [
              ["방식", "Streamable HTTP"],
              ["인증", "없음"],
            ],
          },
        ],
      },
      {
        id: "limits",
        heading: "알아 둘 것",
        figure: {
          id: "ai-limits",
          alt: "AI의 답에 붙은 별볼일 링크를 눌러 별볼일에서 최신 예보를 다시 보는 그림. 그사이 예보가 바뀌어 등급이 별 셋에서 별 둘로 내려가 있어요",
          caption: "떠나기 전에는 답에 붙은 링크로 별볼일에서 다시 확인해요.",
        },
        blocks: [
          {
            kind: "list",
            items: [
              "우리나라의 장소만 답해요.",
              "예보는 오늘 밤부터 일곱 밤까지만 나와요.",
              "예보는 바뀌어요. 떠나기 전에 답에 붙은 별볼일 링크에서 다시 확인해요.",
              "AI가 별볼일의 답을 잘못 옮길 때도 있어요. 카드와 링크의 내용이 기준이에요.",
            ],
          },
        ],
        links: [{ href: "/guide/first-night", label: "처음 별 보러 간다면", sub: "처음 가는 날 확인할 것을 순서대로 적었어요" }],
      },
    ],
  },
]

export const GUIDE_INDEX = {
  title: `별 보는 방법: 처음 가는 날부터 스마트폰 별 사진까지 | ${SITE_NAME}`,
  description: "처음 별 보러 가는 날 확인할 것, 별 보기 좋은 날 고르는 법, 스마트폰으로 별 사진 찍는 법을 모았어요.",
  h1: "별 보기 안내",
  lead: "별을 처음 보러 가면 무엇부터 확인해야 할지 막막해요. 언제 어디로 갈지, 무엇을 챙길지, 가서 무엇을 할지 순서대로 적었어요.",
} as const

export function guidePath(slug: string): string {
  return `${GUIDE_INDEX_PATH}/${slug}`
}

export function findGuide(slug: string): Guide | null {
  return GUIDES.find((guide) => guide.slug === slug) ?? null
}

/** 그 안내를 뺀 나머지 안내. 페이지 아래의 "다른 안내"다 */
export function otherGuides(slug: string): Guide[] {
  return GUIDES.filter((guide) => guide.slug !== slug)
}
