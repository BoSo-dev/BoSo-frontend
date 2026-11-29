;(function (global) {
  'use strict'

  const categories = { transport_card: '교통카드', transport_fare: '교통 요금', transport_support: '교통 지원', transport_service: '교통 서비스' }
  const states = { active: '적용 중', ended: '종료', expired: '기간 만료', all: '전체', superseded: '이전 버전' }
  const error = (code, message, status = 0) => new global.BoSo.ApiError(status, { code, message })
  // 아래 자료는 실제 정책·혜택·검수 결과가 아닌 화면 동작 전용 예시다.
  const exampleSource = { kind: 'example', title: '직접 작성한 화면 시연 자료 — 공식 출처 아님', url: 'https://example.invalid/policy', checked_on: '2026-11-27' }
  const version = (number, changes = {}) => ({
    version: number, title: '시연용 K-패스 안내', category: 'transport_card',
    summary: '교통카드 정책의 내용을 한곳에서 확인하는 화면 예시입니다.',
    content: number === 1 ? '초기 안내 예시: 정책 내용을 확인하는 단계만 표시했습니다. 실제 K-패스 정책이 아닙니다.' : '변경 안내 예시: 정책 내용과 함께 신청 조건·마감일을 확인하는 절차를 추가했습니다. 실제 K-패스 정책이 아닙니다.',
    change_summary: number === 1 ? '시연 자료 최초 등록' : '안내 문구와 확인 절차를 보완한 변경 예시입니다.',
    lifecycle: 'active', effective_from: number === 1 ? '2025-01-01' : '2026-01-01', effective_until: number === 1 ? '2025-12-31' : '2026-12-31',
    reviewed_on: number === 1 ? '2025-01-01' : '2026-11-27', reviewed_by: '시연 자료 작성자', sources: [{ ...exampleSource }],
    conditions: ['본 화면의 조건은 실제 정책 자격을 의미하지 않습니다.', '공식 자료와 별도 확인이 필요한 조건을 여기에 표시합니다.'],
    actions: [{ title: '신청 조건 확인 절차 예시', description: '실제 신청을 진행하지 않습니다. 공식 원문의 조건을 확인하는 단계 예시입니다.', due_date: '2026-12-31' }],
    ai_summary: '교통 정책의 주요 내용과 확인할 절차를 간단히 표시하는 요약 예시입니다.\n실시간 AI 생성 결과가 아니며 실제 혜택을 보장하지 않습니다.',
    ...changes,
  })
  const examples = [
    { policy_key: 'demo-k-pass', is_example: true, versions: [version(1), version(2)] },
    { policy_key: 'demo-climate-card', is_example: true, versions: [version(1, { title: '시연용 기후동행카드 안내', effective_from: '2026-01-01', effective_until: null, reviewed_on: '2026-11-26', summary: '카드별 안내와 별도 확인 조건을 표시하는 예시입니다.', content: '실제 기후동행카드의 사용 범위·금액·상품 조건은 포함하지 않습니다. 특정 카드 보유만으로 대상 여부를 판단하지 않습니다.', ai_summary: null })] },
    { policy_key: 'demo-fare', is_example: true, versions: [version(1, { title: '시연용 교통 요금 안내', category: 'transport_fare', effective_from: '2025-01-01', effective_until: '2025-12-31', reviewed_on: '2025-01-01', summary: '기간이 만료된 정책의 표시와 이전 안내를 확인하는 예시입니다.', content: '실제 교통 요금 변경이 아닙니다. 적용 기간이 지난 자료를 구분하는 화면 예시입니다.', actions: [] })] },
    { policy_key: 'demo-support', is_example: true, versions: [version(1, { title: '시연용 교통 지원 종료 안내', category: 'transport_support', lifecycle: 'ended', effective_from: '2026-01-01', effective_until: null, reviewed_on: '2026-11-25', summary: '종료된 지원 안내를 다른 정책과 구분하는 예시입니다.', content: '실제 교통 지원의 종료를 뜻하지 않습니다. 종료된 정책에는 새 행동을 안내하지 않는 흐름을 보여 줍니다.', actions: [] })] },
    { policy_key: 'demo-transit', is_example: true, versions: [version(1, { title: '시연용 대중교통 이용 안내', category: 'transport_service', effective_from: '2026-01-01', effective_until: null, reviewed_on: '2026-11-24', summary: '교통 서비스 카테고리와 정책 검색을 확인하는 예시입니다.', content: '실제 서비스 변경이나 운행 공지가 아닙니다. 서비스 안내를 분류해 보여 주는 예시입니다.' })] },
  ]
  const copy = (value) => JSON.parse(JSON.stringify(value))

  function safePolicyUrl(value) {
    try {
      if (typeof value !== 'string' || /[\s\\]/.test(value) || [...value].some((character) => character.charCodeAt(0) < 32)) return null
      const url = new URL(value)
      if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.search || url.hash || url.port) return null
      return url.href
    } catch { return null }
  }

  function normalizePolicyFilters({ q = '', category = '', state = '', page = 1 } = {}) {
    if (typeof q !== 'string' || q.trim().length > 100 ||
      category !== '' && !Object.hasOwn(categories, category) || state !== '' && !['active', 'ended', 'expired', 'all'].includes(state) ||
      !/^\d{1,5}$/.test(String(page)) || Number(page) < 1) throw error('INVALID_POLICY_FILTER', '검색어는 100자 이내로 입력하고 검색 조건을 다시 선택해 주세요.')
    return { q: q.trim(), category, state, page: Number(page) }
  }

  function createPolicies({ services, auth, store, now = Date.now }) {
    const today = () => new Date(now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const live = services.mode !== 'demo'
    const endpoint = '/api/v1/policies'
    const invalid = () => error('INVALID_RESPONSE', '서버 응답 형식을 확인할 수 없습니다.')
    const uuid = (value) => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    const date = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
    const text = (value) => typeof value === 'string' && value.length > 0 && value.length <= 10000
    function row(value, detail = false) {
      if (!value || !uuid(value.policy_id) || !uuid(value.version_id) || !text(value.policy_key) || !Number.isInteger(value.version) || value.version < 1 || !text(value.title) || !text(value.summary) || !Object.hasOwn(categories, value.category) || !['active', 'ended', 'expired', 'superseded'].includes(value.state) || typeof value.is_current !== 'boolean' || !date(value.effective_from) || !(value.effective_until === null || date(value.effective_until)) || !date(value.reviewed_on)) throw invalid()
      if (detail && (!text(value.content) || !text(value.change_summary) || !['active', 'ended'].includes(value.lifecycle) || !value.eligibility || !Array.isArray(value.eligibility.additional_requirements) || !value.eligibility.additional_requirements.every(text) || !Array.isArray(value.sources) || !Array.isArray(value.actions))) throw invalid()
      if (detail) {
        for (const source of value.sources) if (!text(source.title) || !['public_api', 'official_page', 'example'].includes(source.kind) || !safePolicyUrl(source.url) || !date(source.checked_on)) throw invalid()
        for (const action of value.actions) if (!uuid(action.id) || !text(action.title) || !text(action.description) || !(action.due_date === null || date(action.due_date))) throw invalid()
      }
      const conditions = detail ? [...value.eligibility.additional_requirements] : []
      if (detail) {
        if (value.eligibility.age_min != null) conditions.push(`최소 나이: ${value.eligibility.age_min}세`)
        if (value.eligibility.age_max != null) conditions.push(`최대 나이: ${value.eligibility.age_max}세`)
        for (const [key, label] of [['region_codes', '지역 코드'], ['transport_cards', '교통카드 코드'], ['transport_modes', '이동 수단 코드']]) {
          const values = value.eligibility[key]
          if (values !== undefined && (!Array.isArray(values) || !values.every(text))) throw invalid()
          if (values?.length) conditions.push(`${label}: ${values.join(', ')}`)
        }
        if (value.eligibility.requires_confirmation) conditions.push('공식 조건의 추가 확인이 필요합니다.')
      }
      return { ...value, is_example: detail && value.sources.some((source) => source.kind === 'example'), conditions, ai_summary: value.summary }
    }
    async function request(path, { related = false, ...options } = {}) {
      const captured = store?.getState().auth
      if (related && captured?.status !== 'authenticated') throw error('AUTH_REQUIRED', '로그인이 필요합니다.', 401)
      const result = await (related ? auth.request(endpoint + path, options) : services.request(endpoint + path, options))
      if (related && store.getState().auth !== captured) throw error('AUTH_REQUIRED', '인증 상태가 변경되었습니다.', 401)
      return result
    }
    function validatePage(value) {
      if (!value || !Array.isArray(value.items) || !Number.isSafeInteger(value.total) || value.total < 0 || !Number.isInteger(value.limit) || value.limit < 1 || value.limit > 100 || !Number.isSafeInteger(value.offset) || value.offset < 0 || !date(value.reference_date) || value.items.length > value.limit) throw invalid()
      return { ...value, items: value.items.map((item) => row(item)) }
    }
    function pathFor(id) {
      if (!uuid(id)) throw error('POLICY_NOT_FOUND', 'ID를 확인해 주세요.', 404)
      return '/' + id
    }
    function snapshot(policy, row) {
      const state = row.lifecycle === 'ended' ? 'ended' : row.effective_until && row.effective_until < today() ? 'expired' : 'active'
      return copy({ ...row, sources: row.sources.map((source) => ({ ...source, checked_on: row.reviewed_on })), policy_key: policy.policy_key, is_example: true, state, reference_date: today() })
    }
    function current(policy) {
      return policy.versions.filter((row) => row.effective_from <= today()).sort((a, b) => b.effective_from.localeCompare(a.effective_from) || b.version - a.version)[0]
    }
    return Object.freeze({
      async categories(options = {}) {
        if (!live) return Object.entries(categories).map(([code, label]) => ({ code, label }))
        const values = await request('/categories', options)
        if (!Array.isArray(values) || values.length !== 4 || new Set(values.map((item) => item.code)).size !== 4 || values.some((item) => !Object.hasOwn(categories, item.code) || !text(item.label))) throw invalid()
        return values
      },
      async versions(id, { limit = 20, offset = 0, ...options } = {}) {
        return validatePage(await request(pathFor(id) + '/versions?' + new URLSearchParams({ limit, offset }), options))
      },
      async version(id, version, options = {}) {
        if (!Number.isInteger(version) || version < 1) throw error('INVALID_POLICY_FILTER', '버전 번호를 확인해 주세요.')
        return row(await request(pathFor(id) + '/versions/' + version, options), true)
      },
      async sources(id, options = {}) {
        const result = await request(pathFor(id) + '/sources', options)
        if (result?.policy_id !== id || !uuid(result.version_id) || !Array.isArray(result.sources) || result.sources.some((source) => !text(source.title) || !date(source.checked_on) || !safePolicyUrl(source.url))) throw invalid()
        return result
      },
      async changes(id, { fromVersion, toVersion, ...options } = {}) {
        const query = new URLSearchParams()
        for (const [key, value] of [['from_version', fromVersion], ['to_version', toVersion]]) {
          if (value === undefined) continue
          if (!Number.isInteger(value) || value < 1) throw error('INVALID_POLICY_FILTER', '버전 번호를 확인해 주세요.')
          query.set(key, value)
        }
        const result = await request(pathFor(id) + '/changes?' + query, options)
        if (!result || !Array.isArray(result.changed_fields) || !result.changed_fields.every(text)) throw invalid()
        return { before: result.before === null ? null : row(result.before, true), after: row(result.after, true), changed_fields: result.changed_fields }
      },
      async list(filters, { cards = null, related = false, eligibility, signal } = {}) {
        const normalized = normalizePolicyFilters(filters)
        if (live) {
          const query = new URLSearchParams({ state: normalized.state || 'all', limit: '20', offset: String((normalized.page - 1) * 20) })
          for (const key of ['q', 'category']) if (normalized[key]) query.set(key, normalized[key])
          if (eligibility !== undefined) {
            if (!related || !['eligible', 'not_eligible', 'unknown'].includes(eligibility)) throw error('INVALID_POLICY_FILTER', '대상 필터를 확인해 주세요.')
            query.set('eligibility', eligibility)
          }
          const result = validatePage(await request((related ? '/for-me' : '') + '?' + query, { related, signal }))
          if (related && result.items.some((item) => !['eligible', 'not_eligible', 'unknown'].includes(item.eligibility_state) || !Array.isArray(item.eligibility_reasons) || !item.eligibility_reasons.every(text))) throw invalid()
          return { ...result, pages: Math.max(1, Math.ceil(result.total / result.limit)), filters: normalized }
        }
        const items = examples.flatMap((policy) => current(policy) ? [snapshot(policy, current(policy))] : [])
          .filter((row) => (cards === null || cards.some((card) => ({ k_pass: 'demo-k-pass', climate_card: 'demo-climate-card' })[card] === (row.policy_id || row.policy_key))) && (!normalized.q || (row.title + ' ' + row.summary + ' ' + row.change_summary).toLocaleLowerCase('ko-KR').includes(normalized.q.toLocaleLowerCase('ko-KR'))) &&
            (!normalized.category || row.category === normalized.category) && (!normalized.state || normalized.state === 'all' || row.state === normalized.state))
          .sort((a, b) => b.reviewed_on.localeCompare(a.reviewed_on) || a.policy_key.localeCompare(b.policy_key))
        const pages = Math.max(1, Math.ceil(items.length / 3))
        const page = Math.min(normalized.page, pages)
        return { items: items.slice((page - 1) * 3, page * 3), total: items.length, pages, filters: { ...normalized, page } }
      },
      async assessment(id, options = {}) {
        if (!live) return null
        pathFor(id)
        for (let offset = 0; ; offset += 100) {
          const result = validatePage(await request('/for-me?' + new URLSearchParams({ state: 'all', limit: '100', offset: String(offset) }), { ...options, related: true }))
          const selected = result.items.find((item) => item.policy_id === id)
          if (selected) {
            if (!['eligible', 'not_eligible', 'unknown'].includes(selected.eligibility_state) || !Array.isArray(selected.eligibility_reasons) || !selected.eligibility_reasons.every(text)) throw invalid()
            return selected
          }
          if (offset + result.items.length >= result.total) return null
          if (!result.items.length) throw invalid()
        }
      },
      async detail(id, { version, versionId, ...options } = {}) {
        if (live) {
          if (versionId !== undefined) {
            if (!uuid(versionId) || version !== undefined) throw error('INVALID_POLICY_FILTER', '버전 정보를 확인해 주세요.')
            for (let offset = 0; ; offset += 100) {
              const history = await this.versions(id, { ...options, limit: 100, offset })
              const selected = history.items.find((item) => item.version_id === versionId)
              if (selected) { version = selected.version; break }
              if (offset + history.items.length >= history.total) throw error('POLICY_NOT_FOUND', '알림의 정책 버전을 찾을 수 없습니다.', 404)
              if (!history.items.length) throw invalid()
            }
          }
          const policy = version === undefined ? row(await request(pathFor(id), options), true) : await this.version(id, version, options)
          const changes = await this.changes(id, { ...options, toVersion: policy.version })
          return { policy, previous: changes.before }
        }
        const policy = examples.find((item) => item.policy_key === id)
        const selected = policy && current(policy)
        if (!selected) throw error('POLICY_NOT_FOUND', '정책을 찾을 수 없습니다.', 404)
        return { policy: snapshot(policy, selected), previous: policy.versions.filter((row) => row.version < selected.version).sort((a, b) => b.version - a.version)[0] ? snapshot(policy, policy.versions.filter((row) => row.version < selected.version).sort((a, b) => b.version - a.version)[0]) : null }
      },
    })
  }

  function policyMessage(problem) {
    if (['POLICY_API_UNAVAILABLE', 'INVALID_POLICY_FILTER', 'POLICY_NOT_FOUND'].includes(problem?.code)) return problem.message
    return '정책 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'
  }

  function policyHref(filters = {}, id = null) {
    const query = new URLSearchParams()
    for (const name of ['q', 'category', 'state', 'page', 'tab']) if (filters[name]) query.set(name, filters[name])
    if (id !== null) query.set('id', id)
    return '#/policies' + (query.size ? '?' + query : '')
  }
  function fillPolicyMeta(scope, row) {
    const text = (name, value) => { scope.querySelector(`[data-policy-${name}]`).textContent = value }
    text('category', categories[row.category])
    text('state', states[row.state])
    text('summary', row.summary)
    text('period', (row.is_example ? '적용 기간(시연): ' : '적용 기간: ') + row.effective_from + ' ~ ' + (row.effective_until || '종료일 미정'))
    text('review', `검수일${row.is_example ? '(시연)' : ''}: ${row.reviewed_on} · 버전 ${row.version}`)
  }
  function policyEligibilityMessage(row) {
    const status = { eligible: '대상 조건 충족', not_eligible: '대상 조건 미충족', unknown: '추가 확인 필요' }[row.eligibility_state]
    if (!status) return ''
    const labels = { age: '나이', region_code: '거주 지역', transport_cards: '보유 교통카드', transport_modes: '이동 수단' }
    const reasons = row.eligibility_reasons.map((code) => {
      if (code === 'additional_confirmation') return '공식 조건의 추가 확인이 필요합니다.'
      if (code === 'policy_inactive') return '현재 적용 중인 정책이 아닙니다.'
      if (Object.hasOwn(labels, code)) return labels[code] + (row.eligibility_state === 'not_eligible' ? ' 조건을 충족하지 않습니다.' : ' 정보 확인이 필요합니다.')
      return '상세에서 대상 조건을 확인해 주세요.'
    })
    return [status, ...new Set(reasons)].join(' · ')
  }
  function policyCard(row, filters, home = false) {
    const fragment = document.getElementById('policy-card').content.cloneNode(true)
    const article = fragment.querySelector('article')
    fillPolicyMeta(article, row)
    article.querySelector('[data-policy-example]').hidden = !row.is_example
    const link = article.querySelector('[data-policy-link]')
    link.textContent = row.title
    link.href = policyHref(filters, (row.policy_id || row.policy_key))
    article.querySelector('[data-policy-card-detail]').href = link.href
    article.querySelector('[data-policy-card-change]').textContent = policyEligibilityMessage(row) || row.change_summary || '상세에서 변경 내용을 확인해 주세요.'
    article.querySelector('[data-policy-card-before]').textContent = row.version > 1 ? '이전 정책 안내를 확인해 주세요.' : '이전 버전이 없는 최초 안내입니다.'
    article.querySelector('[data-policy-card-after]').textContent = row.summary
    if (home) {
      const heading = document.createElement('h3')
      heading.append(link)
      article.querySelector('h2').replaceWith(heading)
    }
    return fragment
  }

  function mountPolicies(main, { policies, services, profile, store, home = false }) {
    let disposed = false
    let sequence = 0
    const controller = new AbortController()
    const params = new URLSearchParams(global.location.hash.split('?')[1] || '')
    const id = home ? null : params.get('id')
    const tab = params.get('tab') === 'related' ? 'related' : 'all'
    const capturedAuth = store.getState().auth
    let cards = null
    let categoryLabels = categories
    const find = (name) => main.querySelector(`[data-policy-${name}]`)
    const status = home ? find('home-status') : find('status')
    const list = home ? find('home-list') : find('list')
    const retry = home ? null : find('retry')
    const filters = Object.fromEntries(['q', 'category', 'state', 'page'].filter((name) => params.has(name)).map((name) => [name, params.get(name)]))
    if (id !== null) find('back').href = policyHref({ ...filters, tab })
    for (const link of main.querySelectorAll('[data-policy-tab]')) {
      const active = link.dataset.policyTab === tab
      link.classList.toggle('policy-tab--active', active)
      if (active) link.setAttribute('aria-current', 'page')
    }
    async function impact() {
      if (home) return
      const value = find('my-cards')
      if (capturedAuth.status !== 'authenticated') {
        value.textContent = '로그인 후 확인할 수 있어요.'
        return
      }
      try {
        const signal = global.AbortSignal?.any && global.AbortSignal?.timeout ? global.AbortSignal.any([controller.signal, global.AbortSignal.timeout(15000)]) : controller.signal
        const saved = await profile.load({ signal })
        if (disposed || store.getState().auth !== capturedAuth) return
        cards = saved.profile.transport_cards
        value.textContent = cards.length ? cards.map((code) => saved.options.transport_cards.find((item) => item.code === code)?.label || code).join(', ') : '등록한 카드가 없어요.'
        find('related-note').textContent = services.mode === 'demo' ? '등록한 카드와 관련된 안내입니다. 정책 적용 대상 여부를 뜻하지 않습니다.' : '맞춤 목록에서 서버의 대상 판단과 추가 확인 사유를 확인해 주세요.'
      } catch {
        if (!disposed) value.textContent = '교통 정보를 확인하지 못했어요. 내 정보에서 다시 확인해 주세요.'
      }
    }
    const fail = (problem) => {
      status.textContent = policyMessage(problem)
      status.setAttribute('role', 'alert')
      if (retry) retry.hidden = problem.code === 'POLICY_API_UNAVAILABLE'
    }
    function detail({ policy, previous }) {
      const scope = find('detail')
      fillPolicyMeta(scope, policy)
      scope.querySelector('[data-policy-category]').textContent = categoryLabels[policy.category]
      scope.querySelector('[data-policy-example]').hidden = !policy.is_example
      find('summary-note').textContent = policy.is_example ? '미리 작성한 요약 예시입니다.' : '서버에 저장된 요약입니다. 별도 AI 생성 기능은 제공하지 않습니다.'
      find('source-note').textContent = policy.is_example ? '시연 자료입니다. 예시 주소는 연결하지 않습니다.' : '공식 출처와 확인일을 살펴보세요.'
      scope.querySelector('h1').textContent = policy.title
      document.title = policy.title + ' | BoSo'
      find('content').textContent = policy.content
      find('ai').textContent = policy.ai_summary || '이 정책의 요약 예시가 없습니다. 정책 안내와 출처를 확인해 주세요.'
      find('change').textContent = policy.change_summary
      find('before').textContent = previous ? `버전 ${previous.version} · ${previous.effective_from}\n${previous.summary}\n${previous.content}` : '이전 버전이 없는 최초 안내입니다.'
      find('after').textContent = `버전 ${policy.version} · ${policy.effective_from}\n${policy.summary}\n${policy.content}`
      find('conditions').replaceChildren(...policy.conditions.map((value) => {
        const item = document.createElement('li'); item.textContent = value; return item
      }))
      if (services.mode !== 'demo' && capturedAuth.status === 'authenticated') {
        scope.querySelector('[data-policy-assessment]')?.remove()
        const judgment = document.createElement('p')
        const current = sequence
        judgment.dataset.policyAssessment = ''
        judgment.className = 'field-help'
        judgment.setAttribute('role', 'status')
        judgment.textContent = '서버의 대상 판단을 확인하고 있어요.'
        find('conditions').parentElement.append(judgment)
        void policies.assessment(id, { signal: controller.signal }).then((result) => {
          if (disposed || sequence !== current || store.getState().auth !== capturedAuth) return
          judgment.textContent = result ? `${result.version_id === policy.version_id ? '' : '현재 버전 기준 · '}${policyEligibilityMessage(result)} · 최종 지급·신청 가능 여부는 공식 조건을 확인해 주세요.` : '현재 정책의 대상 판단이 없습니다. 공식 조건을 확인해 주세요.'
        }).catch((problem) => {
          if (!disposed && sequence === current && store.getState().auth === capturedAuth) { judgment.textContent = policyMessage(problem); judgment.setAttribute('role', 'alert') }
        })
      }
      find('actions').replaceChildren(...(policy.state === 'active' ? policy.actions : []).map((action) => {
        const item = document.createElement('li')
        item.textContent = `${action.title}: ${action.description} · 마감일${policy.is_example ? '(시연)' : ''}: ${action.due_date || '정해지지 않음'}`
        return item
      }))
      if (!find('actions').children.length) {
        const item = document.createElement('li'); item.textContent = '현재 안내할 절차가 없습니다.'; find('actions').append(item)
      }
      find('sources').replaceChildren(...policy.sources.map((source) => {
        const item = document.createElement('li')
        const description = document.createElement('p')
        description.textContent = `${source.title} · 확인일${source.kind === 'example' ? '(시연)' : ''}: ${source.checked_on}`
        const safe = source.kind !== 'example' && safePolicyUrl(source.url)
        const address = document.createElement(safe ? 'a' : 'span')
        address.textContent = source.url + (source.kind === 'example' ? ' (예시 주소, 연결하지 않음)' : '')
        if (safe) { address.href = safe; address.target = '_blank'; address.rel = 'noopener noreferrer' }
        item.append(description, address)
        return item
      }))
      if (services.mode !== 'demo') {
        let history = scope.querySelector('[data-policy-history]')
        if (!history) {
          history = document.createElement('section')
          history.className = 'card policy-panel'
          history.dataset.policyHistory = ''
          scope.querySelector('.policy-detail-main').append(history)
        }
        void showHistory(history)
      }
      scope.hidden = false
      status.textContent = policy.is_example ? '시연 정책의 상세 내용입니다. 실제 정책과 구분해 주세요.' : '서버에 등록된 정책입니다. 공식 출처와 적용 조건을 확인해 주세요.'
    }
    async function showHistory(root, offset = 0) {
      try {
        const result = await policies.versions(id, { offset, signal: controller.signal })
        if (disposed || store.getState().auth !== capturedAuth) return
        const title = document.createElement('h2'); title.textContent = '버전 이력'
        root.replaceChildren(title)
        for (const row of result.items) {
          const link = document.createElement('a')
          link.className = 'button button--secondary'
          link.textContent = `버전 ${row.version} · ${row.reviewed_on} · ${states[row.state]}`
          link.href = policyHref({ ...filters, tab }, id) + '&version=' + row.version
          root.append(link)
        }
        for (const [label, next] of [['이전 이력', offset - result.limit], ['다음 이력', offset + result.limit]]) {
          if (next < 0 || next >= result.total) continue
          const button = document.createElement('button')
          button.type = 'button'; button.className = 'button button--secondary'; button.textContent = label
          button.addEventListener('click', () => { void showHistory(root, next) })
          root.append(button)
        }
      } catch (problem) { if (!disposed && store.getState().auth === capturedAuth) fail(problem) }
    }
    async function load() {
      const current = ++sequence
      status.textContent = '정책 정보를 확인하고 있어요.'
      status.setAttribute('role', 'status')
      if (retry) { retry.disabled = true; retry.hidden = true }
      try {
        if (!home && id === null && tab === 'related' && cards === null && services.mode === 'demo') throw error('INVALID_POLICY_FILTER', '내 관련 소식은 로그인 후 내 정보에서 교통카드를 등록하면 확인할 수 있어요.')
        const result = id !== null ? await policies.detail(id, { signal: controller.signal, version: params.has('version') ? Number(params.get('version')) : undefined, versionId: params.has('version_id') ? params.get('version_id') : undefined }) : await policies.list(home ? {} : filters, { cards: !home && tab === 'related' ? cards : null, related: !home && (tab === 'related' || services.mode !== 'demo' && capturedAuth.status === 'authenticated'), signal: controller.signal })
        if (disposed || sequence !== current || store.getState().auth !== capturedAuth) return
        if (home) {
          status.textContent = '개인별 AI 추천은 준비 중입니다. 정책 목록과 요약을 확인해 주세요.'
          if (result.items[0]) find('home-link').href = policyHref({}, (result.items[0].policy_id || result.items[0].policy_key))
          return
        }
        if (id !== null) detail(result)
        else {
          list.replaceChildren(...result.items.map((row) => {
            const fragment = policyCard(row, { ...result.filters, tab }, false)
            fragment.querySelector('[data-policy-category]').textContent = categoryLabels[row.category]
            return fragment
          }))
          status.textContent = home ? '시연 정책 소식입니다. 실제 정책이 아닙니다.' : result.total ? `${services.mode === 'demo' ? '시연 정책' : '정책'} ${result.total}개 · ${result.filters.page}/${result.pages} 페이지` : '검색 결과가 없습니다. 검색어나 선택 조건을 바꿔 보세요.'
          if (!home) {
            const pagination = find('pagination')
            pagination.replaceChildren()
            for (const [label, page] of [['이전 페이지', result.filters.page - 1], ['다음 페이지', result.filters.page + 1]]) {
              if (page < 1 || page > result.pages) continue
              const link = document.createElement('a')
              link.className = 'button button--secondary'
              link.textContent = label
              link.href = policyHref({ ...result.filters, page, tab })
              pagination.append(link)
            }
          }
        }
      } catch (problem) { if (!disposed && sequence === current && store.getState().auth === capturedAuth) fail(problem) } finally { if (!disposed && retry) retry.disabled = false }
    }
    if (!home) {
      find('demo').hidden = services.mode !== 'demo'
      if (id !== null) find('back').href = policyHref({ ...filters, tab })
      else {
        const form = find('search')
        for (const [name, choices] of [['category', categories], ['state', states]]) {
          for (const [value, label] of Object.entries(choices).filter(([value]) => !['superseded', 'all'].includes(value))) {
            const option = document.createElement('option'); option.value = value; option.textContent = label; form.elements[name].append(option)
          }
          form.elements[name].value = filters[name] === 'all' ? '' : filters[name] || ''
        }
        form.elements.q.value = filters.q || ''
        form.addEventListener('submit', (event) => {
          event.preventDefault()
          const selected = { q: form.elements.q.value, category: form.elements.category.value, state: form.elements.state.value, page: 1 }
          try {
            const normalized = normalizePolicyFilters(selected)
            const target = policyHref({ ...normalized, tab })
            if (global.location.hash === target) void load()
            else global.location.hash = target
          } catch (problem) { fail(problem) }
        })

      }
      retry.addEventListener('click', () => { void load() })
    }
    const start = global.setTimeout(async () => {
      try {
        const values = await policies.categories({ signal: controller.signal })
        categoryLabels = Object.fromEntries(values.map((item) => [item.code, item.label]))
        if (disposed) return
        if (!home && id === null) {
          const select = find('search').elements.category
          select.replaceChildren(new Option('전체', ''), ...values.map((item) => new Option(item.label, item.code)))
          select.value = filters.category || ''
        }
        await impact()
        if (!disposed) void load()
      } catch (problem) { if (!disposed) fail(problem) }
    }, 0)
    return () => { disposed = true; sequence++; global.clearTimeout(start); controller.abort() }
  }

  Object.assign(global.BoSo, { createPolicies, normalizePolicyFilters, safePolicyUrl, policyMessage, policyEligibilityMessage, mountPolicies, policyHref })
})(globalThis)
