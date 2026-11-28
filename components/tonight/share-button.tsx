"use client"

import { useToast } from "@/hooks/use-toast"
import { sharePath } from "@/lib/tonight/share-url"
import type { NightPlace } from "@/lib/tonight/types"
import { ShareIcon } from "./icons"

interface ShareButtonProps {
  place: Pick<NightPlace, "name" | "spotId" | "latitude" | "longitude">
  /** 공유하는 밤의 날짜. 받은 사람이 같은 밤을 연다 */
  date: string
  /** "토요일 밤" 같은 밤의 이름. 공유 창의 글에 쓴다 */
  nightLabel: string
}

/**
 * 장소 화면의 공유 버튼. 휴대폰의 공유 창(`navigator.share`)이 있으면 그것을 열고, 없으면 주소를 복사하고 알린다.
 * 카카오톡은 휴대폰의 공유 창에 이미 있어서 카카오 SDK를 따로 붙이지 않았다.
 */
export function ShareButton({ place, date, nightLabel }: ShareButtonProps) {
  const { toast } = useToast()
  const share = async () => {
    const url = `${window.location.origin}${sharePath(place, date)}`
    const title = `${place.name} · ${nightLabel}`
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text: `${title} 별 보기 어때요?`, url })
        return
      } catch (error) {
        // 공유 창을 닫은 것은 그대로 둔다. 그 밖의 실패는 복사로 넘어간다
        if (error instanceof DOMException && error.name === "AbortError") return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast({ title: "주소를 복사했어요", description: "메신저에 붙여 넣으면 이 밤의 예보가 함께 보여요." })
    } catch {
      toast({ title: "주소를 복사하지 못했어요", description: url, variant: "destructive" })
    }
  }
  return (
    <button type="button" className="btn" onClick={() => void share()}>
      <ShareIcon />
      공유
    </button>
  )
}
