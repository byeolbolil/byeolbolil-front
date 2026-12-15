/**
 * 별 보기 안내 페이지의 사진(`public/guide/`). 앱의 하늘 사진(`lib/tonight/photos.ts`)과 같은 규칙을 따른다. 재사용이 허락된
 * 자료만 내려받아 직접 서빙하고, 작가와 라이선스를 사진 아래에 적고 원본 페이지로 잇는다. 위키미디어 공용 사진은 공용 서버가
 * 줄여 준 것을 WebP로 다시 저장해 크기만 줄였고, 자르거나 보정하지 않았다(CC BY-SA는 고친 것도 같은 조건으로 공개해야 한다).
 * 위치 정보(EXIF)는 남기지 않았다. 라이선스와 작가는 2026-12-15에(`photo-iphone-*`는 2026-12-16에) 공용의 파일 페이지와
 * 그 위키 문서에서 확인했다. 아이폰 사진의 기종과 노출도 그 문서의 설명이나 촬영 정보에 적힌 것이다.
 *
 * 광해 지도 그림은 사진이 아니라 앱의 광해 지도 레이어 세 장(`public/map/`, VIIRS 2024에서 `scripts/render_light_layers.py`가
 * 만든 것)을 어두운 바탕에 겹쳐 한 장으로 저장한 것이다.
 *
 * `photo-galaxy-*`는 별볼일을 만든 사람이 직접 찍어 별볼일 후기에 올린 사진과 영상이다. 천체 사진은 아래쪽 검은 땅을 잘랐고,
 * 나머지는 크기만 줄였다. 천체 인물 사진은 모두 뒤돌아 있어 얼굴이 나오지 않는다.
 */
import type { GuideFigureId } from "./content"

export interface GuidePhoto {
  /** 넓은 화면용 */
  src: string
  width: number
  height: number
  /** 좁은 화면용. 같은 사진을 더 작게 줄인 것 */
  small: { src: string; width: number }
  /** 소리 없는 짧은 영상이면 그 주소. `src`는 누르기 전에 보이는 장면이다 */
  video?: string
  /** 화면에 적는 작가와 라이선스 */
  credit: string
  /** 원본 페이지. 우리가 만든 그림이나 별볼일 후기의 사진이면 없다 */
  url?: string
}

export type GuidePhotoId = Extract<GuideFigureId, `photo-${string}`>

export const GUIDE_PHOTOS: Readonly<Record<GuidePhotoId, GuidePhoto>> = {
  "photo-stargazer": {
    src: "/guide/stargazer-milky-way.webp",
    width: 1280,
    height: 853,
    small: { src: "/guide/stargazer-milky-way-640.webp", width: 640 },
    credit: "Giles Laurent, CC BY-SA 4.0",
    url: "https://commons.wikimedia.org/wiki/File:018_Human_looking_at_the_stars_during_Perseids_with_the_Milky_Way_in_the_background_Photo_by_Giles_Laurent.jpg",
  },
  "photo-country-city": {
    src: "/guide/country-vs-city.webp",
    width: 972,
    height: 1296,
    small: { src: "/guide/country-vs-city-640.webp", width: 640 },
    credit: "Jeremy Stanley, CC BY 2.0",
    url: "https://commons.wikimedia.org/wiki/File:Light_pollution_country_versus_city.png",
  },
  "photo-light-map": {
    src: "/guide/korea-light-map.webp",
    width: 720,
    height: 793,
    small: { src: "/guide/korea-light-map.webp", width: 720 },
    credit: "별볼일, 자료 VIIRS 2024",
  },
  "photo-taegisan": {
    src: "/guide/taegisan-milky-way.webp",
    width: 1200,
    height: 811,
    small: { src: "/guide/taegisan-milky-way-640.webp", width: 640 },
    credit: "INSOLMAE 이원웅, CC BY-SA 3.0",
    url: "https://commons.wikimedia.org/wiki/File:%EB%B0%A4%ED%95%98%EB%8A%98%EC%9D%98_%EC%9D%80%ED%95%98%EC%88%98.jpg",
  },
  "photo-phone": {
    src: "/guide/phone-milky-way.webp",
    width: 900,
    height: 1200,
    small: { src: "/guide/phone-milky-way-480.webp", width: 480 },
    credit: "Aruncmohan1987, CC BY 4.0",
    url: "https://commons.wikimedia.org/wiki/File:Milky_Way_using_android_phone_camera.jpg",
  },
  "photo-galaxy-astro": {
    src: "/guide/galaxy-astro.webp",
    width: 1200,
    height: 800,
    small: { src: "/guide/galaxy-astro-640.webp", width: 640 },
    credit: "별볼일 후기, NCOOKIE",
  },
  "photo-galaxy-portrait": {
    src: "/guide/galaxy-astro-portrait.webp",
    width: 900,
    height: 1200,
    small: { src: "/guide/galaxy-astro-portrait-480.webp", width: 480 },
    credit: "별볼일 후기, NCOOKIE",
  },
  "photo-galaxy-trails": {
    src: "/guide/galaxy-star-trails.webp",
    width: 810,
    height: 1440,
    small: { src: "/guide/galaxy-star-trails-480.webp", width: 480 },
    video: "/guide/galaxy-star-trails.mp4",
    credit: "별볼일 후기, NCOOKIE",
  },
  "photo-iphone-milky-way": {
    src: "/guide/iphone-milky-way.webp",
    width: 1280,
    height: 960,
    small: { src: "/guide/iphone-milky-way-640.webp", width: 640 },
    credit: "Brucewaters, CC BY-SA 4.0",
    url: "https://commons.wikimedia.org/wiki/File:Southern_Milky_Way_over_Killarney_Provincial_Park_-_KPPO.tif",
  },
  "photo-iphone-cottage": {
    src: "/guide/iphone-cottage.webp",
    width: 720,
    height: 1280,
    small: { src: "/guide/iphone-cottage-480.webp", width: 480 },
    credit: "Cathymosk, CC BY-SA 4.0",
    url: "https://commons.wikimedia.org/wiki/File:Irish_Cottage_under_the_Milky_Way_and_Meteor_Shower.jpg",
  },
  "photo-iphone-maine": {
    src: "/guide/iphone-maine.webp",
    width: 768,
    height: 1024,
    small: { src: "/guide/iphone-maine-480.webp", width: 480 },
    credit: "Melbornico, CC BY 4.0",
    url: "https://commons.wikimedia.org/wiki/File:The_Milky_Way_from_Maine.jpg",
  },
}

export function isGuidePhoto(id: GuideFigureId): id is GuidePhotoId {
  return id.startsWith("photo-")
}
