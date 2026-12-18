const baseUrl = process.env.CAREER_CONTROL_URL ?? 'http://127.0.0.1:5180'

function dateOffset(days) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + days)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}T12:00:00`
}

const today = new Date()
today.setHours(12, 0, 0, 0)
const daysUntilMonday = ((8 - today.getDay()) % 7) || 7
const events = [
  { id: 'eval-yesterday', title: 'YESTERDAY', start: dateOffset(-1) },
  { id: 'eval-today', title: 'TODAY', start: dateOffset(0) },
  { id: 'eval-tomorrow', title: 'TOMORROW', start: dateOffset(1) },
  { id: 'eval-deadline', title: 'NW_APPLICATION_DEADLINE', start: dateOffset(daysUntilMonday) },
  { id: 'eval-interview', title: 'NW_INTERVIEW', start: dateOffset(daysUntilMonday + 2) },
  { id: 'eval-study', title: 'NW_STUDY', start: dateOffset(daysUntilMonday + 5) },
  { id: 'eval-following-week', title: 'FOLLOWING_WEEK', start: dateOffset(daysUntilMonday + 8) },
  { id: 'eval-next-month', title: 'NEXT_MONTH', start: dateOffset(40) },
]

const tests = [
  { prompt: '다음 주 일정 찾아줘', results: ['NW_APPLICATION_DEADLINE', 'NW_INTERVIEW', 'NW_STUDY'] },
  { prompt: '다음주 일정 보여줘', results: ['NW_APPLICATION_DEADLINE', 'NW_INTERVIEW', 'NW_STUDY'] },
  { prompt: 'next week schedule', results: ['NW_APPLICATION_DEADLINE', 'NW_INTERVIEW', 'NW_STUDY'] },
  { prompt: 'show next week schedule', results: ['NW_APPLICATION_DEADLINE', 'NW_INTERVIEW', 'NW_STUDY'] },
  { prompt: '이번 주 일정', results: events.filter(event => {
    const start = new Date(event.start)
    const nextMonday = new Date(today)
    nextMonday.setDate(nextMonday.getDate() + daysUntilMonday)
    nextMonday.setHours(0, 0, 0, 0)
    return start >= today && start < nextMonday
  }).map(event => event.title) },
  { prompt: '오늘 일정', results: ['TODAY'] },
  { prompt: '내일 일정', results: ['TOMORROW'] },
  { prompt: '지난주 일정', results: [] },
  { prompt: '다음 달 일정', results: ['NEXT_MONTH'] },
  { prompt: '향후 7일 일정', results: events.filter(event => {
    const start = new Date(event.start)
    const end = new Date(today)
    end.setDate(end.getDate() + 7)
    return start >= today && start < end
  }).map(event => event.title) },
  { prompt: '다음 주 면접 일정만 보여줘', results: ['NW_INTERVIEW'] },
  { prompt: '다음 주 마감 일정만 보여줘', results: ['NW_APPLICATION_DEADLINE'] },
  { prompt: '다음 주 일정 찾아줘', schedule: [], results: [] },
  { prompt: '자소서 첨삭해줘', noTool: true, answerIncludes: '지원서 초안을' },
  { prompt: '면접 준비 계획 세워줘', noTool: true, answerIncludes: '1분 자기소개와 지원 동기를 연습합니다.' },
  { prompt: '자격증 공부 순서 알려줘', noTool: true, answerIncludes: '핵심 개념을 복습합니다.' },
  { prompt: '그거 알려줘', noTool: true, answerIncludes: '먼저 원하는 결과를 확인할게요.' },
  { prompt: '개발 오류 해결 방법 알려줘', noTool: true, answerIncludes: '기대한 결과와 실제 결과를 구분합니다.' },
  { prompt: '공모전 기획 순서 알려줘', noTool: true, answerIncludes: '해결할 문제와 대상 사용자를 정의합니다.' },
  { prompts: ['개발 오류 해결 방법 알려줘', '방금 그 절차에서 첫 단계만'], noTool: true, answerIncludes: '기대한 결과와 실제 결과를 구분합니다.' },
]

async function request(path, init) {
  const response = await fetch(new URL(path, baseUrl), init)
  if (!response.ok) throw new Error(`${path} 요청 실패 · HTTP ${response.status}`)
  return response
}

async function createThread(title) {
  const response = await request('/api/local-chat/threads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  })
  return (await response.json()).id
}

async function stream(threadId, prompt, schedule) {
  const response = await request(`/api/local-chat/threads/${threadId}/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, schedule }),
  })
  const raw = await response.text()
  const events = raw.split(/\r?\n/).filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6)))
  const tool = events.find(event => event.type === 'tool_complete')?.tool
  const answer = events.filter(event => event.type === 'delta').map(event => event.delta).join('')
  return { tool, answer }
}

async function deleteThread(threadId) {
  await fetch(new URL(`/api/local-chat/threads/${threadId}`, baseUrl), { method: 'DELETE' })
}

async function run() {
  await request('/', { method: 'GET' })
  let passed = 0
  const results = []

  for (const [index, test] of tests.entries()) {
    const threadId = await createThread(`local-chat-evaluation-${index + 1}`)
    let actual = { titles: [], answer: '', toolCalled: false }
    try {
      for (const [turn, prompt] of (test.prompts ?? [test.prompt]).entries()) {
        const result = await stream(threadId, prompt, test.schedule ?? events)
        actual = {
          titles: result.tool?.results?.map(item => item.title) ?? [],
          answer: result.answer,
          toolCalled: Boolean(result.tool),
        }
        if (turn < (test.prompts?.length ?? 1) - 1) continue
      }

      const matches = test.noTool
        ? !actual.toolCalled && actual.answer.includes(test.answerIncludes)
        : actual.toolCalled && JSON.stringify(actual.titles) === JSON.stringify(test.results)
      if (matches) passed += 1
      results.push({ number: index + 1, prompt: test.prompt ?? test.prompts.at(-1), passed: matches })
    } finally {
      await deleteThread(threadId)
    }
  }

  const rate = ((passed / tests.length) * 100).toFixed(0)
  console.log(`로컬 채팅 평가 ${passed}/${tests.length} (${rate}%)`)
  for (const result of results) console.log(`${result.passed ? 'PASS' : 'FAIL'} ${String(result.number).padStart(2, '0')} ${result.prompt}`)
  console.log('이 평가는 합성 일정과 로컬 응답 경로만 검사합니다. 외부 ChatGPT 모델/API는 호출하지 않습니다.')
  if (passed !== tests.length) process.exitCode = 1
}

run().catch(error => {
  console.error(error instanceof Error ? error.message : error)
  console.error('개발 서버가 실행 중인지 확인해 주세요. 기본 주소는 http://127.0.0.1:5180 입니다.')
  process.exitCode = 1
})
