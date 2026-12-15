/** 다가오는 천문 현상의 모음(`/events`). 보라고 권하는 밤의 순서이고, 줄마다 현상 페이지로 잇는다 */
import { SeoPage, SeoRow } from "@/components/seo/seo-page"
import type { EventListItem } from "@/lib/tonight/event-page"

export function EventsPage({ items }: { items: EventListItem[] | null }) {
  return (
    <SeoPage section="events" className="events-page">
      <h1>천문 현상</h1>
      {items === null ? (
        <p className="calm">천문 현상을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.</p>
      ) : items.length > 0 ? (
        <ul className="rows">
          {items.map((item) => (
            <SeoRow key={item.href} href={item.href} name={item.name} sub={item.sub} />
          ))}
        </ul>
      ) : (
        <p className="calm">다가오는 유성우와 월식이 아직 없어요. 한국천문연구원이 다음 해의 현상을 발표하면 여기에 생겨요.</p>
      )}
    </SeoPage>
  )
}
