import type { Metadata, Viewport } from "next"
import { Noto_Sans_KR } from "next/font/google"
import type { ReactNode } from "react"
import { Analytics } from "@vercel/analytics/next"
import { AuthProvider } from "@/components/auth/AuthProvider"
import { ReportVisitRef } from "@/components/pwa/report-visit-ref"
import { RegisterServiceWorker } from "@/components/pwa/register-service-worker"
import { Toaster } from "@/components/ui/toaster"
import { SITE_URL, siteVerification } from "@/lib/site"
import "./globals.css"

// 글꼴은 목업에서 후보를 비교한 뒤 Noto Sans KR로 정했다. 한글은 필요한 글자 묶음만 나눠 받는다.
const notoSansKr = Noto_Sans_KR({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-noto-sans-kr",
})

// 미리보기 그림(`public/og-default.png`)은 `scripts/render-og.mjs`로 만든다. 장소 공유 주소는 `/og/...`의 카드로 덮어쓴다.
const TITLE = "별볼일"
const DESCRIPTION = "오늘 밤 별 보기 좋은 곳과 시간을 알려 드려요"
const PREVIEW = { url: "/og-default.png", width: 1200, height: 630, alt: "별볼일, 오늘 밤 별 보기 좋은 곳과 시간", type: "image/png" }
// 구글 서치콘솔과 네이버 서치어드바이저의 소유 확인 값. 빌드할 때 읽으므로 값을 바꾸면 다시 배포한다
const VERIFICATION = siteVerification({
  GOOGLE_SITE_VERIFICATION: process.env.GOOGLE_SITE_VERIFICATION,
  NAVER_SITE_VERIFICATION: process.env.NAVER_SITE_VERIFICATION,
})

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: "별볼일",
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: TITLE, url: "/", type: "website", locale: "ko_KR", images: [PREVIEW] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: [PREVIEW] },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  appleWebApp: { capable: true, title: "별볼일", statusBarStyle: "black-translucent" },
  ...(VERIFICATION ? { verification: VERIFICATION } : {}),
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#030511",
  colorScheme: "dark",
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ko" className={notoSansKr.variable}>
      <body className="font-sans antialiased">
        <AuthProvider>{children}</AuthProvider>
        <Toaster />
        <RegisterServiceWorker />
        <ReportVisitRef />
        <Analytics />
      </body>
    </html>
  )
}
