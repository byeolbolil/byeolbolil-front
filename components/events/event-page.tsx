/**
 * 천문 현상 하나의 페이지(`/events/{id}`). 서버가 다 그린다. 언제 어느 밤에 보는지, 달, 유성이 나오는 쪽이 뜨는 시각,
 * 그리고 그 밤이 예보에 들어왔으면 맑을 곳을 순서대로, 아니면 하늘이 어두운 곳과 예보가 나오는 날을 적는다.
 * 값을 만드는 곳은 `lib/tonight/event-page.ts`다.
 */
import { SeoPage, SeoRow } from "@/components/seo/seo-page"
import { MeteorIcon, MoonIcon } from "@/components/tonight/icons"
import { Rating } from "@/components/tonight/rating"
import { eventFacts, eventNightShort, eventNightText, monthDay, topic, type EventAction, type EventLookup } from "@/lib/tonight/event-page"
import { eventPath, KOREA_MIDDLE, type UpcomingEvent } from "@/lib/tonight/sky-events"

/** 출처 글의 주소에 링크를 건다 */
function SourceText({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/\S+)/)
  return (
    <>
      {parts.map((part, index) =>
        /^https?:\/\//.test(part) ? (
          <a key={index} href={part} target="_blank" rel="noopener noreferrer">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  )
}

function UpcomingEventBody({ item, action, tonight }: { item: UpcomingEvent; action: EventAction; tonight?: string }) {
  const facts = eventFacts(item)
  const located = item.event.visible !== undefined || item.moon !== undefined
  const night = eventNightShort(item.night, tonight)
  const when = eventNightText(item.night, tonight)
  return (
    <>
      <div className="ev-head">
        <p className="ev-kicker">
          {item.event.type === "METEOR_SHOWER" ? <MeteorIcon /> : <MoonIcon />}
          {item.event.type === "METEOR_SHOWER" ? "유성우" : "월식"}
        </p>
        <h1>{item.event.name}</h1>
        <p className="ev-when">{when}</p>
      </div>
      <ul className="ev-facts">
        {facts.map((fact) => (
          <li key={fact.title}>
            <b>{fact.title}</b>
            <span>{fact.detail}</span>
          </li>
        ))}
      </ul>
      {located ? <p className="ev-basis">{KOREA_MIDDLE.name}에서 본 시각이에요.</p> : null}

      {action.kind === "forecast" ? (
        <section className="ev-section" aria-label="그날 밤 맑을 곳">
          <div className="sec-title">
            <h2>그날 밤 맑을 곳</h2>
          </div>
          {action.rows.length > 0 ? (
            <ul className="rows">
              {action.rows.map((row, index) => (
                <SeoRow key={row.href} href={row.href} name={row.name} sub={row.sub} rank={index + 1} end={row.level ? <Rating level={row.level} compact /> : null} />
              ))}
            </ul>
          ) : action.empty ? (
            <div className="wk-empty">
              <b>{action.empty.title}</b>
              <span>{action.empty.detail}</span>
            </div>
          ) : null}
          {action.appHref ? (
            <a className="btn ev-go" href={action.appHref}>
              그날 밤 후보 모두 보기
            </a>
          ) : null}
        </section>
      ) : action.kind === "dark" ? (
        <section className="ev-section" aria-label="하늘이 어두운 곳">
          <div className="sec-title">
            <h2>하늘이 어두운 곳</h2>
          </div>
          <ul className="rows">
            {action.rows.map((row, index) => (
              <SeoRow key={row.href} href={row.href} name={row.name} sub={row.sub} rank={index + 1} />
            ))}
          </ul>
          {action.forecastFrom ? (
            <p className="calm small">
              {night}의 날씨 예보는 {monthDay(action.forecastFrom)}부터 나와요.
            </p>
          ) : null}
        </section>
      ) : (
        <p className="calm">그날 밤의 장소를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.</p>
      )}

      {item.source ? (
        <p className="credit-line ev-source">
          출처 <SourceText text={item.source} />
        </p>
      ) : null}
    </>
  )
}

/** `tonight`은 서버가 정한 오늘 밤이다. 해가 다른 현상의 날짜에 해를 붙인다 */
export function EventPage({ lookup, action, tonight }: { lookup: EventLookup | null; action: EventAction | null; tonight?: string }) {
  return (
    <SeoPage section="events" className="event-page">
      {lookup === null ? (
        <>
          <h1>천문 현상</h1>
          <p className="calm">천문 현상을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.</p>
        </>
      ) : lookup.kind === "upcoming" && action ? (
        <UpcomingEventBody item={lookup.item} action={action} tonight={tonight} />
      ) : lookup.kind === "past" ? (
        <>
          <h1>지난 천문 현상이에요</h1>
          {lookup.next ? (
            <p className="calm">
              다음 {topic(lookup.next.event.name)} {eventNightShort(lookup.next.night, tonight)}에 와요.{" "}
              <a href={eventPath(lookup.next.event.id)}>다음 {lookup.next.event.name} 보기</a>
            </p>
          ) : null}
          <p className="calm">
            <a href="/events">다가오는 천문 현상 보기</a>
          </p>
        </>
      ) : null}
    </SeoPage>
  )
}
