import { GUIDES, guidePath } from "@/lib/guides/content"
import { GUIDE_PHOTOS, isGuidePhoto } from "@/lib/guides/photos"
import { ThumbArt } from "@/components/guide/thumb-art"

/**
 * 첫 화면에 두는 별 보기 안내 칸들. 안내의 머리 사진(사진이 없는 안내는 작은 그림)과 제목만 보이고, 누르면 그 안내(`/guide/{slug}`)로 간다.
 * 넓은 화면에서는 장소 카드 아래, 좁은 화면에서는 후보 목록 아래에 둔다. 사진의 작가와 라이선스는 안내 페이지의 사진 아래에 있다.
 */
export function GuideLinks() {
  return (
    <section className="sec guide-links" aria-labelledby="guide-links-title">
      <div className="sec-title">
        <h2 id="guide-links-title">별 보기 안내</h2>
      </div>
      <ul>
        {GUIDES.map((guide) => {
          const photo = isGuidePhoto(guide.hero.id) ? GUIDE_PHOTOS[guide.hero.id] : null
          return (
            <li key={guide.slug}>
              <a href={guidePath(guide.slug)}>
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photo.small.src} alt="" width={photo.width} height={photo.height} loading="lazy" decoding="async" />
                ) : (
                  <ThumbArt id={guide.hero.id} />
                )}
                <b>{guide.h1}</b>
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
