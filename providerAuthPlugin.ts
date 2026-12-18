import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

type Provider = 'google' | 'kakao'
type ProviderConfig = { googleClientId?: string; googleClientSecret?: string; kakaoRestApiKey?: string; kakaoClientSecret?: string }
type PendingAuth = { provider: Provider; redirectUri: string; origin: string; expiresAt: number }
type UserSession = { provider: Provider; email: string; accessToken?: string; refreshToken?: string; tokenExpiresAt?: number }
type MemoRecord = { id: string; title: string; content: string; scheduledAt: string; updatedAt: string }

const pending = new Map<string, PendingAuth>()
let userSession: UserSession | null = null

function json(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}

function requestLocalOrigin(request: IncomingMessage, port: number) {
  const suppliedOrigin = request.headers.origin
  const candidate = suppliedOrigin ?? (request.headers.host ? `http://${request.headers.host}` : '')
  try {
    const parsed = new URL(candidate)
    const localHost = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost'
    return localHost && parsed.protocol === 'http:' && Number(parsed.port || 80) === port && (!suppliedOrigin || parsed.origin === suppliedOrigin) ? parsed.origin : null
  } catch { return null }
}
function escapeHtml(value: string) {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return value.replace(/[&<>"']/g, char => entities[char] ?? char)
}
function form(values: Record<string, string>) { return new URLSearchParams(values).toString() }
function stateToken() { return randomBytes(32).toString('base64url') }

async function readJson(request: IncomingMessage) {
  let value = ''
  for await (const chunk of request) {
    value += chunk.toString()
    if (value.length > 1_048_576) throw new Error('요청 데이터가 너무 큽니다.')
  }
  return JSON.parse(value || '{}') as Record<string, unknown>
}

async function readResponse(response: Response) {
  const result = await response.json() as Record<string, unknown>
  if (!response.ok) {
    const detail = typeof result.error_description === 'string' ? result.error_description : typeof result.msg === 'string' ? result.msg : typeof result.error === 'string' ? result.error : ''
    throw new Error(detail || `로그인 제공자 요청에 실패했습니다 (HTTP ${response.status}).`)
  }
  return result
}

async function exchangeCode(provider: Provider, code: string, redirectUri: string, config: ProviderConfig): Promise<Omit<UserSession, 'provider'>> {
  const values = provider === 'google'
    ? { grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: config.googleClientId!, client_secret: config.googleClientSecret! }
    : { grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: config.kakaoRestApiKey!, client_secret: config.kakaoClientSecret! }
  const url = provider === 'google' ? 'https://oauth2.googleapis.com/token' : 'https://kauth.kakao.com/oauth/token'
  const token = await readResponse(await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form(values) }))
  if (typeof token.access_token !== 'string') throw new Error('로그인 제공자의 토큰 응답이 올바르지 않습니다.')

  if (provider === 'google') {
    const profile = await readResponse(await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { Authorization: `Bearer ${token.access_token}` } }))
    if (typeof profile.email !== 'string' || profile.email_verified !== true) throw new Error('Google에서 확인된 이메일을 받지 못했습니다.')
    return { email: profile.email, accessToken: token.access_token, refreshToken: typeof token.refresh_token === 'string' ? token.refresh_token : undefined, tokenExpiresAt: Date.now() + (typeof token.expires_in === 'number' ? token.expires_in : 3600) * 1000 }
  }

  const profileResponse = await fetch('https://kapi.kakao.com/v2/user/me', { headers: { Authorization: `Bearer ${token.access_token}` } })
  const profile = await readResponse(profileResponse)
  const account = profile.kakao_account as { email?: unknown; is_email_valid?: unknown; is_email_verified?: unknown } | undefined
  if (typeof account?.email !== 'string' || account.is_email_valid !== true || account.is_email_verified !== true) {
    throw new Error('카카오 디벨로퍼스에서 이메일 동의 항목을 활성화하고 사용자 동의를 받아야 합니다.')
  }
  return { email: account.email }
}

async function googleAccessToken(config: ProviderConfig) {
  const session = userSession
  if (!session || session.provider !== 'google') throw new Error('Google 계정으로 로그인해야 Docs를 사용할 수 있습니다.')
  if (session.accessToken && (session.tokenExpiresAt ?? 0) > Date.now() + 60_000) return session.accessToken
  if (!session.refreshToken || !config.googleClientId || !config.googleClientSecret) throw new Error('Google 계정 권한을 다시 연결해 주세요.')
  const token = await readResponse(await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'refresh_token', refresh_token: session.refreshToken, client_id: config.googleClientId, client_secret: config.googleClientSecret }) }))
  if (typeof token.access_token !== 'string') throw new Error('Google Docs 접근 토큰을 갱신하지 못했습니다.')
  userSession = { ...session, accessToken: token.access_token, tokenExpiresAt: Date.now() + (typeof token.expires_in === 'number' ? token.expires_in : 3600) * 1000 }
  return token.access_token
}

async function googleDocument(config: ProviderConfig, documentId: string) {
  const token = await googleAccessToken(config)
  return await readResponse(await fetch(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`, { headers: { Authorization: `Bearer ${token}` } }))
}

function textFromGoogleDocument(document: Record<string, unknown>) {
  const body = document.body as { content?: Array<{ paragraph?: { elements?: Array<{ textRun?: { content?: string } }> } }> } | undefined
  return (body?.content ?? []).flatMap(block => block.paragraph?.elements?.map(element => element.textRun?.content ?? '') ?? []).join('')
}

function decodeMemoArchive(text: string): MemoRecord[] {
  if (!text.trim()) return []
  const archive = JSON.parse(text) as { type?: string; version?: number; memos?: MemoRecord[] }
  if (archive.type !== 'career-control-memos' || archive.version !== 1 || !Array.isArray(archive.memos)) throw new Error('등록한 Docs 문서가 메모 보관용 형식이 아닙니다. 빈 문서를 등록해 주세요.')
  return archive.memos
}

export function providerAuthPlugin(config: ProviderConfig): Plugin {
  return {
    name: 'career-control-provider-auth',
    configureServer(server) {
      const port = server.config.server.port || 5180
      const origin = `http://127.0.0.1:${port}`
      const redirectUri = `${origin}/auth/provider/callback`

      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url ?? '/', origin)
        if (url.pathname === '/auth/provider/callback' && request.method === 'GET') {
          const state = url.searchParams.get('state') ?? ''
          const transaction = pending.get(state)
          pending.delete(state)
          let provider: Provider | undefined = transaction?.provider
          try {
            if (!transaction || transaction.expiresAt < Date.now()) throw new Error('로그인 요청이 만료됐습니다. 다시 시도해 주세요.')
            if (url.searchParams.has('error')) throw new Error(url.searchParams.get('error_description') || '로그인이 취소됐습니다.')
            const code = url.searchParams.get('code')
            if (!code) throw new Error('로그인 인증 코드를 받지 못했습니다.')
            const identity = await exchangeCode(transaction.provider, code, transaction.redirectUri, config)
            userSession = { provider: transaction.provider, ...identity }
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
            response.end(`<!doctype html><meta charset="utf-8"><title>Career Control</title><p>로그인했습니다. 이 창을 닫아도 됩니다.</p><script>if(window.opener){window.opener.postMessage({type:'career-control-auth',ok:true},${JSON.stringify(transaction.origin)});window.close()}</script>`)
          } catch (cause) {
            const message = cause instanceof Error ? cause.message : '로그인에 실패했습니다.'
            const targetOrigin = transaction?.origin ?? origin
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
            response.end(`<!doctype html><meta charset="utf-8"><title>Career Control</title><p>${escapeHtml(message)}</p><script>if(window.opener){window.opener.postMessage({type:'career-control-auth',ok:false,provider:${JSON.stringify(provider ?? '')}},${JSON.stringify(targetOrigin)})}</script>`)
          }
          return
        }

        if (!url.pathname.startsWith('/api/auth/') && !url.pathname.startsWith('/api/docs/')) return next()
        try {
          if (request.method === 'GET' && url.pathname === '/api/auth/status') {
            json(response, 200, { connected: Boolean(userSession), email: userSession?.email ?? '', provider: userSession?.provider ?? null })
            return
          }
          const requestOrigin = requestLocalOrigin(request, port)
          if (!requestOrigin) {
            json(response, 403, { error: '허용되지 않은 요청입니다.' })
            return
          }
          if (url.pathname.startsWith('/api/docs/')) {
            const requestedId = request.method === 'GET' ? url.searchParams.get('documentId') ?? '' : ''
            if (request.method === 'GET' && url.pathname === '/api/docs/load') {
              if (!/^[A-Za-z0-9_-]{10,}$/.test(requestedId)) { json(response, 400, { error: 'Google Docs 주소를 확인해 주세요.' }); return }
              const document = await googleDocument(config, requestedId)
              const memos = decodeMemoArchive(textFromGoogleDocument(document))
              json(response, 200, { title: document.title ?? '', memos })
              return
            }
            if (request.method === 'POST') {
              const body = await readJson(request)
              if (url.pathname === '/api/docs/create') {
                const token = await googleAccessToken(config)
                const document = await readResponse(await fetch('https://docs.googleapis.com/v1/documents', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Career Control 메모' }) }))
                if (typeof document.documentId !== 'string') throw new Error('Google Docs 문서를 만들지 못했습니다.')
                json(response, 200, { documentId: document.documentId, documentUrl: `https://docs.google.com/document/d/${document.documentId}/edit`, title: document.title ?? 'Career Control 메모' })
                return
              }
              const documentId = typeof body.documentId === 'string' ? body.documentId : ''
              if (!/^[A-Za-z0-9_-]{10,}$/.test(documentId)) { json(response, 400, { error: 'Google Docs 주소를 확인해 주세요.' }); return }
              if (url.pathname === '/api/docs/validate') {
                const document = await googleDocument(config, documentId)
                const memos = decodeMemoArchive(textFromGoogleDocument(document))
                json(response, 200, { title: document.title ?? '', memos })
                return
              }
              if (url.pathname === '/api/docs/save') {
                if (!Array.isArray(body.memos) || body.memos.length > 500) { json(response, 400, { error: '메모 목록을 확인해 주세요.' }); return }
                const memos = body.memos as MemoRecord[]
                if (memos.some(memo => typeof memo.id !== 'string' || typeof memo.title !== 'string' || typeof memo.content !== 'string' || typeof memo.scheduledAt !== 'string' || typeof memo.updatedAt !== 'string' || memo.title.length > 200 || memo.content.length > 4000)) { json(response, 400, { error: '메모 내용을 확인해 주세요.' }); return }
                const document = await googleDocument(config, documentId)
                const documentBody = document.body as { content?: Array<{ endIndex?: number }> } | undefined
                const endIndex = documentBody?.content?.at(-1)?.endIndex ?? 1
                const requests: Array<Record<string, unknown>> = []
                if (endIndex > 2) requests.push({ deleteContentRange: { range: { startIndex: 1, endIndex: endIndex - 1 } } })
                const archive = JSON.stringify({ type: 'career-control-memos', version: 1, memos }, null, 2) + '\n'
                requests.push({ insertText: { location: { index: 1 }, text: archive } })
                const token = await googleAccessToken(config)
                await readResponse(await fetch(`https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ requests }) }))
                json(response, 200, { saved: true, count: memos.length })
                return
              }
            }
            json(response, 404, { error: 'Google Docs 기능을 찾을 수 없습니다.' })
            return
          }
          if (request.method !== 'POST') { json(response, 403, { error: '허용되지 않은 요청입니다.' }); return }
          if (url.pathname === '/api/auth/authorize') {
            const body = await readJson(request)
            const provider = body.provider
            if (provider !== 'google' && provider !== 'kakao') { json(response, 400, { error: 'Google 또는 카카오를 선택해 주세요.' }); return }
            if (provider === 'google' && (!config.googleClientId || !config.googleClientSecret)) {
              json(response, 503, { error: 'Google OAuth 설정이 필요합니다. .env.local에 GOOGLE_CLIENT_ID와 GOOGLE_CLIENT_SECRET을 설정해 주세요.' }); return
            }
            if (provider === 'kakao' && (!config.kakaoRestApiKey || !config.kakaoClientSecret)) {
              json(response, 503, { error: '카카오 OAuth 설정이 필요합니다. .env.local에 KAKAO_REST_API_KEY와 KAKAO_CLIENT_SECRET을 설정해 주세요.' }); return
            }
            const state = stateToken()
            pending.set(state, { provider, redirectUri, origin: requestOrigin, expiresAt: Date.now() + 5 * 60_000 })
            const authorization = new URL(provider === 'google' ? 'https://accounts.google.com/o/oauth2/v2/auth' : 'https://kauth.kakao.com/oauth/authorize')
            authorization.searchParams.set('client_id', provider === 'google' ? config.googleClientId! : config.kakaoRestApiKey!)
            authorization.searchParams.set('redirect_uri', redirectUri)
            authorization.searchParams.set('response_type', 'code')
            authorization.searchParams.set('state', state)
            if (provider === 'google') {
              authorization.searchParams.set('scope', 'openid email profile https://www.googleapis.com/auth/documents')
              authorization.searchParams.set('access_type', 'offline')
              authorization.searchParams.set('include_granted_scopes', 'true')
              authorization.searchParams.set('prompt', 'consent select_account')
            }
            json(response, 200, { authorizationUrl: authorization.toString() })
            return
          }
          if (url.pathname === '/api/auth/logout') {
            userSession = null
            json(response, 200, { connected: false })
            return
          }
          json(response, 404, { error: '인증 기능을 찾을 수 없습니다.' })
        } catch (cause) {
          json(response, 500, { error: cause instanceof Error ? cause.message : '로그인 요청을 처리하지 못했습니다.' })
        }
      })
    },
  }
}
