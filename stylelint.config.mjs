/**
 * 화면 CSS가 docs/DESIGN.md의 토큰 안에서만 값을 쓰게 하는 검사.
 * 토큰 자체를 정의하는 app/globals.css는 검사하지 않는다(package.json의 lint:css 대상 참고).
 * 규칙에 걸리면 먼저 맞는 토큰을 찾고, 정말 없으면 토큰을 늘릴지 DESIGN.md에서 정한다.
 */

// 간격으로 쓸 수 있는 px. 4의 배수 토큰과, 하단 탭을 피하는 큰 여백 두 개
const SPACE_PX = [0, 4, 8, 12, 16, 24, 32, 48, 64, 120]
const spacePattern = new RegExp(
  // 여러 줄에 걸친 padding도 읽도록 .이 아니라 [\s\S]를 쓴다
  `^(?![\\s\\S]*(?<![\\d.])(?!(?:${SPACE_PX.join("|")})px\\b)\\d+(?:\\.\\d+)?px)[\\s\\S]*$`,
)

export default {
  rules: {
    // 색은 토큰으로만. 빨간 야간 모드에서 같이 바뀌어야 한다
    "color-no-hex": true,
    "color-named": "never",
    "function-disallowed-list": ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch"],
    "declaration-property-value-allowed-list": {
      // 글자 크기 7단계. 머리의 장소 이름처럼 화면 폭에 맞춰 줄어드는 제목만 clamp를 쓴다
      "font-size": ["/^var\\(--t-(12|13|15|17|20|28|36)\\)$/", "/^clamp\\(/", "/^[\\d.]+em$/", "inherit"],
      "font-weight": ["400", "600", "700", "inherit"],
      "/^border(-[a-z]+)*-radius$/": ["/^((var\\(--r-(4|8|12|20|full)\\)|0|50%|inherit)\\s*)+$/"],
      // 떠 있는 그림자는 두 단계 토큰만. 안쪽 선(inset)과 테두리 고리(0 0 ...)는 그대로 쓴다
      "box-shadow": ["/^(none|var\\(--elev-[12]\\))$/", "/inset/", "/^0 0 /"],
      "/^(gap|row-gap|column-gap|padding(-[a-z]+)*|margin(-[a-z]+)*)$/": [spacePattern],
    },
  },
}
