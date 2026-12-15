/**
 * 이번 주말(`/weekend`). 다가오는 금요일과 토요일 밤마다 별 보기 좋은 곳 세 곳을 서버가 다 그린다. 줄을 누르면 그 장소의
 * 그 밤이 열린다. 가볼 만한 곳이 없는 밤은 첫 화면과 같은 말로 그 사정을 적고, 이번 주의 다음 좋은 밤을 알린다.
 * 값을 만드는 곳은 `lib/tonight/weekend.ts`다.
 */
import { SeoPage, SeoRow } from "@/components/seo/seo-page"
import { Rating } from "@/components/tonight/rating"
import { levelText } from "@/lib/tonight/wording"
import type { WeekendView } from "@/lib/tonight/weekend"

export function WeekendPage({ view }: { view: WeekendView }) {
  const shown = new Set(view.nights.map((night) => night.date))
  return (
    <SeoPage section="weekend" className="weekend-page">
      <h1>이번 주말 별 보기 좋은 곳</h1>
      {view.nights.map((night) => (
        <section key={night.date} id={`night-${night.date}`} className="wk-night" aria-label={night.dateText}>
          <div className="sec-title">
            <h2>{night.name}</h2>
            <p>{night.dateText}</p>
          </div>
          {night.places.length > 0 ? (
            <ul className="rows">
              {night.places.map((place, index) => (
                <SeoRow
                  key={place.href}
                  href={place.href}
                  name={place.name}
                  sub={place.window ? `${place.window}에 맑아요` : levelText(place.level)}
                  rank={index + 1}
                  end={<Rating level={place.level} compact />}
                />
              ))}
            </ul>
          ) : night.empty ? (
            <div className="wk-empty">
              <b>{night.empty.title}</b>
              <span>{night.empty.detail}</span>
              {night.next?.date ? (
                <span className="wk-next">
                  <small>다음 좋은 밤</small>
                  {shown.has(night.next.date) ? <a href={`#night-${night.next.date}`}>{night.next.text}</a> : night.next.text}
                </span>
              ) : night.next ? (
                <span className="wk-next">{night.next.text}</span>
              ) : null}
            </div>
          ) : null}
        </section>
      ))}
      {view.issuedAt ? <p className="credit-line">{view.issuedAt} 예보예요. 예보는 바뀔 수 있어요.</p> : null}
    </SeoPage>
  )
}
