import type { Metadata } from "next"
import { TonightApp } from "@/components/tonight/tonight-app"

/** 첫 화면의 대표 주소. 물음표 뒤가 붙은 주소(로그인에서 돌아온 주소 등)도 이 주소로 모은다 */
export const metadata: Metadata = { alternates: { canonical: "/" } }

export default function Home() {
  return <TonightApp />
}
