/**
 * 명소 모음(`/spots`). 열린 관측지를 시도별로 모아 명소 주소(`/s/{명소 ID}`)로 잇는다.
 *
 * 사이트맵 말고도 검색 로봇이 명소 페이지로 들어갈 길이 되고, 사람에게는 지역으로 명소를 훑어보는 목록이다.
 * 서버에서 다 그리는 페이지라 브라우저에서 따로 받는 것이 없다. 틀은 천문 현상, 이번 주말과 같다(`SeoPage`).
 */
import { SeoPage, SeoRow } from "@/components/seo/seo-page"
import type { SpotGroup } from "@/lib/tonight/spot-page"

export function SpotsPage({ groups }: { groups: SpotGroup[] | null }) {
  const total = groups?.reduce((sum, group) => sum + group.spots.length, 0) ?? 0
  return (
    <SeoPage section="spots" className="spots-page">
      <div className="sec-title">
        <h1>지역별 명소</h1>
        {total > 0 ? <p>{total}곳</p> : null}
      </div>
      {groups && groups.length > 0 ? (
        groups.map((group) => (
          <section key={group.province} className="sec" aria-label={group.province}>
            <div className="sec-title">
              <h2>{group.province}</h2>
              <p>{group.spots.length}곳</p>
            </div>
            <ul className="rows">
              {group.spots.map((spot) => (
                <SeoRow key={spot.id} href={`/s/${spot.id}`} name={spot.title} sub={spot.sub} />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <p className="calm">명소를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.</p>
      )}
    </SeoPage>
  )
}
