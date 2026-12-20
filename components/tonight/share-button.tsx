"use client"

import { useToast } from "@/hooks/use-toast"
import { shareLink } from "@/lib/tonight/share-url"
import { reportEvent } from "@/lib/tonight/usage-events"
import type { NightPlace } from "@/lib/tonight/types"
import { ShareIcon } from "./icons"

interface ShareButtonProps {
  place: Pick<NightPlace, "name" | "spotId" | "latitude" | "longitude">
  /** 공유하는 밤의 날짜. 받은 사람이 같은 밤을 연다 */
  date: string
  /** "토요일 밤" 같은 밤의 이름. 공유하는 글에 쓴다 */
  nightLabel: string
}

/**
 * 장소 화면의 공유 버튼. 종, 북마크와 한 줄에 두는 글자 없는 아이콘 버튼이다. 휴대폰에서는 공유 창(`navigator.share`)을 열고, PC에서는 글과 주소를 한 번에 복사하고 알린다.
 * PC 브라우저(윈도의 Edge, Chrome)에도 공유 창이 있지만 거기서는 메신저에 붙여 넣는 쪽이 익숙해서 쓰지 않는다.
 * 손가락으로 쓰는 기기인지(`pointer: coarse`)로 가른다. 카카오톡은 휴대폰의 공유 창에 이미 있어서 카카오 SDK를 따로 붙이지 않았다.
 */
export function ShareButton({ place, date, nightLabel }: ShareButtonProps) {
  const { toast } = useToast()
  const share = async () => {
    const url = shareLink(window.location.origin, place, date)
    const title = `${place.name} · ${nightLabel}`
    const text = `${title} 별 보기 어때요?`
    const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false
    if (touch && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url })
        reportEvent("SHARE")
        return
      } catch (error) {
        // 공유 창을 닫은 것은 그대로 둔다. 그 밖의 실패는 복사로 넘어간다
        if (error instanceof DOMException && error.name === "AbortError") return
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`)
      reportEvent("SHARE")
      toast({ title: "링크를 복사했어요", description: "메신저에 붙여 넣으면 이날 밤의 예보가 함께 보여요." })
    } catch {
      toast({ title: "링크를 복사하지 못했어요", description: url, variant: "destructive" })
    }
  }
  return (
    <button type="button" className="icon-act" aria-label="공유" title="공유" onClick={() => void share()}>
      <ShareIcon />
    </button>
  )
}
