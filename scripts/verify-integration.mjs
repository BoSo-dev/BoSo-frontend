// 선택적 실브라우저/격리 FastAPI 검증. 프로젝트 런타임 의존성을 추가하지 않는다.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn, spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID, createHash } from 'node:crypto'
import { once } from 'node:events'
import { buildHtml, root } from './build.mjs'

const serverRoot = resolve(process.env.BOSO_SERVER_ROOT || 'node_modules/.cache/boso-final/server')
const python = process.env.BOSO_TEST_PYTHON || resolve(serverRoot, '.venv/Scripts/python.exe')
const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE || 'node_modules/.cache/boso-final/browser/node_modules/playwright/index.mjs')).href)
const output = resolve(process.env.BOSO_EVIDENCE_DIR || 'docs/evidence/final-integration-20261129')
await mkdir(output, { recursive: true })
const temp = await mkdtemp(resolve(root, 'node_modules/.cache/boso-final/run-'))
const external = await mkdtemp(resolve(tmpdir(), 'boso-single-html-'))
const database = resolve(temp, 'integration_test.db')
const html = await buildHtml()
let apiBase
const frontend = createServer((request, response) => {
  if (request.url === '/favicon.ico') { response.writeHead(204).end(); return }
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(html.replace(/(<script id="boso-config" type="application\/json">)[^<]+/, '$1' + JSON.stringify({ mode: 'live', apiBaseUrl: apiBase })))
})
await new Promise((done) => frontend.listen(0, '127.0.0.1', done))
const origin = `http://localhost:${frontend.address().port}`
const probe = createServer()
await new Promise((done) => probe.listen(0, '127.0.0.1', done))
const apiPort = probe.address().port
await new Promise((done) => probe.close(done))
apiBase = `http://localhost:${apiPort}`
const fixtureArgs = [resolve(root, 'tests/integration-backend.py'), '--server', serverRoot, '--db', database, '--origin', origin, '--port', String(apiPort)]
const api = spawn(python, [fixtureArgs[0], 'serve', ...fixtureArgs.slice(1)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONUTF8: '1' } })
let backendLog = ''
api.stdout.on('data', (chunk) => { backendLog += chunk })
api.stderr.on('data', (chunk) => { backendLog += chunk })
const report = { serverCommit: 'b58835c6f99320e6c74383cac6b82539dcdb54a1', aiCommit: '173050d5826fb4e62e83a9da04462f48dd92a08f', backend: 'Actual FastAPI HTTP + disposable SQLite; synthetic policies and analysis double; no Gemini calls', checks: [], requests: [], screenshots: [] }
report.htmlSha256 = createHash('sha256').update(html).digest('hex')
let browser
const verify = (name, condition) => { assert.ok(condition, name); report.checks.push({ name, result: 'pass' }) }
const capture = async (page, name) => {
  await page.screenshot({ path: resolve(output, name + '.png'), fullPage: true, animations: 'disabled' })
  report.screenshots.push(name + '.png')
}
const publish = (command) => {
  const result = spawnSync(python, [fixtureArgs[0], command, ...fixtureArgs.slice(1)], { windowsHide: true, encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', PYTHONUTF8: '1' } })
  assert.equal(result.status, 0, result.stderr)
  return JSON.parse(result.stdout)
}
const navigate = async (page, hash) => {
  await page.evaluate((value) => { globalThis.location.hash = value }, hash)
}
async function account(page, email) {
  await page.goto(origin)
  await page.waitForFunction(() => globalThis.BoSo?.store.getState().auth.status === 'anonymous')
  await page.evaluate(async (address) => {
    const { auth, profile } = globalThis.BoSo
    const password = 'Synthetic-' + globalThis.crypto.randomUUID() + '!'
    await auth.signup(address, password, password)
    await auth.login(address, password)
    await profile.load()
    await profile.save({ birth_date: '2000-01-01', region_code: 'seoul', transport_cards: ['k_pass'], transport_modes: ['bus'] })
  }, email)
}
try {
  verify('generated single HTML matches current sources', await readFile(resolve(root, 'dist/BoSo.html'), 'utf8') === html)
  for (let tries = 0; ; tries++) {
    if (api.exitCode !== null) throw new Error('Backend fixture stopped: ' + backendLog)
    try { if ((await fetch(apiBase + '/health/live')).ok) break } catch { /* wait for local listener */ }
    if (tries > 100) throw new Error('Backend did not start: ' + backendLog)
    await new Promise((done) => setTimeout(done, 200))
  }
  browser = await chromium.launch({ channel: process.env.BOSO_BROWSER_CHANNEL || 'msedge', headless: true })
  const context = await browser.newContext({ viewport: { width: 1365, height: 900 } })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    const url = new URL(response.url())
    if (url.origin === apiBase) report.requests.push({ path: url.pathname, method: response.request().method(), status: response.status() })
  })
  await account(page, 'integration-a@example.com')
  await navigate(page, '#/policies')
  await page.getByText('대상 조건 충족', { exact: false }).first().waitFor()
  verify('server eligibility: eligible / unknown / not_eligible', await page.locator('#main-content').innerText().then((text) => ['대상 조건 충족', '추가 확인 필요', '대상 조건 미충족'].every((word) => text.includes(word))))
  await capture(page, 'api-policy-list')
  const initial = await page.evaluate(async () => {
    const { policies, todos } = globalThis.BoSo
    await todos.sync()
    const list = await policies.list({}, { related: true })
    return { policy: list.items.find((row) => row.policy_key === 'publication-only-test'), unknown: list.items.find((row) => row.policy_key === 'integration-unknown'), todo: (await todos.list()).items[0] }
  })
  verify('only eligible policy gets an application To-Do', Boolean(initial.todo) && initial.todo.policy_id === initial.policy.policy_id)
  await navigate(page, '#/policies?id=' + initial.unknown.policy_id)
  await page.locator('[data-policy-assessment]').filter({ hasText: '추가 확인 필요' }).waitFor()
  await capture(page, 'api-policy-unknown')
  const secondContext = await browser.newContext()
  const second = await secondContext.newPage()
  await account(second, 'integration-b@example.com')
  const completed = await second.evaluate(async () => {
    const { todos } = globalThis.BoSo
    await todos.sync()
    return todos.complete((await todos.list()).items[0].id, true)
  })
  const publication = publish('publish')
  verify('actual backend publication updates existing users', publication.created === 1 && publication.impact.updated === 1)
  await navigate(page, '#/todos')
  await page.getByText('[통합 테스트] 신청 절차 v2', { exact: true }).waitFor()
  await capture(page, 'api-todos-updated')
  const updated = await page.evaluate(async (id) => globalThis.BoSo.todos.detail(id), initial.todo.id)
  verify('pending To-Do ID preserved and version updated', updated.id === initial.todo.id && updated.policy_version_id === publication.version_id)
  const kept = await second.evaluate(async (id) => globalThis.BoSo.todos.detail(id), completed.id)
  verify('completed ID / original action / completion time preserved', kept.id === completed.id && kept.action_id === completed.action_id && kept.completed_at === completed.completed_at && kept.status === 'completed')
  await navigate(page, '#/notifications')
  await page.getByText('관련 정책 안내가 있어요', { exact: true }).waitFor()
  const beforeRead = await page.evaluate(() => globalThis.BoSo.notifications.summary())
  await page.waitForFunction((count) => globalThis.document.getElementById('notification-count').textContent === String(count), beforeRead.unread)
  verify('header badge includes policy and To-Do notifications', true)
  await capture(page, 'api-policy-events')
  await page.getByRole('button', { name: '읽음으로 표시', exact: true }).click()
  await page.getByText('읽음으로 표시했습니다.', { exact: true }).waitFor()
  verify('policy read reduces combined unread count', (await page.evaluate(() => globalThis.BoSo.notifications.summary())).unread === beforeRead.unread - 1)
  await page.waitForFunction((count) => globalThis.document.getElementById('notification-count').textContent === String(count), beforeRead.unread - 1)
  await page.getByRole('link', { name: '관련 정책 안내가 있어요', exact: true }).click()
  await page.locator('[data-policy-review]').filter({ hasText: '버전 2' }).first().waitFor()
  verify('policy event opens its published version', await page.evaluate(() => globalThis.location.hash.includes('version_id=')))
  await capture(page, 'api-policy-version')
  const end = publish('end')
  verify('ended policy archives pending To-Do', end.impact.archived === 1)
  await navigate(page, '#/todos?status=archived')
  await page.getByText('[통합 테스트] 신청 절차 v2', { exact: true }).waitFor()
  await capture(page, 'api-todos-archived')
  const legacy = await page.evaluate(() => globalThis.BoSo.notifications.list())
  await page.evaluate(() => globalThis.BoSo.notifications.readAll({ category: 'todo' }))
  verify('legacy read-all does not mark policy events read', legacy.items.every((row) => row.type === 'todo') && (await page.evaluate(() => globalThis.BoSo.notifications.summary({ category: 'policy' }))).unread === 1)
  await navigate(page, '#/policies?q=zz-no-policy-zz')
  await page.getByText('검색 결과가 없습니다.', { exact: false }).waitFor()
  await capture(page, 'api-empty')
  await page.route('**/api/v1/notifications/policy-events?**', (route) => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'TEMPORARY_FAILURE', message: '통합 테스트용 일시 오류', details: null, request_id: randomUUID() }) }))
  await navigate(page, '#/notifications')
  await page.locator('#main-content [role="alert"]').waitFor()
  verify('error page retains category tabs and retry', await page.getByRole('link', { name: '할 일 알림', exact: true }).isVisible() && await page.getByRole('button', { name: '새로고침', exact: true }).isVisible())
  await capture(page, 'api-error')
  verify('API error remains live without demo fallback', await page.evaluate(() => globalThis.BoSo.services.mode === 'live'))
  await page.getByRole('link', { name: '할 일 알림', exact: true }).click()
  await page.getByRole('button', { name: '할 일 알림 모두 읽음', exact: true }).waitFor()
  await page.waitForFunction(() => !globalThis.document.querySelector('#main-content [role="alert"]'))
  verify('policy failure does not block To-Do notification navigation', true)
  await page.getByRole('link', { name: '정책 소식', exact: true }).click()
  await page.locator('#main-content [role="alert"]').waitFor()
  await page.unroute('**/api/v1/notifications/policy-events?**')
  const recoveryHash = await page.evaluate(() => globalThis.location.hash)
  await page.getByRole('button', { name: '새로고침', exact: true }).click()
  await page.getByText('관련 정책 안내가 있어요', { exact: true }).first().waitFor()
  verify('retry recovers policy notifications on the same route', await page.evaluate(() => globalThis.location.hash) === recoveryHash)
  await capture(page, 'api-error-recovered')
  await navigate(page, '#/chat')
  await page.getByRole('button', { name: '전송', exact: true }).waitFor({ state: 'visible' })
  await page.waitForFunction(() => !globalThis.document.querySelector('.chat-form button[type="submit"]')?.disabled)
  await page.getByLabel('질문 입력').fill('zznonmatchingpolicyzz')
  await page.getByRole('button', { name: '전송', exact: true }).click()
  await page.getByText('확인된 정책 근거가 부족합니다.', { exact: false }).waitFor()
  await capture(page, 'api-chat-insufficient')
  verify('actual chat API stores an insufficient-evidence response', true)
  await page.setViewportSize({ width: 390, height: 844 })
  await navigate(page, '#/notifications')
  await page.getByText('관련 정책 안내가 있어요', { exact: true }).first().waitFor()
  verify('mobile has no horizontal overflow', await page.evaluate(() => globalThis.document.documentElement.scrollWidth <= globalThis.innerWidth))
  await capture(page, 'api-mobile')
  await page.getByRole('link', { name: '할 일 알림', exact: true }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '할 일 알림 모두 읽음', exact: true }).waitFor()
  verify('keyboard opens the To-Do notification tab', true)
  await secondContext.close()
  await context.close()

  const single = resolve(external, 'BoSo.html')
  await writeFile(single, await readFile(resolve(root, 'dist/BoSo.html')))
  const offline = await browser.newContext({ viewport: { width: 390, height: 844 } })
  let network = 0
  await offline.route(/^https?:/, (route) => { network++; return route.abort() })
  const demo = await offline.newPage()
  demo.on('pageerror', (error) => errors.push(error.message))
  await demo.goto(pathToFileURL(single).href)
  await demo.waitForFunction(() => globalThis.BoSo?.store.getState().auth.status === 'anonymous')
  await demo.evaluate(async () => {
    const { auth } = globalThis.BoSo
    await auth.signup('offline@example.com', 'Offline-only-Password1!', 'Offline-only-Password1!')
    await auth.login('offline@example.com', 'Offline-only-Password1!')
    globalThis.location.hash = '#/notifications'
  })
  await demo.getByText('[시연] 정책 안내가 바뀌었어요', { exact: true }).waitFor()
  await capture(demo, 'single-html-offline-mobile')
  await demo.getByRole('link', { name: '[시연] 정책 안내가 바뀌었어요', exact: true }).click()
  await demo.getByRole('heading', { name: '시연용 K-패스 안내', exact: true }).waitFor()
  verify('single HTML outside source tree works offline in demo mode', network === 0 && await demo.evaluate(() => globalThis.BoSo.services.mode === 'demo'))
  verify('no uncaught browser errors', errors.length === 0)
  report.browserErrors = errors
  report.offlineHttpRequests = network
  report.status = 'passed'
} catch (error) {
  report.status = 'failed'
  report.failure = String(error.message)
  process.exitCode = 1
} finally {
  await browser?.close()
  if (api.exitCode === null) { const stopped = once(api, 'exit'); api.kill(); await stopped }
  await new Promise((done) => frontend.close(done))
  await writeFile(resolve(output, 'browser-results.json'), JSON.stringify(report, null, 2) + '\n')
  await rm(external, { recursive: true, force: true })
  await rm(temp, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
  console.log(JSON.stringify({ status: report.status, checks: report.checks.length, screenshots: report.screenshots.length, failure: report.failure }))
}
