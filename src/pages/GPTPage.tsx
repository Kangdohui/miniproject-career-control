import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { ArrowUp, Check, LoaderCircle, Plus, Sparkles, X } from 'lucide-react'
import './GPTPage.css'

type Role = 'user' | 'assistant'
type ChatMessage = { id: string; role: Role; content: string }
type ChatStatus = { connected: boolean; email: string; sharing: boolean }
type ModelOption = { id: string; name: string }

const historyKey = 'career-control-gpt-thread-v1'
const hostKey = 'career-control-chatgpt-host-id'
const makeId = () => crypto.randomUUID()
const emptyStatus: ChatStatus = { connected: false, email: '', sharing: false }
function isLocalPopupOrigin(origin: string) {
  try {
    const source = new URL(origin)
    const current = new URL(window.location.origin)
    const isLoopback = (hostname: string) => hostname === 'localhost' || hostname === '127.0.0.1'
    return source.protocol === 'http:' && current.protocol === 'http:' && source.port === current.port && isLoopback(source.hostname) && isLoopback(current.hostname)
  } catch { return false }
}
const quickPrompts = [
  ['이번 주 일정을 요약해 줘', 'Summarize my week'],
  ['면접 준비 계획을 세워 줘', 'Help me plan interview prep'],
  ['오늘 할 일을 우선순위로 정리해 줘', 'Prioritize today’s tasks'],
]

export default function GPTPage({ locale }: { locale: 'ko' | 'en' }) {
  const en = locale === 'en'
  const tx = (ko: string, english: string) => en ? english : ko
  const [status, setStatus] = useState<ChatStatus>(emptyStatus)
  const [models, setModels] = useState<ModelOption[]>([])
  const [model, setModel] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try { return JSON.parse(sessionStorage.getItem(historyKey) || '[]') as ChatMessage[] } catch { return [] }
  })
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [backgroundVideoFinished, setBackgroundVideoFinished] = useState(false)
  const [error, setError] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)

  async function loadStatus() {
    try {
      const response = await fetch('/api/chatgpt/status')
      const next = await response.json() as ChatStatus
      setStatus(next)
      if (next.connected && next.sharing) {
        const modelResponse = await fetch('/api/chatgpt/models')
        const modelData = await modelResponse.json() as { models?: ModelOption[]; error?: string }
        if (!modelResponse.ok) throw new Error(modelData.error || '모델 목록을 불러오지 못했습니다.')
        const availableModels = modelData.models ?? []
        setModels(availableModels)
        setModel(current => current || availableModels[0]?.id || '')
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ChatGPT 연결 상태를 확인하지 못했습니다.')
    }
  }

  useEffect(() => { void loadStatus() }, [])
  useEffect(() => { sessionStorage.setItem(historyKey, JSON.stringify(messages)) }, [messages])
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages, busy])
  useEffect(() => {
    function onAuthMessage(event: MessageEvent) {
      if (!isLocalPopupOrigin(event.origin) || event.data?.type !== 'career-control-chatgpt') return
      setConnecting(false)
      if (event.data.ok) setError('')
      else setError('ChatGPT 연결에 실패했습니다. 창의 안내를 확인하고 다시 시도해 주세요.')
      void loadStatus()
    }
    window.addEventListener('message', onAuthMessage)
    return () => window.removeEventListener('message', onAuthMessage)
  }, [])

  async function connectChatGPT() {
    setError('')
    setConnecting(true)
    const popup = window.open('about:blank', 'career-control-chatgpt-signin', 'popup,width=520,height=720')
    if (!popup) {
      setConnecting(false)
      setError('브라우저에서 팝업을 허용한 뒤 다시 시도해 주세요.')
      return
    }
    try {
      let hostId = localStorage.getItem(hostKey)
      if (!hostId) {
        hostId = `urn:uuid:${crypto.randomUUID()}`
        localStorage.setItem(hostKey, hostId)
      }
      const response = await fetch('/api/chatgpt/authorize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hostId }) })
      const data = await response.json() as { authorizationUrl?: string; error?: string }
      if (!response.ok || !data.authorizationUrl) throw new Error(data.error || 'ChatGPT 로그인 창을 열지 못했습니다.')
      popup.location.href = data.authorizationUrl
      popup.focus()
    } catch (cause) {
      popup.close()
      setConnecting(false)
      setError(cause instanceof Error ? cause.message : 'ChatGPT 연결에 실패했습니다.')
    }
  }

  async function disconnectChatGPT() {
    setError('')
    try {
      const response = await fetch('/api/chatgpt/disconnect', { method: 'POST' })
      if (!response.ok) throw new Error('ChatGPT 연결을 해제하지 못했습니다.')
      setStatus(emptyStatus)
      setModels([])
      setModel('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '연결 해제에 실패했습니다.') }
  }

  async function sendMessage(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    const text = draft.trim()
    if (!text || busy || !status.connected || !status.sharing || !model) return
    setError('')
    setDraft('')
    const userMessage: ChatMessage = { id: makeId(), role: 'user', content: text }
    const assistantMessage: ChatMessage = { id: makeId(), role: 'assistant', content: '' }
    const nextMessages = [...messages, userMessage]
    setMessages([...nextMessages, assistantMessage])
    setBusy(true)
    try {
      const response = await fetch('/api/chatgpt/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: nextMessages.map(({ role, content }) => ({ role, content })) }),
      })
      if (!response.ok || !response.body) {
        const data = await response.json() as { error?: string }
        throw new Error(data.error || 'ChatGPT 응답을 받지 못했습니다.')
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let pending = ''
      let answer = ''
      const appendDelta = (delta: string) => {
        answer += delta
        setMessages(current => current.map(message => message.id === assistantMessage.id ? { ...message, content: answer } : message))
      }
      while (true) {
        const { done, value } = await reader.read()
        pending += decoder.decode(value, { stream: !done })
        const frames = pending.split(/\r?\n\r?\n/)
        pending = frames.pop() ?? ''
        for (const frame of frames) {
          const dataLine = frame.split(/\r?\n/).find(line => line.startsWith('data:'))
          if (!dataLine) continue
          try {
            const payload = JSON.parse(dataLine.slice(5).trim()) as { type?: string; delta?: string; response?: { error?: { message?: string } }; error?: { message?: string } }
            if (payload.type === 'response.output_text.delta' && payload.delta) appendDelta(payload.delta)
            if (payload.type === 'response.failed' || payload.type === 'error') throw new Error(payload.response?.error?.message ?? payload.error?.message ?? 'ChatGPT 응답이 중단됐습니다.')
          } catch (cause) {
            if (cause instanceof SyntaxError) continue
            throw cause
          }
        }
        if (done) break
      }
      if (!answer.trim()) throw new Error('응답 내용이 비어 있습니다. 다시 시도해 주세요.')
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'ChatGPT 응답을 처리하지 못했습니다.'
      setMessages(current => current.map(item => item.id === assistantMessage.id ? { ...item, content: `⚠ ${message}` } : item))
    } finally {
      setBusy(false)
      composerRef.current?.focus()
    }
  }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendMessage()
    }
  }

  const canChat = status.connected && status.sharing && Boolean(model)

  return <main className="gpt-page">
    <video className={`gpt-background-video ${backgroundVideoFinished ? 'is-finished' : ''}`} aria-hidden="true" autoPlay muted playsInline preload="auto" onEnded={() => setBackgroundVideoFinished(true)}>
      <source src="/gpt-page-background.mp4" type="video/mp4" />
    </video>
    {canChat && <header className="gpt-header">
      <div className="gpt-title-group"><h1>GPT</h1>{canChat && <span className="gpt-plan-badge"><Check size={13}/>{tx('ChatGPT 플랜 사용 중','Using ChatGPT plan')}</span>}</div>
      <div className="gpt-header-actions">
        {canChat && <select className="gpt-model-select" aria-label={tx('모델 선택','Choose model')} value={model} onChange={event => setModel(event.target.value)}>{models.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select>}
        {canChat && <button className="gpt-new-chat" onClick={() => { setMessages([]); setError(''); composerRef.current?.focus() }}><Plus size={16}/>{tx('새 대화','New chat')}</button>}
      </div>
    </header>}

    {canChat ? <div className={`gpt-conversation ${messages.length ? 'has-messages' : ''}`}>
      <div className="gpt-messages" aria-live="polite">
        {!messages.length ? <div className="gpt-welcome"><span className="gpt-welcome-mark"><Sparkles size={20}/></span><h2>{tx('무엇을 도와드릴까요?','What can I help with?')}</h2><div className="gpt-suggestions">{quickPrompts.map(([ko, english]) => <button key={ko} onClick={() => { setDraft(tx(ko, english)); composerRef.current?.focus() }}>{tx(ko, english)}</button>)}</div></div> : messages.map(message => <article className={`gpt-message ${message.role}`} key={message.id}><span className="gpt-message-avatar">{message.role === 'assistant' ? <Sparkles size={17}/> : '나'}</span><div className="gpt-message-content">{message.content || (busy && message.role === 'assistant' ? <span className="gpt-thinking"><LoaderCircle size={15}/>{tx('생각 중…','Thinking…')}</span> : '')}</div></article>)}
        <div ref={bottomRef}/>
      </div>
      <form className="gpt-composer" onSubmit={sendMessage}><textarea ref={composerRef} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={handleComposerKey} placeholder={tx('무엇이든 물어보세요','Ask anything')} rows={1} disabled={!canChat || busy} aria-label={tx('메시지 입력','Write a message')}/><div className="gpt-composer-footer"><span>{tx('Enter 전송 · Shift+Enter 줄바꿈','Enter to send · Shift+Enter for a new line')}</span><button type="submit" disabled={!draft.trim() || busy} aria-label={tx('메시지 보내기','Send message')}>{busy ? <LoaderCircle className="spinning" size={17}/> : <ArrowUp size={18}/>}</button></div></form>
      <p className="gpt-usage-note">{tx('응답은 사용자의 ChatGPT 플랜 사용량에 반영됩니다.','Responses use the allowance in your ChatGPT plan.')} <a href="https://chatgpt.com/settings/usage" target="_blank" rel="noreferrer">{tx('사용량 관리','Manage usage')}</a></p>
     </div> : <section className="gpt-connect-state"><button className="gpt-connect-button" onClick={() => void connectChatGPT()} disabled={connecting}>ChatGPT</button></section>}
    {canChat && error && <div className="gpt-error" role="status"><span>{error}</span><button onClick={() => setError('')} aria-label={tx('닫기','Dismiss')}><X size={15}/></button></div>}
    {canChat && status.connected && <div className="gpt-account-line"><span>{status.email}</span><button onClick={() => void disconnectChatGPT()}>{tx('연결 해제','Disconnect')}</button></div>}
  </main>
}
