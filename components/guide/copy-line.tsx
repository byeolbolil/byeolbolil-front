"use client"

/**
 * 안내 페이지의 복사할 한 줄(주소나 명령). 글은 서버가 그리고 고를 수 있는 글자로 두어서, 스크립트가 없어도 길게 눌러 복사할 수 있다.
 * 복사 단추는 브라우저에서 스크립트가 돈 뒤에만 보인다. 누르면 클립보드에 넣고 단추 이름이 잠깐 "복사했어요"로 바뀐다.
 * 클립보드를 쓸 수 없는 브라우저에서는 글을 골라 두어 바로 복사할 수 있게 한다.
 */
import { useEffect, useRef, useState } from "react"

const DONE_MS = 2000

export function CopyLine({ text, label }: { text: string; label: string }) {
  const [ready, setReady] = useState(false)
  const [done, setDone] = useState(false)
  const codeRef = useRef<HTMLElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setReady(true)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  function selectText() {
    const node = codeRef.current
    const selection = window.getSelection()
    if (!node || !selection) return
    const range = document.createRange()
    range.selectNodeContents(node)
    selection.removeAllRanges()
    selection.addRange(range)
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      selectText()
      return
    }
    setDone(true)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => setDone(false), DONE_MS)
  }

  return (
    <div className="gd-copy">
      <code ref={codeRef} className="gd-copy-text">
        {text}
      </code>
      {ready ? (
        <button type="button" className="btn gd-copy-btn" onClick={copy} aria-live="polite">
          {done ? "복사했어요" : label}
        </button>
      ) : null}
    </div>
  )
}
