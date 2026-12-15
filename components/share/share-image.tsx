/**
 * 공유 주소의 미리보기 카드(1200×630). `next/og`의 ImageResponse로 그린다. 서버에서만 쓴다.
 *
 * 한글 글꼴: ImageResponse(Satori)는 woff2를 읽지 못하고 기본 글꼴에 한글이 없다. 글꼴 파일을 저장소에 두면 한 벌에
 * 수 MB라, Google Fonts에 카드에 쓰는 글자만 담은 글꼴을 달라고 해서(`text=`) 받는다. 수십 KB이고 한 시간에 한 번이다.
 * 받지 못하면 글꼴 없이 그린다(한글이 빈칸으로 나온다). 카드 PNG는 100KB 안팎이라 메신저의 이미지 크기 제한(카카오톡 5MB)과
 * 거리가 멀다.
 */
import { ImageResponse } from "next/og"
import { cardDateText, loadShareCard, SHARE_REVALIDATE_SECONDS, SITE_DESCRIPTION, SITE_NAME, tonightAt, type ShareCard } from "@/lib/tonight/share-card"
import type { Entry } from "@/lib/tonight/share-url"
import { moonLitPath } from "@/lib/tonight/moon"
import type { RecommendationLevel } from "@/lib/tonight/types"
import { levelStars } from "@/lib/tonight/wording"

export const SHARE_IMAGE_SIZE = { width: 1200, height: 630 }

export const BG = "#030511"
export const INK = "#f4f1e8"
export const INK_2 = "#c3c7d9"
export const INK_3 = "#8d92aa"
export const STAR = "#f2d77a"

export const LEVEL_COLOR: Record<RecommendationLevel, string> = {
  STRONG: STAR,
  GOOD: "#d9cf9a",
  MAYBE: INK_2,
  NO: INK_3,
}

type FontWeight = 400 | 700

/** Google Fonts에서 `text`의 글자만 담은 Noto Sans KR을 받는다. 오래된 브라우저처럼 물으면 TTF 주소를 준다 */
export async function loadFont(text: string, weight: FontWeight): Promise<ArrayBuffer | null> {
  try {
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@${weight}&text=${encodeURIComponent(text)}`,
      { next: { revalidate: SHARE_REVALIDATE_SECONDS }, signal: AbortSignal.timeout(4000) },
    ).then((response) => response.text())
    const url = /src: url\((.+?)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1]
    if (!url) return null
    const font = await fetch(url, { signal: AbortSignal.timeout(4000) })
    return font.ok ? font.arrayBuffer() : null
  } catch {
    return null
  }
}

export function Moon({ fraction, waxing, size = 44 }: { fraction: number; waxing: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44">
      <circle cx="22" cy="22" r="20" fill="#2a2f45" />
      <path d={moonLitPath(22, 22, 20, fraction, waxing)} fill="#e9e4cf" />
    </svg>
  )
}

export function Stars({ level, size = 34 }: { level: RecommendationLevel; size?: number }) {
  const filled = levelStars(level)
  return (
    <div style={{ display: "flex", gap: Math.round(size / 6) }}>
      {[0, 1, 2].map((index) => (
        <svg key={index} width={size} height={size} viewBox="0 0 24 24">
          <path
            d="M12,1 L14.7,8.3 L22.5,8.6 L16.4,13.4 L18.5,21 L12,16.6 L5.5,21 L7.6,13.4 L1.5,8.6 L9.3,8.3 Z"
            fill={index < filled ? STAR : "#2a2f45"}
          />
        </svg>
      ))}
    </div>
  )
}

/** 카드 맨 위의 별과 서비스 이름 */
export function CardBrand() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700, color: STAR }}>
      <svg width="34" height="34" viewBox="-10 -10 20 20">
        <path d="M0,-9 L2.2,-2.2 L9,0 L2.2,2.2 L0,9 L-2.2,2.2 L-9,0 L-2.2,-2.2 Z" fill={STAR} />
      </svg>
      {SITE_NAME}
    </div>
  )
}

/** 카드의 배경. 오른쪽 위가 조금 밝은 밤하늘이다 */
export const CARD_BACKGROUND = `radial-gradient(circle at 80% 0%, #1b2246 0%, ${BG} 60%)`

/** 다 그린 카드만 한 시간 캐시한다. 덜 그린 카드(값이나 글꼴을 받지 못한 카드)는 캐시하지 않는다 */
export function cardCacheControl(complete: boolean): string {
  return complete ? `public, max-age=${SHARE_REVALIDATE_SECONDS}, s-maxage=${SHARE_REVALIDATE_SECONDS}` : "no-store"
}

/** 카드의 글꼴. 굵은 글자와 보통 글자를 따로, 카드에 쓰는 글자만 받는다. 받지 못한 것은 빠진다 */
export async function cardFonts(bold: string, regular: string) {
  const [boldFont, regularFont] = await Promise.all([loadFont(bold, 700), loadFont(regular, 400)])
  return {
    complete: Boolean(boldFont && regularFont),
    fonts: [
      ...(boldFont ? [{ name: "Noto Sans KR", data: boldFont, weight: 700 as const, style: "normal" as const }] : []),
      ...(regularFont ? [{ name: "Noto Sans KR", data: regularFont, weight: 400 as const, style: "normal" as const }] : []),
    ],
  }
}

export async function shareImage(card: ShareCard): Promise<ImageResponse> {
  const dateText = cardDateText(card.date)
  const name = card.name ?? SITE_NAME
  const forecastLine = card.issuedAt ? `${card.issuedAt} 예보` : null
  const detail = card.closed
    ? "이날 밤은 길이 막혀 있어요"
    : card.levelText
      ? null
      : SITE_DESCRIPTION
  const bold = [SITE_NAME, name, card.levelText ?? ""].join("")
  const regular = [dateText, card.window ? `${card.window} 맑아요` : "", card.moon?.name ?? "", forecastLine ?? "", detail ?? "", "byeolbolil.com"].join("")
  const [boldFont, regularFont] = await Promise.all([loadFont(bold, 700), loadFont(regular, 400)])
  // 예보나 글꼴을 받지 못해 덜 그린 카드는 캐시하지 않는다. 한 시간 동안 이름과 날짜만 있는 카드나 한글이 빈칸인 카드가
  // 나가지 않게 하려는 것이다. 겨울 통제로 평가가 없는 밤은 받은 그대로라 캐시한다
  const complete = Boolean(boldFont && regularFont && (card.levelText || card.closed))
  const fonts = [
    ...(boldFont ? [{ name: "Noto Sans KR", data: boldFont, weight: 700 as const, style: "normal" as const }] : []),
    ...(regularFont ? [{ name: "Noto Sans KR", data: regularFont, weight: 400 as const, style: "normal" as const }] : []),
  ]

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: `radial-gradient(circle at 80% 0%, #1b2246 0%, ${BG} 60%)`,
          color: INK,
          fontFamily: "Noto Sans KR",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700, color: STAR }}>
          <svg width="34" height="34" viewBox="-10 -10 20 20">
            <path d="M0,-9 L2.2,-2.2 L9,0 L2.2,2.2 L0,9 L-2.2,2.2 L-9,0 L-2.2,-2.2 Z" fill={STAR} />
          </svg>
          {SITE_NAME}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 34, color: INK_2 }}>{dateText}</div>
          <div style={{ fontSize: name.length > 14 ? 64 : 80, fontWeight: 700, lineHeight: 1.15 }}>{name}</div>
          {card.level && card.levelText ? (
            <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: 8 }}>
              <Stars level={card.level} />
              <div style={{ fontSize: 46, fontWeight: 700, color: LEVEL_COLOR[card.level] }}>{card.levelText}</div>
            </div>
          ) : null}
          {detail ? <div style={{ fontSize: 34, color: INK_2 }}>{detail}</div> : null}
          {card.window || card.moon ? (
            <div style={{ display: "flex", alignItems: "center", gap: 28, fontSize: 34, color: INK_2 }}>
              {card.window ? <div>{`${card.window} 맑아요`}</div> : null}
              {card.moon ? (
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <Moon fraction={card.moon.illuminatedFraction} waxing={card.moon.waxing} />
                  {card.moon.name}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: INK_3 }}>
          <div>{forecastLine ?? ""}</div>
          <div>byeolbolil.com</div>
        </div>
      </div>
    ),
    {
      ...SHARE_IMAGE_SIZE,
      fonts,
      headers: { "Cache-Control": complete ? `public, max-age=${SHARE_REVALIDATE_SECONDS}, s-maxage=${SHARE_REVALIDATE_SECONDS}` : "no-store" },
    },
  )
}

/** 공유 주소의 카드. 깨진 주소면 서비스 이름과 오늘 밤만 그린다 */
export async function shareOgImage(entry: Entry | null): Promise<ImageResponse> {
  if (!entry) return shareImage({ name: null, date: tonightAt(new Date()) })
  return shareImage(await loadShareCard(entry))
}
