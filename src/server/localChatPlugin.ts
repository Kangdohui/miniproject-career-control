import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

type ScheduleItem = { id?: string; title?: string; start?: string; end?: string; company?: string; posting?: string; notes?: string; location?: string }
type StoredMessage = { id: string; thread_id: string; role: 'user' | 'assistant'; content: string; created_at: string }
type ToolResult = { title: string; start: string; end: string; company: string; location: string; sourceUrl: string }

const databaseDirectory = join(process.cwd(), '.local-data')
mkdirSync(databaseDirectory, { recursive: true })
const database = new DatabaseSync(join(databaseDirectory, 'career-control-chat.sqlite'))
database.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS threads (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
    content TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS messages_thread_created ON messages(thread_id, created_at);
`)
const messageColumns = database.prepare('PRAGMA table_info(messages)').all() as Array<{ name: string }>
if (!messageColumns.some(column => column.name === 'tool_json')) database.exec('ALTER TABLE messages ADD COLUMN tool_json TEXT')

function json(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}

async function body(request: IncomingMessage) {
  let raw = ''
  for await (const chunk of request) {
    raw += chunk.toString()
    if (raw.length > 2_000_000) throw new Error('요청 내용이 너무 큽니다.')
  }
  return JSON.parse(raw || '{}') as Record<string, unknown>
}

function localDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(date)
}

function extractSourceUrl(item: ScheduleItem) {
  const text = `${item.posting ?? ''} ${item.notes ?? ''}`
  return text.match(/https?:\/\/[^\s)\]}>,]+/i)?.[0] ?? ''
}

function searchSchedule(prompt: string, schedule: ScheduleItem[]): ToolResult[] {
  const now = new Date()
  const nextWeek = /다음\s*주|next week/i.test(prompt)
  const startOfNextWeek = new Date(now)
  const daysUntilMonday = ((8 - startOfNextWeek.getDay()) % 7) || 7
  startOfNextWeek.setDate(startOfNextWeek.getDate() + daysUntilMonday)
  startOfNextWeek.setHours(0, 0, 0, 0)
  const endOfNextWeek = new Date(startOfNextWeek)
  endOfNextWeek.setDate(endOfNextWeek.getDate() + 7)
  return schedule.filter(item => {
    if (!item.start) return false
    const date = new Date(item.start)
    if (Number.isNaN(date.getTime())) return false
    if (nextWeek) return date >= startOfNextWeek && date < endOfNextWeek
    return date >= new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }).sort((a, b) => new Date(a.start ?? '').getTime() - new Date(b.start ?? '').getTime()).map(item => ({
    title: item.title || item.posting || item.company || '일정',
    start: item.start || '',
    end: item.end || '',
    company: item.company || '',
    location: item.location || '',
    sourceUrl: extractSourceUrl(item),
  }))
}

function makeAnswer(prompt: string, history: StoredMessage[], results: ToolResult[]) {
  if (results.length || /일정|마감|deadline|schedule/i.test(prompt)) {
    if (!results.length) return '조회한 기간에 등록된 일정이 없습니다. 일정 탭에서 일정을 추가하면 여기서 다시 확인할 수 있습니다.'
    const earliest = results[0]
    const lines = results.slice(0, 8).map((item, index) => `${index + 1}. ${item.title} · ${localDate(item.start)}${item.company ? ` · ${item.company}` : ''}`)
    if (/마감|deadline/i.test(prompt)) return `가장 빠른 일정은 **${earliest.title}**입니다.\n\n마감 일시: ${localDate(earliest.start)}${earliest.company ? `\n회사: ${earliest.company}` : ''}${earliest.sourceUrl ? `\n공고 원문: ${earliest.sourceUrl}` : ''}\n\n확인된 일정 ${results.length}건\n${lines.join('\n')}`
    return `요청한 일정 ${results.length}건을 확인했습니다. 가장 가까운 일정은 **${earliest.title}**이며 ${localDate(earliest.start)}입니다.\n\n${lines.join('\n')}${earliest.sourceUrl ? `\n\n공고 원문: ${earliest.sourceUrl}` : ''}`
  }
  if (/방금|그 절차|첫\s*단계|첫번째|첫 번째|두\s*번째|second|first step/i.test(prompt) && history.length) {
    const previous = [...history].reverse().find(message => message.role === 'assistant' && message.content.trim())?.content ?? ''
    const steps = previous.split('\n').filter(line => /^\s*[1-9][.)]/.test(line))
    if (steps.length) {
      const firstStep = steps[0].replace(/^\s*[1-9][.)]\s*/, '')
      return `앞서 정리한 첫 번째 단계는 **${firstStep}**입니다.\n\n이 단계에서는 관련 자료와 현재 상태를 먼저 확인하고, 확인한 내용을 기록한 뒤 다음 단계로 넘어가면 됩니다.`
    }
    return `앞선 대화의 핵심은 다음과 같습니다.\n\n${previous.slice(0, 900)}`
  }
  const text = prompt.toLowerCase()
  if (/면접|interview/.test(text)) return '면접 준비를 차근히 진행해 보세요.\n\n1. 공고의 핵심 역량 세 가지를 고릅니다.\n2. 각 역량에 맞는 경험을 상황·행동·결과로 정리합니다.\n3. 1분 자기소개와 지원 동기를 연습합니다.\n4. 예상 질문에 답한 뒤 근거와 수치를 보완합니다.'
  if (/자소서|이력서|지원서|cover letter|resume|application/.test(text)) return '지원서 초안을 이렇게 다듬어 보세요.\n\n• 첫 문장에 핵심 성과를 제시합니다.\n• 본인의 행동과 선택을 구체적으로 씁니다.\n• 결과를 숫자나 변화로 보여줍니다.\n• 지원 직무와의 연결을 분명히 합니다.'
  if (/개발|코드|프로그래밍|debug|code|develop/.test(text)) return '문제를 작은 단위로 나눠 확인해 보세요.\n\n1. 기대한 결과와 실제 결과를 구분합니다.\n2. 재현 조건과 입력값을 고정합니다.\n3. 변경을 한 번에 하나씩 적용합니다.\n4. 정상 경로와 예외 상황을 함께 확인합니다.'
  if (/공모전|기획|competition|proposal/.test(text)) return '기획안을 다음 흐름으로 정리해 보세요.\n\n• 해결할 문제와 대상 사용자를 정의합니다.\n• 기존 대안의 한계를 근거와 함께 적습니다.\n• 핵심 기능을 최소 범위로 정하고 검증 방법을 붙입니다.\n• 기대 효과와 실행 일정을 연결합니다.'
  if (/자격증|공부|시험|study|certificate|exam/.test(text)) return '학습 시간을 짧은 반복 단위로 나눠 보세요.\n\n1. 핵심 개념을 복습합니다.\n2. 자료를 덮고 기억나는 내용을 적습니다.\n3. 기출 문제를 풀고 오답 이유를 기록합니다.\n4. 다음 학습 시작 때 오답을 다시 확인합니다.'
  return `요청을 실행 가능한 단계로 나눠 정리했습니다.\n\n1. 원하는 결과를 한 문장으로 구체화합니다.\n2. 필요한 자료와 남은 작업을 나열합니다.\n3. 가장 영향이 큰 첫 작업부터 처리합니다.\n4. 완료 기준과 다음 확인 시점을 정합니다.`
}

export function localChatPlugin(): Plugin {
  return {
    name: 'career-control-local-chat',
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://127.0.0.1')
        if (!url.pathname.startsWith('/api/local-chat/')) return next()
        try {
          if (request.method === 'GET' && url.pathname === '/api/local-chat/threads') {
            json(response, 200, database.prepare("SELECT id, title, created_at AS createdAt, updated_at AS updatedAt FROM threads WHERE EXISTS (SELECT 1 FROM messages WHERE messages.thread_id=threads.id AND messages.role='user' AND length(trim(messages.content))>0) ORDER BY updated_at DESC").all())
            return
          }
          if (request.method === 'POST' && url.pathname === '/api/local-chat/threads') {
            const data = await body(request)
            const id = crypto.randomUUID()
            const now = new Date().toISOString()
            const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim().slice(0, 80) : '새 대화'
            database.prepare('INSERT INTO threads(id,title,created_at,updated_at) VALUES(?,?,?,?)').run(id, title, now, now)
            json(response, 201, { id, title, createdAt: now, updatedAt: now })
            return
          }
          const threadMatch = url.pathname.match(/^\/api\/local-chat\/threads\/([0-9a-f-]+)$/i)
          if (request.method === 'PATCH' && threadMatch) {
            const data = await body(request)
            const title = typeof data.title === 'string' ? data.title.trim().slice(0, 80) : ''
            if (!title) { json(response, 400, { error: '대화 제목을 입력해 주세요.' }); return }
            const result = database.prepare('UPDATE threads SET title=?, updated_at=? WHERE id=?').run(title, new Date().toISOString(), threadMatch[1])
            if (!result.changes) { json(response, 404, { error: '대화를 찾을 수 없습니다.' }); return }
            json(response, 200, { id: threadMatch[1], title })
            return
          }
          if (request.method === 'DELETE' && threadMatch) {
            database.prepare('DELETE FROM threads WHERE id=?').run(threadMatch[1])
            json(response, 200, { ok: true })
            return
          }
          const addMessageMatch = url.pathname.match(/^\/api\/local-chat\/threads\/([0-9a-f-]+)\/messages$/i)
          if (request.method === 'POST' && addMessageMatch) {
            const data = await body(request)
            const role = data.role === 'user' || data.role === 'assistant' ? data.role : null
            const content = typeof data.content === 'string' ? data.content.slice(0, 200_000) : ''
            if (!role) { json(response, 400, { error: '메시지 역할을 확인해 주세요.' }); return }
            const threadId = addMessageMatch[1]
            const thread = database.prepare('SELECT id FROM threads WHERE id=?').get(threadId)
            if (!thread) { json(response, 404, { error: '대화를 찾을 수 없습니다.' }); return }
            const id = crypto.randomUUID()
            const createdAt = new Date().toISOString()
            const toolJson = data.tool && typeof data.tool === 'object' ? JSON.stringify(data.tool) : null
            database.prepare('INSERT INTO messages(id,thread_id,role,content,created_at,tool_json) VALUES(?,?,?,?,?,?)').run(id, threadId, role, content, createdAt, toolJson)
            database.prepare('UPDATE threads SET updated_at=? WHERE id=?').run(createdAt, threadId)
            json(response, 201, { id, role, content, createdAt, tool: toolJson ? JSON.parse(toolJson) : null })
            return
          }
          const messagesMatch = url.pathname.match(/^\/api\/local-chat\/threads\/([0-9a-f-]+)\/messages$/i)
          if (request.method === 'GET' && messagesMatch) {
            const rows = database.prepare('SELECT id, role, content, created_at AS createdAt, tool_json AS toolJson FROM messages WHERE thread_id=? ORDER BY created_at').all(messagesMatch[1]) as Array<{ id: string; role: string; content: string; createdAt: string; toolJson: string | null }>
            json(response, 200, rows.map(row => ({ ...row, tool: row.toolJson ? JSON.parse(row.toolJson) : null, toolJson: undefined })))
            return
          }
          if (request.method === 'POST' && url.pathname === '/api/local-chat/schedule-search') {
            const data = await body(request)
            const prompt = typeof data.prompt === 'string' ? data.prompt.trim().slice(0, 12000) : ''
            const schedule = Array.isArray(data.schedule) ? data.schedule as ScheduleItem[] : []
            if (!prompt) { json(response, 400, { error: '검색할 내용을 입력해 주세요.' }); return }
            response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
            const emit = (payload: unknown) => response.write(`data: ${JSON.stringify(payload)}\n\n`)
            const runningTool = { name: 'search_schedule', label: '일정 조회 중', status: 'running', results: [] as ToolResult[] }
            emit({ type: 'tool_start', tool: runningTool })
            await new Promise(resolve => setTimeout(resolve, 160))
            const results = searchSchedule(prompt, schedule)
            const completedTool = { name: 'search_schedule', label: `일정 조회 완료 · ${results.length}건`, status: 'complete', results }
            emit({ type: 'tool_complete', tool: completedTool })
            response.end()
            return
          }          const streamMatch = url.pathname.match(/^\/api\/local-chat\/threads\/([0-9a-f-]+)\/stream$/i)
          if (request.method === 'POST' && streamMatch) {
            const threadId = streamMatch[1]
            const data = await body(request)
            const prompt = typeof data.prompt === 'string' ? data.prompt.trim().slice(0, 12000) : ''
            if (!prompt) { json(response, 400, { error: '메시지를 입력해 주세요.' }); return }
            const thread = database.prepare('SELECT id FROM threads WHERE id=?').get(threadId)
            if (!thread) { json(response, 404, { error: '대화를 찾을 수 없습니다.' }); return }
            const history = database.prepare('SELECT id, thread_id, role, content, created_at FROM messages WHERE thread_id=? ORDER BY created_at DESC LIMIT 30').all(threadId).reverse() as StoredMessage[]
            const now = new Date().toISOString()
            const userId = crypto.randomUUID()
            const assistantId = crypto.randomUUID()
            database.prepare('INSERT INTO messages(id,thread_id,role,content,created_at) VALUES(?,?,?,?,?)').run(userId, threadId, 'user', prompt, now)
            database.prepare('INSERT INTO messages(id,thread_id,role,content,created_at) VALUES(?,?,?,?,?)').run(assistantId, threadId, 'assistant', '', new Date(Date.now()+1).toISOString())
            database.prepare('UPDATE threads SET updated_at=? WHERE id=?').run(now, threadId)
            response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
            const emit = (payload: unknown) => response.write(`data: ${JSON.stringify(payload)}\n\n`)
            let disconnected = false
            let content = ''
            response.on('close', () => {
              if (!response.writableEnded) {
                disconnected = true
                const stopped = content ? `${content}\n\n생성 중지됨` : '생성이 중지되었습니다.'
                database.prepare('UPDATE messages SET content=? WHERE id=?').run(stopped, assistantId)
              }
            })
            const schedule = Array.isArray(data.schedule) ? data.schedule as ScheduleItem[] : []
            const wantsSchedule = /일정|마감|공고|면접|schedule|deadline|posting/i.test(prompt)
            let toolResults: ToolResult[] = []
            if (wantsSchedule) {
              const runningTool = { name: 'search_schedule', label: '일정 확인 중', status: 'running', results: [] as ToolResult[] }
              database.prepare('UPDATE messages SET tool_json=? WHERE id=?').run(JSON.stringify(runningTool), assistantId)
              emit({ type: 'tool_start', tool: runningTool })
              await new Promise(resolve => setTimeout(resolve, 180))
              if (disconnected) return
              toolResults = searchSchedule(prompt, schedule)
              const completedTool = { name: 'search_schedule', label: `도구 완료 · ${toolResults.length}건 찾음`, status: 'complete', results: toolResults }
              database.prepare('UPDATE messages SET tool_json=? WHERE id=?').run(JSON.stringify(completedTool), assistantId)
              emit({ type: 'tool_complete', tool: completedTool })
            }
            const answer = makeAnswer(prompt, history, toolResults)
            for (let index = 0; index < answer.length; index += 4) {
              if (disconnected) break
              const chunk = answer.slice(index, index + 4)
              content += chunk
              emit({ type: 'delta', delta: chunk })
              database.prepare('UPDATE messages SET content=? WHERE id=?').run(content, assistantId)
              await new Promise(resolve => setTimeout(resolve, 18))
            }
            if (disconnected) return
            emit({ type: 'done' })
            response.end()
            return
          }
          json(response, 404, { error: '요청 경로를 찾을 수 없습니다.' })
        } catch (error) {
          if (!response.headersSent) json(response, 500, { error: error instanceof Error ? error.message : '채팅 요청을 처리하지 못했습니다.' })
          else response.end()
        }
      })
    },
  }
}
