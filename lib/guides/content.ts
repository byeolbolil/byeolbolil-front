/**
 * 별 보기 안내의 글. 앱 안의 두 시트("처음 별 보러 간다면", "별 사진 찍기")와 `/guide` 아래 페이지가 이 파일의 글을 함께 쓴다.
 * 시트의 문구를 고치면 페이지도 같이 바뀐다. 페이지는 시트보다 길게 풀어 쓰지만 시트와 다른 말을 하지 않는다.
 *
 * 숫자는 새로 정하지 않는다. 모두 앱에 이미 있는 글이나 백엔드 저장소의 `docs/SCORING.md`에서 왔다.
 * - 구름 30%, 20%, 맑은 시간 3시간과 2시간, 새벽 2시, 달 25%와 반달 약 9%, 태양 고도 12°와 18°, 하늘 밝기 10배,
 *   습도 80%, 예보 오차 73%에서 58%: `lib/tonight/sources.ts`("추천 기준과 출처")와 SCORING.md의 같은 항목
 * - 눈이 어둠에 익는 5~8분과 40분: 같은 파일의 "눈이 어둠에 익는 시간"(Kalloniatis & Luu, Webvision)
 * - 촬영 설정(ISO, 셔터, 색온도, 노출, 타이머): 별 사진 찍기 시트에 있던 값. 시트는 예전 촬영 가이드 페이지에서 옮겼다
 * - 달빛 달력의 6주: 달빛 달력 시트(백엔드 `/moon`이 여섯 주를 준다)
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
  settings: ReadonlyArray<readonly [string, string]>
  note: string
}

/** 휴대폰마다 다른 설정. 값은 예전 촬영 가이드 페이지에서 옮겼다 */
export const PHOTO_PHONES: Readonly<Record<Phone, PhonePhotoGuide>> = {
  galaxy: {
    label: "갤럭시",
    steps: ["카메라 앱의 더보기에서 Expert RAW를 열어요", "위쪽의 천체 사진을 켜요", "삼각대에 세우고 찍어요. 몇 분 동안 여러 장을 찍어 합쳐요"],
    settings: [
      ["ISO", "800 ~ 3200"],
      ["셔터", "10 ~ 20초"],
      ["초점", "수동, 무한대(∞)"],
      ["화이트밸런스", "3800 ~ 4500K"],
      ["파일", "RAW"],
    ],
    note: "천체 사진 모드가 없는 기종은 프로 모드에서 위 값으로 찍어요. 셔터를 20초 넘게 열면 별이 길게 늘어나요.",
  },
  iphone: {
    label: "아이폰",
    steps: ["어두운 곳에서 카메라를 켜면 야간 모드가 저절로 켜져요", "위쪽의 야간 모드 아이콘을 눌러 노출을 가장 길게 해요", "삼각대에 세우고 찍어요. 손으로 들면 10초까지만 돼요"],
    settings: [
      ["노출", "최대 30초 (삼각대)"],
      ["앱", "Halide, ProCamera, NightCap"],
      ["앱 설정", "ISO 1600 ~ 3200, 15 ~ 30초, 초점 무한대, RAW"],
    ],
    note: "기본 카메라로도 충분히 찍혀요. 더 다듬고 싶을 때 앱을 써요.",
  },
}

export const PHOTO_BRING: readonly string[] = [
  "삼각대. 없으면 바닥에 휴대폰을 세워 둬도 돼요",
  "2~10초 타이머. 누를 때 휴대폰이 흔들려요",
  "휴대폰 케이스는 빼요. 렌즈 가장자리를 가리기도 해요",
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

/** 글 한 덩이. 문단, 점 목록, 순서 목록, 제목과 설명이 붙은 안내 목록, 이름과 값의 표 */
export type GuideBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: readonly string[] }
  | { kind: "steps"; items: readonly string[] }
  | { kind: "tips"; items: readonly GuideTip[] }
  | { kind: "table"; rows: ReadonlyArray<readonly [string, string]> }
  | { kind: "note"; text: string }

/** 절 끝에서 그 물음에 답하는 곳으로 가는 줄. 앱의 화면이나 다른 둘러보기 페이지다 */
export interface GuideLink {
  href: string
  label: string
  sub: string
}

export interface GuideSection {
  id: string
  heading: string
  blocks: readonly GuideBlock[]
  links?: readonly GuideLink[]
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
  sections: readonly GuideSection[]
}

export const SITE_NAME = "별볼일"
export const GUIDE_INDEX_PATH = "/guide"

const TONIGHT: GuideLink = { href: "/", label: "오늘 밤 추천", sub: "그 밤 별 보기 좋은 곳을 순서대로 보여 줘요" }

export const GUIDES: readonly Guide[] = [
  {
    slug: "first-night",
    title: `처음 별 보러 갈 때 확인할 것: 구름, 달, 장소, 준비물 | ${SITE_NAME}`,
    description:
      "별 보러 처음 가는 사람이 확인할 것을 정하는 순서대로 적었어요. 구름과 달, 하늘이 어두운 곳, 어두워지는 시간, 옷과 준비물, 눈이 어둠에 익는 시간, 빨간 불빛, 밤길까지요.",
    h1: "처음 별 보러 간다면",
    lead: "별 보는 방법 자체는 어렵지 않아요. 맑은 밤에, 달이 없을 때, 불빛에서 먼 곳으로 가서, 눈이 어둠에 익을 때까지 기다리면 돼요. 처음이라 확인할 게 낯설 뿐이에요. 가기 전에 정할 것부터 도착해서 할 일까지 정하는 순서대로 적었어요.",
    summary: "구름, 달, 어두운 곳, 시간, 옷, 빨간 불빛, 밤길까지 처음 가는 날 확인할 것",
    sections: [
      {
        id: "clouds",
        heading: "구름부터 봐요",
        blocks: [
          { kind: "p", text: "별 보기는 구름이 거의 다 정해요. 다른 조건이 다 좋아도 구름이 덮으면 아무것도 안 보여요. 날씨 앱의 맑음 한 단어보다, 밤 시간마다 구름이 몇 %인지를 봐요." },
          { kind: "p", text: "별볼일은 구름이 30% 이하인 시간을 맑은 시간으로 쳐요. 맑은 시간이 3시간 이상 이어지는 곳은 \"별 보기 아주 좋아요\", 2시간 이상이면 \"별 보기 좋아요\"로 올려요." },
          { kind: "p", text: "구름 예보는 먼 날일수록 자주 빗나가요. 며칠 뒤의 밤은 참고로만 보고, 가는 날 한 번 더 확인해요." },
        ],
        links: [TONIGHT, { href: "/weekend", label: "이번 주말", sub: "금요일과 토요일 밤에 갈 만한 곳" }],
      },
      {
        id: "moon",
        heading: "달이 언제 뜨는지 봐요",
        blocks: [
          { kind: "p", text: "밝은 달은 하늘 전체를 밝혀서 희미한 별과 은하수를 지워요. 보름 무렵에는 밤새 달이 떠 있고, 그믐 무렵에는 밤새 없어요. 그 사이에는 달이 뜨기 전이나 진 뒤에 달 없는 시간이 생겨요." },
          { kind: "p", text: "반달이라고 보름달의 절반만큼 밝지는 않아요. 반달의 밝기는 보름달의 약 9%예요. 그래도 처음이라면 달 없는 시간에 맞춰 가는 게 가장 확실해요." },
          { kind: "p", text: "별볼일은 보름달 밝기의 25% 이상인 달이 추천 시간의 절반 넘게 떠 있으면 등급을 한 단계 낮추고 달이 밝다고 알려 드려요." },
        ],
        links: [{ href: "/", label: "달빛 달력", sub: "장소 화면의 달빛 달력에서 앞으로 6주의 달 없는 시간을 봐요" }],
      },
      {
        id: "dark-place",
        heading: "불빛에서 먼 곳으로 가요",
        blocks: [
          { kind: "p", text: "도시의 불빛은 하늘에 번져서 별을 가려요. 시내에서는 밝은 별과 별자리만 보이고, 불빛에서 멀어질수록 보이는 별이 늘어요. 인공 불빛 때문에 하늘이 자연 밤하늘의 10배 넘게 밝으면 은하수는 안 보여요." },
          { kind: "p", text: "한국은 어두운 곳이 많지 않아요. 그래서 별볼일은 장소마다 국내 땅에서 몇 번째로 어두운지를 \"국내 상위 몇 %\"로 함께 적어요. 산이 도시 쪽을 가려 주는 곳은 불빛이 눈에 곧바로 들어오지 않아서 더 좋아요." },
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
        blocks: [
          { kind: "p", text: "해가 진 직후에는 하늘이 아직 밝아요. 해가 지평선 아래 12°보다 내려가야 밝은 별과 별자리가 잘 보이고, 18° 아래로 내려가 남은 햇빛이 다 사라져야 은하수처럼 희미하게 퍼진 것이 보여요. 낮이 긴 여름에는 그만큼 늦게 어두워져요." },
          { kind: "p", text: "새벽까지 있기 어렵다면 이른 시간에 맑은 밤을 골라요. 별볼일은 처음 가는 사람도 무리 없이 다녀오도록 새벽 2시 전의 맑은 시간을 먼저 추천해요. 설정에서 바꿀 수 있어요." },
        ],
        links: [{ href: "/", label: "오늘 밤 추천", sub: "장소 화면의 밤 띠에서 시간마다 어두운지와 맑은지를 봐요" }],
      },
      {
        id: "gear",
        heading: "옷과 챙길 것",
        blocks: [
          { kind: "tips", items: [tip(FIRST_NIGHT_BEFORE, "layers"), tip(FIRST_NIGHT_BEFORE, "mat")] },
          { kind: "p", text: "손전등은 빨간 셀로판을 붙여서 가져가요. 휴대폰 손전등은 너무 밝아요. 따뜻한 마실 것이 있으면 오래 버티기 좋아요." },
          { kind: "p", text: "습한 밤에는 돗자리와 옷, 렌즈에 이슬이 맺혀요. 별볼일은 추천 시간의 습도가 80% 이상이면 장소 카드에 \"이슬 주의\"를 적어요. 그런 밤에는 깔개 밑에 비닐을 한 장 깔고, 렌즈 닦을 천을 챙겨요." },
        ],
        links: [{ href: "/", label: "오늘 밤 추천", sub: "이슬이 맺힐 밤은 장소 카드에 이슬 주의로 적혀 있어요" }],
      },
      {
        id: "eyes",
        heading: "눈이 어둠에 익게 두어요",
        blocks: [
          { kind: "tips", items: [tip(FIRST_NIGHT_THERE, "eyes")] },
          { kind: "p", text: "어둠에 들어가고 5~8분이 지나면 눈이 한 번 크게 예민해지고, 다 익는 데는 40분쯤 걸려요. 별볼일이 3시간 이상 맑은 밤을 가장 좋게 치는 것도, 이 시간을 빼고도 2시간 넘게 볼 수 있게 하려는 거예요." },
          { kind: "tips", items: [tip(FIRST_NIGHT_THERE, "torch"), PHONE_SCREEN_TIP] },
          { kind: "p", text: "별볼일에는 화면 전체를 빨갛게 바꾸는 적색 화면이 있어요. 관측지에 도착하기 전에 켜 두면 화면을 봐도 눈이 덜 부셔요." },
        ],
        links: [{ href: "/", label: "적색 화면", sub: "설정의 적색 화면을 켜면 화면이 붉게 바뀌어요" }],
      },
      {
        id: "getting-there",
        heading: "가는 길과 밤길",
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
      "별 보기 좋은 날은 구름, 달, 하늘의 어둠이 함께 정해요. 별볼일이 밤마다 매기는 등급이 무엇을 보고 정해지는지, 예보는 며칠 뒤까지 믿을 만한지 적었어요.",
    h1: "별 보기 좋은 날 고르는 법",
    lead: "별 보기 좋은 날은 세 가지가 맞아야 해요. 구름이 없고, 달이 없고, 하늘이 어두워야 해요. 별볼일은 장소마다 밤을 한 시간씩 나눠 이 셋을 보고 등급을 매겨요. 등급이 무엇을 보고 정해지는지 알면 어느 날 가면 좋을지 스스로 고를 수 있어요.",
    summary: "구름, 달, 어둠으로 정하는 등급을 읽는 법과 예보를 믿을 수 있는 날",
    sections: [
      {
        id: "grades",
        heading: "등급은 네 가지예요",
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
        blocks: [
          { kind: "p", text: "하늘의 30% 넘게 구름이 덮으면 별을 보기 어려워요. 별볼일은 구름이 30% 이하인 시간만 맑은 시간으로 세고, 그 안에서 20% 미만이면 \"구름 거의 없음\", 그 위면 \"구름 조금\"으로 나눠 불러요." },
          { kind: "p", text: "맑은 시간이 밤에 몇 번 끊겨 있으면 그 가운데 가장 좋은 구간을 추천 시간으로 골라요. 새벽 2시 뒤의 맑은 시간은 절반으로 쳐서, 같은 값이면 이른 시간을 앞에 둬요." },
        ],
        links: [{ href: "/", label: "오늘 밤 추천", sub: "장소 카드에 추천 시간과 그 시간의 구름이 적혀 있어요" }],
      },
      {
        id: "darkness",
        heading: "어두운 시간만 세요",
        blocks: [
          { kind: "p", text: "해가 지평선 아래 12°보다 낮은 시간부터 어두운 시간으로 세요. 이때부터 대부분의 사람에게 하늘이 어둡게 느껴지고 밝은 별과 별자리가 잘 보여요. 은하수처럼 희미하게 퍼진 것은 18° 아래로 내려가야 잘 보여서, 12°와 18° 사이의 시간은 같은 등급 안에서 순서를 정할 때 조금 낮게 쳐요." },
        ],
      },
      {
        id: "moon",
        heading: "밝은 달은 한 단계 낮춰요",
        blocks: [
          { kind: "p", text: "달빛은 빛나는 면적만큼 밝지 않아요. 반달은 면적이 절반이지만 밝기는 보름달의 약 9%예요. 별볼일은 달이 차고 기운 정도로 보름 대비 밝기를 계산해요." },
          { kind: "p", text: "보름 대비 밝기가 25% 이상인 달이 추천 시간의 절반 넘게 떠 있으면 등급을 한 단계 낮춰요. 25%라는 경계는 별볼일이 정한 값이에요." },
        ],
        links: [{ href: "/", label: "달빛 달력", sub: "장소 화면의 달빛 달력에서 앞으로 6주의 달 없는 시간을 봐요" }],
      },
      {
        id: "sky",
        heading: "하늘이 밝은 곳은 한계가 있어요",
        blocks: [
          { kind: "p", text: "하늘 밝기는 인공 불빛이 하늘 전체를 자연 밤하늘의 몇 배로 밝히는지로 재요. 10배가 넘는 하늘에서는 은하수가 안 보여서, 맑은 밤이어도 \"별 보기 아쉬워요\"까지만 줘요. 서 있는 곳 바로 주변이 밝은 곳도 같이 낮춰요." },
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
        ],
        links: [
          { href: "/", label: "광해 지도", sub: "지도를 열면 처음 보이는 그림이에요. 푸른빛이 진할수록 하늘이 어두운 곳이에요" },
          { href: "/spots", label: "지역별 명소", sub: "관측지마다 하늘 밝기를 적었어요" },
        ],
      },
      {
        id: "forecast",
        heading: "예보는 가까운 날일수록 맞아요",
        blocks: [
          { kind: "p", text: "구름 예보의 오차가 30% 안에 들 확률은 먼 날의 예보일수록 73%에서 58%로 떨어져요. 별볼일은 모레부터 사흘 뒤까지의 밤에는 \"예보는 바뀔 수 있어요\"를 함께 적고, 그보다 먼 밤은 날짜 칸의 별을 흐리게 그려요. 이번 주의 좋은 밤을 미리 골라 두고, 가는 날 다시 확인해요." },
        ],
        links: [{ href: "/weekend", label: "이번 주말", sub: "금요일과 토요일 밤에 갈 만한 곳" }],
      },
      {
        id: "milky-way",
        heading: "은하수와 유성우는 따로 적어요",
        blocks: [
          { kind: "p", text: "은하수의 밝은 중심이 지평선에서 10°보다 높이 있고 하늘이 완전히 어두운 동안을 장소 카드에 \"은하수 보여요\"로 적어요. 하늘이 밝아 은하수가 안 보이는 곳에서는 적지 않아요. 유성우와 월식은 한국천문연구원이 발표하는 것을 싣고, 그 밤에 그 자리에서 언제 보이는지 적어요." },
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
    sections: [
      {
        id: "bring",
        heading: "챙길 것",
        blocks: [{ kind: "list", items: PHOTO_BRING }],
      },
      {
        id: "galaxy",
        heading: "갤럭시",
        blocks: [
          { kind: "steps", items: PHOTO_PHONES.galaxy.steps },
          { kind: "table", rows: PHOTO_PHONES.galaxy.settings },
          { kind: "note", text: PHOTO_PHONES.galaxy.note },
        ],
      },
      {
        id: "iphone",
        heading: "아이폰",
        blocks: [
          { kind: "steps", items: PHOTO_PHONES.iphone.steps },
          { kind: "table", rows: PHOTO_PHONES.iphone.settings },
          { kind: "note", text: PHOTO_PHONES.iphone.note },
        ],
      },
      {
        id: "after",
        heading: "찍고 나서",
        blocks: [{ kind: "p", text: PHOTO_AFTER }],
      },
      {
        id: "mistakes",
        heading: "자주 하는 실수",
        blocks: [{ kind: "list", items: PHOTO_MISTAKES }],
      },
      {
        id: "when",
        heading: "찍기 좋은 밤",
        blocks: [
          { kind: "p", text: "사진도 맨눈과 같아요. 구름 없고 달 없는 밤에, 하늘이 어두운 곳에서 잘 찍혀요. 찍는 동안에는 화면 밝기를 낮추고, 옆에서 찍는 사람이 있으면 손전등과 전조등을 조심해요." },
        ],
        links: [TONIGHT],
      },
    ],
  },
]

export const GUIDE_INDEX = {
  title: `별 보는 방법: 처음 가는 날부터 스마트폰 별 사진까지 | ${SITE_NAME}`,
  description: "처음 별 보러 가는 날 확인할 것, 별 보기 좋은 날 고르는 법, 스마트폰으로 별 사진 찍는 법을 모았어요.",
  h1: "별 보기 안내",
  lead: "별을 처음 보러 가면 확인할 게 낯설어요. 언제 어디로 갈지, 무엇을 챙길지, 가서 무엇을 할지 순서대로 적었어요.",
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
