import { createHash, createPublicKey, randomBytes, randomUUID, verify } from 'node:crypto'
import type { webcrypto } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

type PendingLogin = { state: string; nonce: string; verifier: string; hostId: string; redirectUri: string; origin: string; expiresAt: number }
type ChatGPTSession = { email: string; accessToken: string; refreshToken: string; idToken: string; clientId: string; scopes: string[]; expiresAt: number }

const issuer = 'https://auth.openai.com'
const resource = 'https://api.openai.com/v1'
let session: ChatGPTSession | null = null
const pendingLogins = new Map<string, PendingLogin>()

function sendJson(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}

async function readJson(request: IncomingMessage) {
  let body = ''
  for await (const chunk of request) {
    body += chunk.toString()
    if (body.length > 1_000_000) throw new Error('요청이 너무 큽니다.')
  }
  return JSON.parse(body || '{}') as Record<string, unknown>
}

function base64url(value: Buffer) { return value.toString('base64url') }
function randomToken() { return base64url(randomBytes(32)) }
function encodeForm(value: Record<string, string>) { return new URLSearchParams(value).toString() }

async function tokenRequest(body: Record<string, string>) {
  const response = await fetch(`${issuer}/api/accounts/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: encodeForm(body),
  })
  const result = await response.json() as Record<string, unknown>
  if (!response.ok) throw new Error(String(result.error_description ?? result.error ?? 'ChatGPT 인증에 실패했습니다.'))
  return result
}

async function verifyIdentityToken(token: string, clientId: string, nonce: string) {
  const [encodedHeader, encodedPayload, encodedSignature] = token.split('.')
  if (!encodedHeader || !encodedPayload || !encodedSignature) throw new Error('ID 토큰 형식이 올바르지 않습니다.')
  const header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')) as { alg?: string; kid?: string }
  const claims = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as { iss?: string; aud?: string | string[]; exp?: number; nonce?: string; email?: string }
  if (header.alg !== 'RS256' || !header.kid) throw new Error('지원하지 않는 ChatGPT 토큰 서명입니다.')
  const discoveryResponse = await fetch(`${issuer}/.well-known/openid-configuration`)
  if (!discoveryResponse.ok) throw new Error('ChatGPT 인증 설정을 확인하지 못했습니다.')
  const discovery = await discoveryResponse.json() as { jwks_uri?: string }
  if (!discovery.jwks_uri) throw new Error('ChatGPT 서명 키를 찾을 수 없습니다.')
  const jwksResponse = await fetch(discovery.jwks_uri)
  if (!jwksResponse.ok) throw new Error('ChatGPT 서명 키를 가져오지 못했습니다.')
  const jwks = await jwksResponse.json() as { keys?: Array<webcrypto.JsonWebKey & { kid?: string }> }
  const jwk = jwks.keys?.find(key => key.kid === header.kid)
  if (!jwk) throw new Error('ID 토큰 서명 키가 일치하지 않습니다.')
  const publicKey = createPublicKey({ key: jwk, format: 'jwk' })
  const valid = verify('RSA-SHA256', Buffer.from(`${encodedHeader}.${encodedPayload}`), publicKey, Buffer.from(encodedSignature, 'base64url'))
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  if (!valid || claims.iss !== issuer || !audiences.includes(clientId) || !claims.exp || claims.exp * 1000 <= Date.now() || claims.nonce !== nonce || !claims.email) {
    throw new Error('ChatGPT 계정 정보를 검증하지 못했습니다.')
  }
  return { email: claims.email }
}

async function refreshSession() {
  if (!session) throw new Error('먼저 ChatGPT 계정을 연결해 주세요.')
  if (session.expiresAt > Date.now() + 60_000) return session
  const result = await tokenRequest({ grant_type: 'refresh_token', client_id: session.clientId, refresh_token: session.refreshToken, resource })
  if (typeof result.access_token !== 'string' || typeof result.refresh_token !== 'string') throw new Error('ChatGPT 연결을 갱신하지 못했습니다. 다시 연결해 주세요.')
  session = {
    ...session,
    accessToken: result.access_token,
    refreshToken: result.refresh_token,
    expiresAt: Date.now() + Number(result.expires_in ?? 3600) * 1000,
    scopes: typeof result.scope === 'string' ? result.scope.split(' ') : session.scopes,
  }
  return session
}

function localOrigin(port: number) { return `http://127.0.0.1:${port}` }
function requestLocalOrigin(request: IncomingMessage, port: number) {
  const suppliedOrigin = request.headers.origin
  const candidate = suppliedOrigin ?? (request.headers.host ? `http://${request.headers.host}` : '')
  try {
    const parsed = new URL(candidate)
    const localHost = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost'
    return localHost && parsed.protocol === 'http:' && Number(parsed.port || 80) === port && (!suppliedOrigin || parsed.origin === suppliedOrigin) ? parsed.origin : null
  } catch { return null }
}

function supportsReasoning(modelId: string) {
  return /^(o[134](?:-|$)|gpt-(?:5|6)(?:[.-]|$))/i.test(modelId)
}

export function chatgptPlanPlugin(): Plugin {
  return {
    name: 'career-control-chatgpt-plan',
    configureServer(server) {
      const port = server.config.server.port || 5180
      const origin = localOrigin(port)
      const redirectUri = `${origin}/auth/chatgpt/callback`

      server.middlewares.use(async (request, response, next) => {
        const url = new URL(request.url ?? '/', origin)
        if (url.pathname === '/auth/chatgpt/callback' && request.method === 'GET') {
          const state = url.searchParams.get('state') ?? ''
          const pending = pendingLogins.get(state)
          pendingLogins.delete(state)
          try {
            if (!pending || pending.expiresAt < Date.now()) throw new Error('로그인 요청이 만료됐습니다. 다시 시도해 주세요.')
            if (url.searchParams.get('error')) throw new Error('ChatGPT 계정 연결이 취소됐습니다.')
            const code = url.searchParams.get('code')
            const clientId = url.searchParams.get('client_id')
            if (!code || !clientId) throw new Error('ChatGPT 로그인 응답이 완전하지 않습니다.')
            const result = await tokenRequest({ grant_type: 'authorization_code', client_id: clientId, code, code_verifier: pending.verifier, redirect_uri: pending.redirectUri, resource })
            if (typeof result.id_token !== 'string' || typeof result.access_token !== 'string' || typeof result.refresh_token !== 'string') throw new Error('ChatGPT 계정 연결 정보가 누락됐습니다.')
            const identity = await verifyIdentityToken(result.id_token, clientId, pending.nonce)
            const scopes = typeof result.scope === 'string' ? result.scope.split(' ') : []
            if (!scopes.includes('chatgpt.tokens.use.direct')) throw new Error('ChatGPT 계정 확인은 됐지만 플랜 사용 권한은 허용되지 않았습니다. 다시 연결할 때 사용 권한을 허용해 주세요.')
            session = { email: identity.email, accessToken: result.access_token, refreshToken: result.refresh_token, idToken: result.id_token, clientId, scopes, expiresAt: Date.now() + Number(result.expires_in ?? 3600) * 1000 }
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
            response.end(`<!doctype html><meta charset="utf-8"><title>Career Control</title><p>ChatGPT 계정이 연결되었습니다. 이 창을 닫아도 됩니다.</p><script>if(window.opener){window.opener.postMessage({type:'career-control-chatgpt',ok:true},${JSON.stringify(pending.origin)});window.close()}</script>`)
          } catch (error) {
            const message = error instanceof Error ? error.message : 'ChatGPT 연결에 실패했습니다.'
            const targetOrigin = pending?.origin ?? origin
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
            response.end(`<!doctype html><meta charset="utf-8"><title>Career Control</title><p>${message.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char] ?? char))}</p><script>if(window.opener){window.opener.postMessage({type:'career-control-chatgpt',ok:false},${JSON.stringify(targetOrigin)})}</script>`)
          }
          return
        }

        if (!url.pathname.startsWith('/api/chatgpt/')) return next()
        if (!request.url?.startsWith('/api/chatgpt/')) return next()
        try {
          if (request.method === 'GET' && url.pathname === '/api/chatgpt/status') {
            sendJson(response, 200, { connected: Boolean(session), email: session?.email ?? '', sharing: Boolean(session?.scopes.includes('chatgpt.tokens.use.direct')) })
            return
          }
          const requestOrigin = requestLocalOrigin(request, port)
          const isModelsRequest = request.method === 'GET' && url.pathname === '/api/chatgpt/models'
          if ((!isModelsRequest && request.method !== 'POST') || !requestOrigin) {
            sendJson(response, 403, { error: '허용되지 않은 요청입니다.' })
            return
          }
          if (url.pathname === '/api/chatgpt/authorize') {
            const body = await readJson(request)
            const hostId = typeof body.hostId === 'string' && /^urn:uuid:[0-9a-f-]{36}$/i.test(body.hostId) ? body.hostId : `urn:uuid:${randomUUID()}`
            const state = randomToken()
            const nonce = randomToken()
            const verifier = randomToken()
            pendingLogins.set(state, { state, nonce, verifier, hostId, redirectUri, origin: requestOrigin, expiresAt: Date.now() + 5 * 60_000 })
            const authorization = new URL(`${issuer}/api/accounts/authorize`)
            const parameters: Record<string, string> = {
              client_id: 'dynamic_agent_client', agent_name_hint: 'Career Control', ext_agent_host_id: hostId,
              response_type: 'code', redirect_uri: redirectUri,
              scope: 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct',
              resource, state, nonce, code_challenge_method: 'S256',
              code_challenge: createHash('sha256').update(verifier).digest('base64url'),
            }
            for (const [key, value] of Object.entries(parameters)) authorization.searchParams.set(key, value)
            sendJson(response, 200, { authorizationUrl: authorization.toString(), hostId })
            return
          }
          if (url.pathname === '/api/chatgpt/disconnect') {
            if (session?.refreshToken) {
              const discoveryResponse = await fetch(`${issuer}/.well-known/openid-configuration`)
              const discovery = await discoveryResponse.json() as { revocation_endpoint?: string }
              if (discovery.revocation_endpoint) await fetch(discovery.revocation_endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: encodeForm({ token: session.refreshToken, token_type_hint: 'refresh_token', client_id: session.clientId }) })
            }
            session = null
            sendJson(response, 200, { connected: false })
            return
          }
          if (url.pathname === '/api/chatgpt/models') {
            const active = await refreshSession()
            const result = await fetch(`${resource}/models`, { headers: { Authorization: `Bearer ${active.accessToken}` } })
            const data = await result.json() as { models?: Array<{ slug?: string; display_name?: string; visibility?: string }>; error?: { message?: string } }
            if (!result.ok) throw new Error(data.error?.message ?? '사용 가능한 모델을 불러오지 못했습니다.')
            sendJson(response, 200, { models: (data.models ?? []).filter(model => model.visibility === 'list' && model.slug).map(model => ({ id: model.slug, name: model.display_name ?? model.slug, supportsThinking: supportsReasoning(model.slug!) })) })
            return
          }
          if (url.pathname === '/api/chatgpt/respond') {
            const body = await readJson(request)
            if (typeof body.model !== 'string' || !Array.isArray(body.messages)) { sendJson(response, 400, { error: '모델과 대화 내용을 확인해 주세요.' }); return }
            const active = await refreshSession()
            let model = body.model
            let reasoning: { effort: 'high' } | undefined
            if (body.think === true) {
              if (supportsReasoning(model)) reasoning = { effort: 'high' }
              else {
                const modelsResponse = await fetch(`${resource}/models`, { headers: { Authorization: `Bearer ${active.accessToken}` } })
                const modelData = await modelsResponse.json() as { models?: Array<{ slug?: string; visibility?: string }> }
                model = modelData.models?.find(candidate => candidate.visibility === 'list' && candidate.slug && supportsReasoning(candidate.slug))?.slug ?? ''
                if (!model) { sendJson(response, 409, { error: '연결된 ChatGPT 계정에서 Think 모드를 지원하는 모델을 사용할 수 없습니다.' }); return }
                reasoning = { effort: 'high' }
              }
            }
            const upstream = await fetch(`${resource}/responses`, {
              method: 'POST',
              headers: { Authorization: `Bearer ${active.accessToken}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ model, input: body.messages, ...(reasoning ? { reasoning } : {}), store: false, stream: true }),
            })
            if (!upstream.ok || !upstream.body) {
              const detail = await upstream.text()
              sendJson(response, upstream.status || 502, { error: detail.slice(0, 1000) || 'ChatGPT 응답을 받지 못했습니다.' })
              return
            }
            response.setHeader('X-Career-Control-Think-Mode', reasoning ? `reasoning:${reasoning.effort}` : 'standard')
            response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' })
            const reader = upstream.body.getReader()
            try {
              while (true) {
                const { done, value } = await reader.read()
                if (done) break
                response.write(Buffer.from(value))
              }
            } finally { response.end() }
            return
          }
          sendJson(response, 404, { error: '요청한 GPT 기능을 찾을 수 없습니다.' })
        } catch (error) {
          sendJson(response, 500, { error: error instanceof Error ? error.message : 'GPT 요청을 처리하지 못했습니다.' })
        }
      })
    },
  }
}
