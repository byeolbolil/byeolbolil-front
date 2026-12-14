/**
 * 명소 모음(`/spots`). 열린 관측지를 시도별로 모아 명소 주소(`/s/{명소 ID}`)로 잇는다.
 *
 * 사이트맵 말고도 검색 로봇이 명소 페이지로 들어갈 길이 되고, 사람에게는 지역으로 명소를 훑어보는 목록이다.
 * 서버에서 다 그리는 페이지라 브라우저에서 따로 받는 것이 없다. 머리와 목록 줄은 앱 화면(`.bb`)의 것을 그대로 쓴다.
 */
import "@/components/tonight/tonight.css"
import "./spots.css"
import type { SpotGroup } from "@/lib/tonight/spot-page"

export function SpotsPage({ groups }: { groups: SpotGroup[] | null }) {
  const total = groups?.reduce((sum, group) => sum + group.spots.length, 0) ?? 0
  return (
    <div className="bb spots-page">
      <header className="top">
        <div className="brand">
          <a href="/" className="home-link" aria-label="처음으로">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/wordmark.svg" alt="" width={86} height={30} />
          </a>
          <span className="slogan">오늘 밤, 별 볼 일 있나요?</span>
        </div>
      </header>
      <main className="spots-body">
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
                  <li key={spot.id}>
                    <a className="row" href={`/s/${spot.id}`}>
                      <span className="row-name">{spot.title}</span>
                      {spot.sub ? <span className="row-sub">{spot.sub}</span> : null}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))
        ) : (
          <p className="calm">명소를 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.</p>
        )}
        <p className="credit-line links">
          <a href="/">오늘 밤 추천 보기</a>
        </p>
      </main>
    </div>
  )
}
