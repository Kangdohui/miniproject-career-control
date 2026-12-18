import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const databasePath = resolve(process.argv[2] ?? join(process.cwd(), '.local-data', 'career-control-chat.sqlite'))
if (existsSync(databasePath)) {
  console.error(`데이터베이스가 이미 있어 그대로 두었습니다: ${databasePath}`)
  process.exit(1)
}

mkdirSync(dirname(databasePath), { recursive: true })
const database = new DatabaseSync(databasePath)
try {
  database.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE threads (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE messages (
      id TEXT PRIMARY KEY,
      thread_id TEXT NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      tool_json TEXT
    );
    CREATE INDEX messages_thread_created ON messages(thread_id, created_at);
  `)

  const now = new Date()
  const monday = new Date(now)
  monday.setHours(0, 0, 0, 0)
  monday.setDate(monday.getDate() + (((8 - monday.getDay()) % 7) || 7))
  const deadline = new Date(monday)
  deadline.setDate(deadline.getDate() + 2)
  deadline.setHours(17, 0, 0, 0)
  const end = new Date(deadline.getTime() + 60 * 60 * 1000)
  const iso = date => date.toISOString()
  const threadId = randomUUID()
  const createdAt = new Date(now.getTime() - 60_000)
  const tool = {
    name: 'search_schedule',
    label: '도구 완료 · 1건 찾음',
    status: 'complete',
    results: [{
      title: '샘플테크 백엔드 지원 마감',
      start: iso(deadline),
      end: iso(end),
      company: '샘플테크',
      location: '온라인',
      sourceUrl: 'https://example.com/jobs/sample-tech-backend',
    }],
  }
  const dateLabel = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' }).format(deadline)
  const answer = `다음 주에 등록된 가상 일정 1건을 확인했습니다.\n\n1. 샘플테크 백엔드 지원 마감 · ${dateLabel}\n\n공고 원문: https://example.com/jobs/sample-tech-backend`
  const insertThread = database.prepare('INSERT INTO threads(id,title,created_at,updated_at) VALUES(?,?,?,?)')
  const insertMessage = database.prepare('INSERT INTO messages(id,thread_id,role,content,created_at,tool_json) VALUES(?,?,?,?,?,?)')
  database.exec('BEGIN')
  insertThread.run(threadId, '다음 주 마감 일정 확인', iso(createdAt), iso(now))
  insertMessage.run(randomUUID(), threadId, 'user', '다음 주 마감 일정을 찾아줘', iso(createdAt), null)
  insertMessage.run(randomUUID(), threadId, 'assistant', answer, iso(now), JSON.stringify(tool))
  database.exec('COMMIT')
  console.log(`가상 데모 대화 1건을 만들었습니다: ${databasePath}`)
} catch (error) {
  try { database.exec('ROLLBACK') } catch {}
  database.close()
  throw error
}
database.close()

