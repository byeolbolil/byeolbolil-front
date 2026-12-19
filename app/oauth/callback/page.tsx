"use client"

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2 } from 'lucide-react'
import { authApi } from '@/lib/api/authApi'
import { useToast } from '@/hooks/use-toast'

/** 돌아갈 주소. 한 번 읽고 지운다. 이 사이트 안의 계획 화면 주소만 받는다 */
function returnPath(): string {
  try {
    const saved = window.sessionStorage.getItem('bb.returnTo')
    window.sessionStorage.removeItem('bb.returnTo')
    return saved && /^\/plans\/\d+$/.test(saved) ? saved : '/'
  } catch {
    return '/'
  }
}

export default function OAuthCallback() {
  const router = useRouter()
  const hasCalledReissue = useRef(false)
  const { toast } = useToast()

  useEffect(() => {
    // React StrictMode 대응: 중복 호출 방지
    if (hasCalledReissue.current) {
      return
    }
    hasCalledReissue.current = true

    // 방금 가입한 사람이면 서버가 welcome=1을 붙인다. 첫 화면에서 닉네임을 정하게 남겨 둔다(components/tonight/tonight-app.tsx)
    if (new URLSearchParams(window.location.search).get('welcome') === '1') {
      try {
        window.sessionStorage.setItem('bb.welcome', '1')
      } catch {
        // 저장소를 쓸 수 없으면 기본 닉네임으로 시작하고, 계정 메뉴에서 바꿀 수 있다
      }
    }

    // 컴포넌트 마운트 즉시 reissue API 호출
    const handleReissue = async () => {
      try {
        // 1. Access Token 재발급
        await authApi.reissue()
        
        // 2. 유저 정보 조회 (401 에러가 발생하지 않으면 로그인 성공)
        try {
          await authApi.getMe()
        } catch (error) {
          // getMe 실패 시에도 토큰은 발급되었으므로 계속 진행
          console.error('유저 정보 조회 실패:', error)
        }
        
        // 성공 토스트 표시
        toast({
          title: '로그인했어요',
          icon: <CheckCircle2 className="w-5 h-5 text-green-500" />,
        })
        
        // 떠나기 전에 돌아올 주소를 남긴 화면(계획 화면)이면 그리로, 아니면 첫 화면으로 간다.
        // 첫 화면은 떠나기 전의 장소와 하려던 일을 따로 되살린다(components/tonight/tonight-app.tsx)
        setTimeout(() => {
          router.push(returnPath())
        }, 500)
      } catch (error) {
        console.error('토큰 재발급 실패:', error)
        // 실패 시 로그인 페이지로 이동
        router.push('/login')
      }
    }

    handleReissue()
  }, [router, toast])

  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="text-center space-y-4">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
        <p className="text-muted-foreground">로그인하는 중이에요</p>
      </div>
    </div>
  )
}
