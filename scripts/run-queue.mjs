/**
 * 브라우저 점검(walkthrough, scenarios)이 이 PC에서 한 번에 하나만 돌게 줄을 세운다.
 *
 * 지도를 GPU 없이 그리느라(SwiftShader) 한 번의 실행이 코어 예닐곱 개를 쓴다. 워크트리 여러 개에서 동시에 돌리면
 * 서로 밀려 모두 느려지고 대기 시간 초과로 엉뚱한 실패가 난다. 그래서 브라우저를 띄우기 전에 차례를 기다린다.
 *
 * 임시 폴더에 번호표 파일을 하나 두고, 살아 있는 번호표 가운데 가장 앞선 것이 자기 것이 될 때까지 기다린다.
 * 번호표는 끝날 때 지우고, 지우지 못하고 죽은 실행의 번호표는 다음 실행이 치운다.
 * 줄을 서지 않으려면 BROWSER_TEST_QUEUE=off.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const DIR = join(tmpdir(), "byeolbolil-browser-tests")
const POLL_MS = 2_000
/** 거의 동시에 시작한 실행이 서로의 번호표를 볼 수 있게, 번호표를 놓고 잠깐 기다린 뒤에 줄을 본다 */
const SETTLE_MS = 300

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // 권한이 없어 신호를 못 보낸 것이면 프로세스는 있는 것이다
    return error.code === "EPERM"
  }
}

/** 번호표 이름은 `시각-pid-이름`이다. 시각이 같으면 pid가 작은 쪽이 앞이다 */
function parse(file) {
  const match = /^(\d+)-(\d+)-(.*)$/.exec(file)
  return match ? { file, at: Number(match[1]), pid: Number(match[2]), label: match[3] } : null
}

/** 살아 있는 번호표를 앞선 순서로 돌려준다. 죽은 실행의 번호표는 치운다 */
function line() {
  const tickets = []
  for (const file of readdirSync(DIR)) {
    const ticket = parse(file)
    if (!ticket) continue
    if (alive(ticket.pid)) tickets.push(ticket)
    else rmSync(join(DIR, file), { force: true })
  }
  return tickets.sort((a, b) => a.at - b.at || a.pid - b.pid)
}

/** 차례가 올 때까지 기다린다. `label`은 기다리는 쪽에 보여 줄 이름이다 */
export async function waitForTurn(label) {
  if (process.env.BROWSER_TEST_QUEUE === "off") return
  mkdirSync(DIR, { recursive: true })
  const mine = `${Date.now()}-${process.pid}-${label.replace(/[^\w.-]/g, "_")}`
  writeFileSync(join(DIR, mine), "")
  process.on("exit", () => rmSync(join(DIR, mine), { force: true }))
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130))

  await sleep(SETTLE_MS)
  const started = Date.now()
  let told = ""
  for (;;) {
    const tickets = line()
    const ahead = tickets.findIndex((ticket) => ticket.file === mine)
    if (ahead <= 0) break
    const first = tickets[0]
    const message = `앞선 브라우저 점검 ${ahead}개를 기다린다 (지금 도는 것: ${first.label}, pid ${first.pid})`
    if (message !== told) console.log(message)
    told = message
    await sleep(POLL_MS)
  }
  const waited = Math.round((Date.now() - started) / 1000)
  if (waited >= 2) console.log(`${waited}초 기다린 뒤 시작한다`)
}
