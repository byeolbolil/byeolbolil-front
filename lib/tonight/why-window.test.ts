import { describe, expect, it } from "vitest"
import { makeHours, makePlace } from "./__fixtures__"
import { copula, poseAt, whyStory } from "./why-window"

// 18시부터 13칸(다음 날 6시까지). 18시는 아직 밝고, 19시부터 5시까지 어둡고, 6시는 다시 밝다
const night = (cells: Array<{ clear?: boolean; moonUp?: boolean }>) =>
  makeHours(
    Array.from({ length: 13 }, (_, index) => ({
      dark: index >= 1 && index <= 11,
      clear: false,
      ...cells[index],
      ...(index >= 1 && index <= 11 ? {} : { clear: false }),
    })),
  )

const window = (hours: ReturnType<typeof makeHours>, from: number, to: number) => ({
  start: hours[from].time,
  end: hours[to + 1]?.time ?? "2026-11-25T07:00:00+09:00",
  hours: to - from + 1,
})

describe("추천 시간을 고른 까닭", () => {
  // 0시(6번 칸)부터 4시까지 맑고, 23시(5번 칸)에 달이 진다
  const clearFrom = (from: number, to: number) => Array.from({ length: 13 }, (_, index) => ({ clear: index >= from && index <= to }))

  it("어둠, 구름, 달, 추천 순서로 말한다", () => {
    const cells = clearFrom(6, 10).map((cell, index) => ({ ...cell, moonUp: index <= 4 }))
    const hours = night(cells)
    const story = whyStory(makePlace({ hours, bestWindow: window(hours, 6, 10), moonBrightness: 0.6 }))
    expect(story?.steps.map((step) => step.key)).toEqual(["dark", "cloud", "moon", "best"])
    expect(story?.best).toEqual([6, 10])
    expect(story?.steps[0]).toMatchObject({ to: 1, text: "저녁 7시부터 하늘이 충분히 어두워져요." })
    expect(story?.steps[1]).toMatchObject({ to: 6, note: "어두운 11시간 중 6시간이 그래요." })
    expect(story?.steps[2].text).toBe("밤 11시에 달이 져요.")
    expect(story?.steps[2].note).toContain("점수를 낮게")
    expect(story?.steps[3]).toMatchObject({ to: 11, text: "어둡고 맑은 자정 – 새벽 5시가 추천 시간이에요.", note: "5시간 동안 이어져요." })
  })

  it("달이 지는 시각이 있으면 분까지 적는다", () => {
    const cells = clearFrom(6, 10).map((cell, index) => ({ ...cell, moonUp: index <= 4 }))
    const hours = night(cells)
    const story = whyStory(
      makePlace({ hours, bestWindow: window(hours, 6, 10), moonBrightness: 0.6, moon: { illuminatedFraction: 0.6, waxing: true, set: "2026-11-24T23:40:00+09:00" } }),
    )
    expect(story?.steps.find((step) => step.key === "moon")?.text).toBe("밤 11시 40분에 달이 져요.")
  })

  it("어두운 시간에 달이 없으면 달 단계를 건너뛴다", () => {
    const hours = night(clearFrom(1, 11))
    const story = whyStory(makePlace({ hours, bestWindow: window(hours, 1, 11) }))
    expect(story?.steps.map((step) => step.key)).toEqual(["dark", "cloud", "best"])
    expect(story?.steps[1]).toMatchObject({ text: "어두운 시간 내내 구름이 적어요." })
  })

  it("늦게 뜨는 달과 어두운 달을 구분해 말한다", () => {
    const cells = clearFrom(1, 5).map((cell, index) => ({ ...cell, moonUp: index >= 8 }))
    const hours = night(cells)
    const moon = whyStory(makePlace({ hours, bestWindow: window(hours, 1, 5), moonBrightness: 0.1 }))?.steps.find((step) => step.key === "moon")
    expect(moon?.text).toBe("새벽 2시에 달이 떠요.")
    expect(moon?.note).toContain("크게 방해되지 않아요")
    // 커서는 뒤로 가지 않는다
    expect(moon?.to).toBe(8)
  })

  it("밤새 떠 있는 달은 커서를 옮기지 않는다", () => {
    const cells = clearFrom(3, 7).map((cell) => ({ ...cell, moonUp: true }))
    const hours = night(cells)
    const story = whyStory(makePlace({ hours, bestWindow: window(hours, 3, 7), moonBrightness: 0.9 }))
    const moon = story?.steps.find((step) => step.key === "moon")
    expect(moon?.text).toBe("달이 밤새 떠 있어요.")
    expect(moon?.to).toBe(3)
  })

  it("맑은 구간이 여럿이면 점수로 골랐다고 말한다", () => {
    const cells = Array.from({ length: 13 }, (_, index) => ({ clear: (index >= 2 && index <= 3) || (index >= 6 && index <= 9) }))
    const hours = night(cells)
    const story = whyStory(makePlace({ hours, bestWindow: window(hours, 6, 9) }))
    expect(story?.steps.at(-1)?.note).toBe("맑은 구간 2개 가운데 점수가 가장 높은 곳이에요.")
  })

  it("첫 칸부터 어두우면 이미 어둡다고 말한다", () => {
    const hours = makeHours(Array.from({ length: 5 }, (_, index) => ({ dark: true, clear: index >= 1 })), 1)
    const story = whyStory(makePlace({ hours, bestWindow: window(hours, 1, 3) }))
    expect(story?.steps[0]).toMatchObject({ to: 0, text: "새벽 1시에는 이미 하늘이 충분히 어두워요." })
  })

  it("추천 시간이 없으면 말할 것이 없다", () => {
    expect(whyStory(makePlace({ hours: night([]) }))).toBeNull()
  })
})

describe("그 시각에 사람이 하는 일", () => {
  const hours = night(Array.from({ length: 13 }, (_, index) => ({ clear: index >= 6 && index <= 10 })))
  const best: [number, number] = [6, 10]

  it("밝을 때는 삼각대를 편다", () => {
    expect(poseAt(hours, best, 0.5)).toBe("setup")
    // 어두워지는 칸의 경계에 멈췄을 때도 아직 펴는 중이다
    expect(poseAt(hours, best, 1)).toBe("setup")
  })

  it("구름이 많으면 휴대폰으로 구름을 본다", () => {
    expect(poseAt(hours, best, 3.5)).toBe("phone")
    expect(poseAt(hours, best, 6)).toBe("phone")
  })

  it("추천 시간에는 하늘을 가리킨다", () => {
    expect(poseAt(hours, best, 6.5)).toBe("look")
    expect(poseAt(hours, best, 11)).toBe("look")
  })

  it("맑지만 추천 시간 밖이면 기다린다", () => {
    const other = night(Array.from({ length: 13 }, (_, index) => ({ clear: index >= 2 })))
    expect(poseAt(other, [6, 10], 3.5)).toBe("wait")
  })
})

describe("서술어", () => {
  it("받침에 따라 붙인다", () => {
    expect(copula("새벽 5시")).toBe("새벽 5시예요")
    expect(copula("자정")).toBe("자정이에요")
  })
})
