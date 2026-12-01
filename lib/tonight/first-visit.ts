/**
 * "처음 별 보러 간다면" 안내를 언제 띄울지. 사이트에 들어올 때마다 한 번 띄우고, "다시 보지 않기"를 고르면 띄우지 않는다.
 *
 * 다시 보지 않기는 이 브라우저(`localStorage`)에 남긴다. 이번 방문에 이미 띄웠는지는 탭(`sessionStorage`)에 남겨서,
 * 새로 고치거나 로그인하러 다녀와도 같은 방문에서는 다시 뜨지 않는다.
 * 안내의 내용을 크게 바꿔 다시 보여 줘야 하면 `FIRST_GUIDE_VERSION`을 올린다.
 */
export const FIRST_GUIDE_KEY = "bb.firstGuide"
export const FIRST_GUIDE_VERSION = "1"
export const FIRST_GUIDE_SHOWN_KEY = "bb.firstGuideShown"

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">

/** 다시 보지 않기를 골랐는지. 저장소를 읽지 못하면 고르지 않은 것이다 */
export function firstGuideHidden(local: Store | null): boolean {
  if (!local) return false
  try {
    return local.getItem(FIRST_GUIDE_KEY) === FIRST_GUIDE_VERSION
  } catch {
    return false
  }
}

/** 다시 보지 않기를 고르거나 푼다. 남기지 못하면 false다 */
export function setFirstGuideHidden(local: Store | null, hidden: boolean): boolean {
  if (!local) return false
  try {
    if (hidden) local.setItem(FIRST_GUIDE_KEY, FIRST_GUIDE_VERSION)
    else local.removeItem(FIRST_GUIDE_KEY)
    return true
  } catch {
    return false
  }
}

/**
 * 지금 들어온 사람에게 안내를 띄울지. 띄우기로 하면 이번 방문에 띄웠다고 남긴다.
 * 그것을 남길 수 없는 브라우저(저장소가 막힌)에서는 띄우지 않는다. 새로 고칠 때마다 뜨기 때문이다
 */
export function claimFirstGuide(local: Store | null, session: Store | null): boolean {
  if (!session || firstGuideHidden(local)) return false
  try {
    if (session.getItem(FIRST_GUIDE_SHOWN_KEY) === "1") return false
    session.setItem(FIRST_GUIDE_SHOWN_KEY, "1")
    return true
  } catch {
    return false
  }
}
