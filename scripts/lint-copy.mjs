/**
 * 화면 문구에 쓰지 않기로 한 말이 들어가지 않았는지 검사한다(`docs/DESIGN.md`의 "문구").
 *
 * `app`, `components`, `lib`의 .ts/.tsx(테스트와 `__fixtures__` 제외)를 TypeScript로 읽어 문자열과 JSX 글자만 본다.
 * 그래서 주석은 처음부터 보지 않는다. `console.*`의 인자와 `new Error(...)`의 문장은 개발자가 읽는 것이라 건너뛴다.
 * 걸린 곳은 파일:줄과 함께 적고 0이 아닌 코드로 끝난다.
 *
 * 일부러 둔 곳은 아래 `ALLOW`에 이유와 함께 적는다.
 */
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"
import ts from "typescript"

const ROOT = join(fileURLToPath(import.meta.url), "..", "..")
const DIRS = ["app", "components", "lib"]

/** 쓰지 않는 말. `use`는 대신 쓰는 말이다 */
const RULES = [
  { id: "월령", pattern: /월령/, use: "달빛(달력은 달빛 달력)" },
  { id: "받다", pattern: /받는 중|받지 못했|다시 받기/, use: "불러오는 중, 불러오지 못했어요, 다시 불러오기" },
  { id: "잠시 후", pattern: /잠시 후|잠시 뒤 다시/, use: "잠시 뒤에 다시 시도해 주세요" },
  { id: "다시 해 주세요", pattern: /다시 해 주세요/, use: "다시 시도해 주세요" },
  { id: "둘레", pattern: /둘레/, use: "주변" },
  { id: "적응", pattern: /적응/, use: "눈이 어둠에 익다" },
  { id: "광해", pattern: /광해(?! 지도)/, use: "하늘 밝기, 인공 불빛(지도 레이어 이름 \"광해 지도\"만 예외)" },
  { id: "되어 있어요", pattern: /되어 있어요/, use: "사람을 주어로 능동으로" },
  { id: "에 대해", pattern: /에 대해|에 대한/, use: "\"~에 대해\" 없이 바로" },
  { id: "를 통해", pattern: /[을를] 통해/, use: "\"~를 통해\" 없이 바로" },
  { id: "꾸미는 말", pattern: /다양한|한눈에/, use: "꾸미는 말 없이" },
  { id: "붙여 쓴 보조 용언", pattern: /(보여|알려|지켜)(줘|주[는려고면었]|줄|드려|드릴|드립)|가볼 만/, use: "보여 줘요, 알려 드려요, 가 볼 만한처럼 띄어 쓴다" },
  { id: "개요", pattern: /개요[.]?$/, use: "개다는 \"맑아져요\"로" },
  { id: "Google", pattern: /Google/, use: "구글" },
  { id: "북마크 저장", pattern: /북마크에 저장|저장한 장소/, use: "북마크했어요, 북마크한 곳" },
  { id: "생성", pattern: /생성\)/, use: "발표(예보가 나온 때)" },
  { id: "넣어 주세요", pattern: /(비밀번호|코드)[^.]*넣어 주세요/, use: "입력해 주세요" },
  { id: "더 알아보기", pattern: /더 알아보기/, use: "더 찾아보기" },
  { id: "이 밤", pattern: /(?<![가-힣])[이그] 밤(?![가-힣]{2})/, use: "이날 밤, 그날 밤" },
  { id: "곳마다", pattern: /(?<![가-힣])곳마다/, use: "명소마다, 장소마다" },
]

/**
 * 일부러 둔 곳. 파일(저장소 기준, `/`로 구분)과 규칙, 걸리는 글(빠지면 그 파일의 그 규칙 전부), 이유.
 */
const ALLOW = [
  { file: "app/terms/page.tsx", reason: "약관은 합니다체이고 동의를 받은 글이라 문구 검수 대상이 아니다" },
  { file: "app/privacy/page.tsx", reason: "개인정보처리방침은 동의를 받은 글이라 문구 검수 대상이 아니다" },
  {
    file: "components/tonight/login-sheet.tsx",
    rule: "받다",
    text: "다시 받기",
    reason: "인증 메일을 다시 보내 달라는 버튼이다. 사람이 메일을 받는 것이라 \"불러오기\"가 아니다",
  },
  {
    file: "components/tonight/settings-sheet.tsx",
    rule: "더 알아보기",
    reason: "설정 아래 안내 링크 묶음의 이름(aria-label)이다. 장소 화면의 참고 글 묶음(더 찾아보기)과 다른 것이다",
  },
]

function sourceFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === "__fixtures__" || entry.name === "node_modules") continue
      out.push(...sourceFiles(path))
    } else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      out.push(path)
    }
  }
  return out
}

/** 개발자만 읽는 문장인지. `console.*(...)`의 인자와 `new Error(...)`(그리고 Error를 이어받은 것)의 인자다 */
function forDevelopers(node) {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (ts.isCallExpression(parent)) {
      const callee = parent.expression
      if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) && callee.expression.text === "console") {
        return true
      }
    }
    if (ts.isNewExpression(parent) && ts.isIdentifier(parent.expression) && parent.expression.text === "Error") return true
    if (ts.isThrowStatement(parent)) return true
    if (ts.isStatement(parent)) return false
  }
  return false
}

/** 파일 안의 문자열과 JSX 글자. 템플릿 문자열은 `${...}` 사이의 조각마다 본다 */
function texts(file) {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const out = []
  const visit = (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return
    let text = null
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) text = node.text
    else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) text = node.text
    else if (ts.isJsxText(node)) text = node.text.trim()
    if (text && /[가-힣A-Za-z]/.test(text) && !forDevelopers(node)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))
      out.push({ line: line + 1, text })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return out
}

function allowed(file, rule, text) {
  return ALLOW.some(
    (item) => item.file === file && (!item.rule || item.rule === rule.id) && (!item.text || text.includes(item.text)),
  )
}

const problems = []
for (const dir of DIRS) {
  for (const path of sourceFiles(join(ROOT, dir))) {
    const file = relative(ROOT, path).split(sep).join("/")
    for (const { line, text } of texts(path)) {
      for (const rule of RULES) {
        if (rule.pattern.test(text) && !allowed(file, rule, text)) {
          const shown = text.replace(/\s+/g, " ")
          problems.push(`${file}:${line}  ${rule.id}: "${shown.length > 80 ? `${shown.slice(0, 80)}…` : shown}" → ${rule.use}`)
        }
      }
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"))
  console.error(`\n쓰지 않기로 한 말이 ${problems.length}곳에 있어요. docs/DESIGN.md의 "문구"를 보세요.`)
  process.exit(1)
}
console.log("문구 검사를 통과했어요.")
