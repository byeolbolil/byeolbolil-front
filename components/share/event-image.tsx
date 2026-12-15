/**
 * 천문 현상 페이지(`/events/{id}`)의 미리보기 카드. 공유 카드(`share-image.tsx`)와 같은 바탕, 글꼴,
 * 캐시 규칙을 쓴다. 값을 받지 못해 덜 그린 카드는 캐시하지 않는다(`no-store`).
 */
import { ImageResponse } from "next/og"
import { eventNightText, lookupEvent, loadEventList } from "@/lib/tonight/event-page"
import { moonPhaseName } from "@/lib/tonight/moon"
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/tonight/share-card"
import { zhrText } from "@/lib/tonight/sky-events"
import { CARD_BACKGROUND, CardBrand, cardCacheControl, cardFonts, INK, INK_2, INK_3, LEVEL_COLOR, Moon, SHARE_IMAGE_SIZE } from "./share-image"

export const SITE_HOST = "byeolbolil.com"

/** 현상 하나의 카드. 이름, 보는 밤, 달, ZHR. 현상을 찾지 못하면 서비스 이름과 한 줄 문구만 그린다 */
export async function eventOgImage(id: string): Promise<ImageResponse> {
  const list = await loadEventList()
  const found = list ? lookupEvent(list, id) : null
  const item = found?.kind === "upcoming" ? found.item : null
  const kind = item ? (item.event.type === "METEOR_SHOWER" ? "유성우" : "월식") : "천문 현상"
  const name = item?.event.name ?? SITE_NAME
  const when = item ? eventNightText(item.night, list?.startDate) : SITE_DESCRIPTION
  const moon = item?.moon ? moonPhaseName(item.moon) : null
  const zhr = item?.event.zhr !== undefined ? zhrText(item.event.zhr) : null
  const { complete, fonts } = await cardFonts([SITE_NAME, name].join(""), [kind, when, moon ?? "", zhr ?? "", SITE_HOST].join(""))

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
          background: CARD_BACKGROUND,
          color: INK,
          fontFamily: "Noto Sans KR",
        }}
      >
        <CardBrand />
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 34, color: INK_3 }}>{kind}</div>
          <div style={{ fontSize: name.length > 12 ? 68 : 80, fontWeight: 700, lineHeight: 1.15 }}>{name}</div>
          <div style={{ fontSize: 38, color: LEVEL_COLOR.STRONG }}>{when}</div>
          {moon || zhr ? (
            <div style={{ display: "flex", alignItems: "center", gap: 28, fontSize: 32, color: INK_2 }}>
              {item?.moon ? (
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <Moon fraction={item.moon.illuminatedFraction} waxing={item.moon.waxing} />
                  {moon}
                </div>
              ) : null}
              {zhr ? <div>{zhr}</div> : null}
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", fontSize: 26, color: INK_3 }}>{SITE_HOST}</div>
      </div>
    ),
    { ...SHARE_IMAGE_SIZE, fonts, headers: { "Cache-Control": cardCacheControl(complete && item !== null) } },
  )
}
