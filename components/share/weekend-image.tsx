/**
 * 이번 주말(`/weekend`)의 카드. 1200×630은 미리보기와 SNS 글에, 1080×1080은 인스타그램 피드에 올린다. 공유 카드와 같은
 * 바탕, 글꼴, 캐시 규칙을 쓰고, 두 밤의 추천을 다 받지 못한 카드는 캐시하지 않는다.
 */
import { ImageResponse } from "next/og"
import { SITE_NAME } from "@/lib/tonight/share-card"
import { loadWeekend, type WeekendNight, type WeekendView } from "@/lib/tonight/weekend"
import { SITE_HOST } from "./event-image"
import { CARD_BACKGROUND, CardBrand, cardCacheControl, cardFonts, INK, INK_2, INK_3, SHARE_IMAGE_SIZE, Stars } from "./share-image"

export const WEEKEND_SQUARE_SIZE = { width: 1080, height: 1080 }

const WEEKEND_TITLE = "이번 주말 별 보기 좋은 곳"

function NightColumn({ night, square }: { night: WeekendNight; square: boolean }) {
  const nameSize = square ? 36 : 30
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: square ? 18 : 14, ...(square ? { width: "100%" } : { flex: 1, minWidth: 0 }) }}>
      <div style={{ fontSize: square ? 32 : 28, color: INK_2 }}>{night.dateText}</div>
      {night.places.length > 0 ? (
        night.places.map((place) => (
          <div key={place.href} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ fontSize: nameSize, fontWeight: 700, lineHeight: 1.2 }}>{place.name}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: square ? 26 : 22, color: INK_3 }}>
              <Stars level={place.level} size={square ? 26 : 22} />
              {place.window ? `${place.window} 맑아요` : ""}
            </div>
          </div>
        ))
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: nameSize, fontWeight: 700, color: INK_2 }}>{night.empty?.title ?? ""}</div>
          <div style={{ fontSize: square ? 26 : 22, color: INK_3 }}>{night.empty?.detail ?? ""}</div>
        </div>
      )}
    </div>
  )
}

/** 이번 주말 카드. `square`면 인스타그램에 올리는 1080×1080이고 두 밤을 위아래로 놓는다 */
export async function weekendOgImage(square: boolean, view?: WeekendView): Promise<ImageResponse> {
  const weekend = view ?? (await loadWeekend())
  const issued = weekend.issuedAt ? `${weekend.issuedAt} 예보` : ""
  const bold = [SITE_NAME, WEEKEND_TITLE, ...weekend.nights.flatMap((night) => [...night.places.map((place) => place.name), night.empty?.title ?? ""])].join("")
  const regular = [
    ...weekend.nights.flatMap((night) => [night.dateText, night.empty?.detail ?? "", ...night.places.map((place) => (place.window ? `${place.window} 맑아요` : ""))]),
    issued,
    SITE_HOST,
  ].join("")
  const { complete, fonts } = await cardFonts(bold, regular)
  const loaded = weekend.nights.every((night) => !night.missing)

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: square ? "72px 72px" : "56px 72px",
          background: CARD_BACKGROUND,
          color: INK,
          fontFamily: "Noto Sans KR",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: square ? 28 : 18 }}>
          <CardBrand />
          <div style={{ fontSize: square ? 56 : 46, fontWeight: 700 }}>{WEEKEND_TITLE}</div>
        </div>
        <div style={{ display: "flex", flexDirection: square ? "column" : "row", gap: 48, width: "100%" }}>
          {weekend.nights.map((night) => (
            <NightColumn key={night.date} night={night} square={square} />
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 26, color: INK_3 }}>
          <div>{issued}</div>
          <div>{SITE_HOST}</div>
        </div>
      </div>
    ),
    {
      ...(square ? WEEKEND_SQUARE_SIZE : SHARE_IMAGE_SIZE),
      fonts,
      headers: { "Cache-Control": cardCacheControl(complete && loaded) },
    },
  )
}
