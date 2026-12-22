import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { ArrowUp, AudioLines, Brain, CalendarDays, Check, ChevronDown, ListTodo, Menu, Mic, MicOff, NotebookPen, PanelLeftClose, PanelLeftOpen, Pencil, PhoneOff, Plus, Search, Settings2, Square, UserRound, X } from 'lucide-react'
import { useLocaleTranslations } from '../useLocaleTranslations'
import type { Locale } from '../useLocaleTranslations'
import './GPTPage.css'

type Role = 'user' | 'assistant'
type ScheduleItem = { id: string; title: string; start: string; end: string; company?: string; posting?: string; notes?: string; location?: string; category?: string; stage?: string }
type ToolResult = { title: string; start: string; end: string; company: string; location: string; sourceUrl: string }
type ToolActivity = { name: string; label: string; status: 'running' | 'complete'; results: ToolResult[] }
type ChatMessage = { id: string; role: Role; content: string; tool?: ToolActivity | null }
type ChatThread = { id: string; title: string; createdAt: string; updatedAt: string }
type ChatGPTModel = { id: string; name: string; supportsThinking?: boolean }
type Recognition = { lang: string; continuous: boolean; interimResults: boolean; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string; isFinal?: boolean }>>; resultIndex?: number }) => void) | null; onerror: ((event?: { error?: string }) => void) | null; onend: (() => void) | null; start: () => void; stop: () => void }
type StreamEvent = { type?: string; delta?: string; tool?: ToolActivity; error?: { message?: string }; response?: { error?: { message?: string } } }

const activeThreadKey = 'career-control-active-chat-thread'
const quickPrompts = [
  ['\uB2E4\uC74C \uC8FC \uB9C8\uAC10 \uC77C\uC815 \uCC3E\uC544\uC918', 'Find next week\'s deadlines'],
  ['\uBA74\uC811 \uC900\uBE44 \uACC4\uD68D \uC138\uC6CC\uC918', 'Plan interview preparation'],
  ['\uC624\uB298 \uD560 \uC77C \uC815\uB9AC\uD574\uC918', 'Organize today\'s tasks'],
]
const speechLocales: Record<string, string> = { ko: 'ko-KR', en: 'en-US', vi: 'vi-VN', zh: 'zh-CN', ne: 'ne-NP', km: 'km-KH', id: 'id-ID', my: 'my-MM', fil: 'fil-PH', th: 'th-TH', si: 'si-LK' }

export default function GPTPage({ locale, events }: { locale: Locale; events: ScheduleItem[] }) {
  const translations = useLocaleTranslations(locale)
  const tx = useCallback((korean: string, english: string) => locale === 'ko' ? korean : locale === 'en' ? english : translations[korean] ?? english, [locale, translations])
  const [threads, setThreads] = useState<ChatThread[]>([])
  const [activeThreadId, setActiveThreadId] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [error, setError] = useState('')
  const [renamingId, setRenamingId] = useState('')
  const [renameDraft, setRenameDraft] = useState('')
  const [expandedTools, setExpandedTools] = useState<string[]>([])
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [chatGPTConnected, setChatGPTConnected] = useState(false)
  const [chatGPTModels, setChatGPTModels] = useState<ChatGPTModel[]>([])
  const [selectedModel, setSelectedModel] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [introVideoFinished, setIntroVideoFinished] = useState(false)
  const [experienceStarted, setExperienceStarted] = useState(false)
  const [listening, setListening] = useState(false)
  const [thinkMode, setThinkMode] = useState(false)
  const [voiceActive, setVoiceActive] = useState(false)
  const [voiceMuted, setVoiceMuted] = useState(false)
  const [voiceStatus, setVoiceStatus] = useState('')
  const speechWindow = typeof window !== 'undefined' ? window as typeof window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition } : null
  const voiceSupported = Boolean(speechWindow?.SpeechRecognition ?? speechWindow?.webkitSpeechRecognition)
  const voiceActiveRef = useRef(false)
  const voiceMutedRef = useRef(false)
  const voiceSendingRef = useRef(false)
  const voiceSendRef = useRef<(text: string) => Promise<void>>(async () => {})
  const [attachmentName, setAttachmentName] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLTextAreaElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const controllersRef = useRef(new Map<string, AbortController>())
  const recognitionRef = useRef<Recognition | null>(null)
  const continuousRecognitionRef = useRef<Recognition | null>(null)
  const voiceRestartRef = useRef(false)
  const voiceSpeakingRef = useRef(false)
  const thinkAvailable = chatGPTModels.some(model => model.supportsThinking)
  const filteredThreads = threads.filter(thread => thread.title.toLocaleLowerCase().includes(searchQuery.toLocaleLowerCase()))

  useEffect(() => {
    let cancelled = false
    const initialize = async () => {
      try {
        const response = await fetch('/api/local-chat/threads')
        if (!response.ok) throw new Error(tx('최근 대화를 불러오지 못했습니다.','Could not load recent conversations.'))
        const rows = await response.json() as ChatThread[]
        if (cancelled) return
        setThreads(rows)
        const savedId = localStorage.getItem(activeThreadKey)
        const active = rows.find(thread => thread.id === savedId) ?? rows[0]
        if (!active) { setActiveThreadId(''); setMessages([]); return }
        const messageResponse = await fetch(`/api/local-chat/threads/${active.id}/messages`)
        if (!messageResponse.ok) throw new Error(tx('대화 내용을 불러오지 못했습니다.','Could not load conversation.'))
        const savedMessages = await messageResponse.json() as Array<{ id: string; role: Role; content: string; tool?: ToolActivity | null }>
        if (cancelled) return
        setMessages(savedMessages.map(row => ({ id: row.id, role: row.role, content: row.content, tool: row.tool })))
        setExpandedTools(savedMessages.filter(row => row.tool?.status === 'complete').map(row => row.id))
        setActiveThreadId(active.id)
        localStorage.setItem(activeThreadKey, active.id)
      } catch (cause) { if (!cancelled) setError(cause instanceof Error ? cause.message : tx('최근 대화를 불러오지 못했습니다.','Could not load recent conversations.')) }
    }
    void initialize()
    void fetch('/api/chatgpt/status').then(async response => {
      const status = await response.json() as { connected?: boolean; sharing?: boolean }
      const connected = Boolean(status.connected && status.sharing)
      if (cancelled) return
      setChatGPTConnected(connected)
      if (connected) {
        const response = await fetch('/api/chatgpt/models')
        const payload = await response.json() as { models?: ChatGPTModel[] }
        if (!cancelled && response.ok) { setChatGPTModels(payload.models ?? []); setSelectedModel(payload.models?.[0]?.id ?? '') }
      }
    }).catch(() => { if (!cancelled) setChatGPTConnected(false) })
    return () => { cancelled = true }
  }, [tx])
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [messages])
  useEffect(() => () => { controllersRef.current.forEach(controller => controller.abort()); window.speechSynthesis?.cancel() }, [])
  useEffect(() => {
    if (!mobileSidebarOpen) return
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Element && !target.closest('.gpt-sidebar') && !target.closest('.gpt-reopen-button')) setMobileSidebarOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsidePress)
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress)
  }, [mobileSidebarOpen])
  useEffect(() => {
    const recognition = continuousRecognitionRef.current
    return () => recognition?.stop()
  }, [voiceActive, voiceMuted])

  async function refreshChatGPTStatus() {
    try {
      const statusResponse = await fetch('/api/chatgpt/status')
      const status = await statusResponse.json() as { connected?: boolean; sharing?: boolean;  }
      const connected = Boolean(status.connected && status.sharing)
      setChatGPTConnected(connected)
      if (connected) {
        const modelsResponse = await fetch('/api/chatgpt/models')
        const payload = await modelsResponse.json() as { models?: ChatGPTModel[] }
        if (modelsResponse.ok) {
          setChatGPTModels(payload.models ?? [])
          setSelectedModel(current => current || payload.models?.[0]?.id || '')
        }
      } else {
        setChatGPTModels([])
        setSelectedModel('')
      }
    } catch { setChatGPTConnected(false); setChatGPTModels([]); setSelectedModel('') }
  }

  async function connectChatGPT() {
    const popup = window.open('about:blank', 'career-control-chatgpt', 'popup,width=520,height=720')
    if (!popup) { setError(tx('로그인 창이 차단되었습니다. 팝업을 허용해 주세요.','The sign-in window was blocked. Please allow pop-ups.')); return }
    setConnecting(true)
    try {
      let hostId = localStorage.getItem('career-control-chatgpt-host-id')
      if (!hostId) { hostId = `urn:uuid:${crypto.randomUUID()}`; localStorage.setItem('career-control-chatgpt-host-id', hostId) }
      const response = await fetch('/api/chatgpt/authorize', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hostId }) })
      const payload = await response.json() as { authorizationUrl?: string; error?: string }
      if (!response.ok || !payload.authorizationUrl) throw new Error(payload.error || tx('ChatGPT 연결을 시작하지 못했습니다.','Could not start ChatGPT connection.'))
      popup.location.href = payload.authorizationUrl
      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin || event.data?.type !== 'career-control-chatgpt') return
        window.removeEventListener('message', onMessage)
        setConnecting(false)
        if (event.data.ok) void refreshChatGPTStatus()
        else setError(tx('ChatGPT 연결을 완료하지 못했습니다.','ChatGPT connection was not completed.'))
      }
      window.addEventListener('message', onMessage)
      window.setTimeout(() => { window.removeEventListener('message', onMessage); setConnecting(false) }, 5 * 60_000)
    } catch (cause) { popup.close(); setConnecting(false); setError(cause instanceof Error ? cause.message : tx('ChatGPT 연결을 시작하지 못했습니다.','Could not start ChatGPT connection.')) }
  }

  async function loadMessages(threadId: string) {
    const response = await fetch(`/api/local-chat/threads/${threadId}/messages`)
    if (!response.ok) throw new Error(tx('대화 내용을 불러오지 못했습니다.','Could not load conversation.'))
    const rows = await response.json() as Array<{ id: string; role: Role; content: string; tool?: ToolActivity | null }>
    setMessages(rows.map(row => ({ id: row.id, role: row.role, content: row.content, tool: row.tool })))
    setExpandedTools(rows.filter(row => row.tool?.status === 'complete').map(row => row.id))
    setActiveThreadId(threadId)
    localStorage.setItem(activeThreadKey, threadId)
    setMobileSidebarOpen(false)
  }

  function createThread() {
    stopGeneration()
    setMessages([])
    setActiveThreadId('')
    localStorage.removeItem(activeThreadKey)
    setDraft('')
    setError('')
    setMobileSidebarOpen(false)
    setSettingsOpen(false)
    composerRef.current?.focus()
  }

  async function renameThread(threadId: string) {
    const title = renameDraft.trim()
    if (!title) { setRenamingId(''); return }
    try {
      const response = await fetch(`/api/local-chat/threads/${threadId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) })
      if (!response.ok) throw new Error(tx('대화 제목을 바꾸지 못했습니다.','Could not rename conversation.'))
      setThreads(current => current.map(thread => thread.id === threadId ? { ...thread, title } : thread))
      setRenamingId('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : tx('대화 제목을 바꾸지 못했습니다.','Could not rename conversation.')) }
  }

  function updateMessage(id: string, update: (message: ChatMessage) => ChatMessage) {
    setMessages(current => current.map(message => message.id === id ? update(message) : message))
  }

  function stopGeneration() {
    controllersRef.current.forEach(controller => controller.abort())
    controllersRef.current.clear()
    setStreaming(false)
  }

  async function readToolEvents(response: Response, messageId: string) {
    if (!response.ok || !response.body) throw new Error(tx('일정 조회를 완료하지 못했습니다.','Could not complete the schedule search.'))
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let pending = ''
    let results: ToolResult[] = []
    while (true) {
      const { value, done } = await reader.read()
      pending += decoder.decode(value, { stream: !done })
      const frames = pending.split(/\r?\n\r?\n/)
      pending = frames.pop() ?? ''
      for (const frame of frames) {
        const line = frame.split(/\r?\n/).find(item => item.startsWith('data:'))
        if (!line) continue
        const event = JSON.parse(line.slice(5).trim()) as StreamEvent
        if (event.tool) {
          updateMessage(messageId, message => ({ ...message, tool: event.tool }))
          if (event.tool.status === 'running') setExpandedTools(current => current.includes(messageId) ? current : [...current, messageId])
          if (event.tool.status === 'complete') results = event.tool.results
        }
        if (event.type === 'error') throw new Error(event.error?.message || tx('일정 조회를 완료하지 못했습니다.','Could not complete the schedule search.'))
      }
      if (done) break
    }
    return results
  }

  async function streamChatGPT(threadId: string, text: string, messageId: string, controller: AbortController, scheduleResults: ToolResult[]): Promise<string> {
    const history: Array<{ role: 'system' | Role; content: string }> = [...messages, { id: crypto.randomUUID(), role: 'user' as const, content: text }].filter(message => message.content.trim()).map(message => ({ role: message.role, content: message.content }))
    const system = scheduleResults.length ? `You are Career Control, a career planning assistant. Use these verified schedule search results and cite dates when relevant. ${JSON.stringify(scheduleResults)}` : 'You are Career Control, a helpful career planning agent. Respond clearly in the language used by the user.'
    history.unshift({ role: 'system', content: system })
    const response = await fetch('/api/chatgpt/respond', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal, body: JSON.stringify({ model: selectedModel, messages: history, think: thinkMode }) })
    if (!response.ok || !response.body) {
      const payload = await response.json().catch(() => ({})) as { error?: string }
      throw new Error(payload.error || tx('답변을 생성하지 못했습니다.','Could not generate a reply.'))
    }
    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let pending = ''
    let answer = ''
    while (true) {
      const { value, done } = await reader.read()
      pending += decoder.decode(value, { stream: !done })
      const frames = pending.split(/\r?\n\r?\n/)
      pending = frames.pop() ?? ''
      for (const frame of frames) {
        const line = frame.split(/\r?\n/).find(item => item.startsWith('data:'))
        if (!line) continue
        const event = JSON.parse(line.slice(5).trim()) as { type?: string; delta?: string; error?: { message?: string }; response?: { error?: { message?: string } } }
        if (event.type === 'response.output_text.delta' && event.delta) {
          answer += event.delta
          updateMessage(messageId, message => ({ ...message, content: message.content + event.delta }))
        }
        if (event.type === 'error' || event.type === 'response.failed') throw new Error(event.error?.message || event.response?.error?.message || tx('ChatGPT 답변을 생성하지 못했습니다.','ChatGPT could not generate a response.'))
      }
      if (done) break
    }
    await fetch(`/api/local-chat/threads/${threadId}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'user', content: text }) })
    await fetch(`/api/local-chat/threads/${threadId}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'assistant', content: answer, tool: scheduleResults.length ? { name: 'search_schedule', label: `도구 완료 · ${scheduleResults.length}건 찾음`, status: 'complete', results: scheduleResults } : undefined }) })
    return answer
  }

  async function sendMessage(event?: FormEvent<HTMLFormElement>, fromKeyboard = false, textOverride?: string, speakResponse = false) {
    event?.preventDefault()
    if (streaming && !fromKeyboard) { stopGeneration(); return }
    const text = (textOverride ?? draft).trim()
    if (!text || streaming) return
    if (speakResponse && !chatGPTConnected) { setError('Listening ???? ChatGPT ?Listening ???.'); return }
    if (thinkMode && (!chatGPTConnected || !thinkAvailable)) { setError('Think 모드는 연결된 ChatGPT 추론 모델이 필요합니다. 설정에서 ChatGPT 계정을 연결하고 추론 모델을 선택해 주세요.'); return }
    setError('')
    setDraft('')
    setAttachmentName('')
    let threadId = activeThreadId
    if (!threadId) {
      try {
        const response = await fetch('/api/local-chat/threads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: text.replace(/\s+/g, ' ').slice(0, 42) }) })
        if (!response.ok) throw new Error(tx('대화를 시작하지 못했습니다.','Could not start a conversation.'))
        const thread = await response.json() as ChatThread
        threadId = thread.id
        setThreads(current => [thread, ...current])
        setActiveThreadId(thread.id)
        localStorage.setItem(activeThreadKey, thread.id)
      } catch (cause) { setError(cause instanceof Error ? cause.message : tx('대화를 시작하지 못했습니다.','Could not start a conversation.')); return }
    }
    const thread = threads.find(item => item.id === threadId)
    if (thread && thread.title === '새 대화') {
      const title = text.replace(/\s+/g, ' ').slice(0, 42)
      void fetch(`/api/local-chat/threads/${threadId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) })
      setThreads(current => current.map(item => item.id === threadId ? { ...item, title } : item))
    }
    const userMessage: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: text }
    const assistantMessage: ChatMessage = { id: crypto.randomUUID(), role: 'assistant', content: '' }
    setMessages(current => [...current, userMessage, assistantMessage])
    setStreaming(true)
    const controller = new AbortController()
    controllersRef.current.set(assistantMessage.id, controller)
    const wantsSchedule = /일정|마감|공고|면접|schedule|deadline|posting/i.test(text)
    try {
      if (chatGPTConnected && selectedModel) {
        let scheduleResults: ToolResult[] = []
        if (wantsSchedule) {
          updateMessage(assistantMessage.id, message => ({ ...message, tool: { name: 'search_schedule', label: tx('일정 조회 중','Searching schedules'), status: 'running', results: [] } }))
          setExpandedTools(current => [...current, assistantMessage.id])
          const toolResponse = await fetch('/api/local-chat/schedule-search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal, body: JSON.stringify({ prompt: text, schedule: events }) })
          scheduleResults = await readToolEvents(toolResponse, assistantMessage.id)
        }
        const answer = await streamChatGPT(threadId, text, assistantMessage.id, controller, scheduleResults)
        if (speakResponse && answer) speakText(answer)
      } else {
        const response = await fetch(`/api/local-chat/threads/${threadId}/stream`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal, body: JSON.stringify({ prompt: text, schedule: events }) })
        if (!response.ok || !response.body) {
          const payload = await response.json().catch(() => ({})) as { error?: string }
          throw new Error(payload.error || tx('답변을 생성하지 못했습니다.','Could not generate a reply.'))
        }
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let pending = ''
        while (true) {
          const { value, done } = await reader.read()
          pending += decoder.decode(value, { stream: !done })
          const frames = pending.split(/\r?\n\r?\n/)
          pending = frames.pop() ?? ''
          for (const frame of frames) {
            const line = frame.split(/\r?\n/).find(item => item.startsWith('data:'))
            if (!line) continue
            const messageEvent = JSON.parse(line.slice(5).trim()) as StreamEvent
            if (messageEvent.type === 'tool_start' && messageEvent.tool) {
              updateMessage(assistantMessage.id, message => ({ ...message, tool: messageEvent.tool }))
              setExpandedTools(current => current.includes(assistantMessage.id) ? current : [...current, assistantMessage.id])
            }
            if (messageEvent.type === 'tool_complete' && messageEvent.tool) updateMessage(assistantMessage.id, message => ({ ...message, tool: messageEvent.tool }))
            if (messageEvent.type === 'delta' && messageEvent.delta) updateMessage(assistantMessage.id, message => ({ ...message, content: message.content + messageEvent.delta }))
            if (messageEvent.type === 'error') throw new Error(messageEvent.error?.message || tx('답변을 생성하지 못했습니다.','Could not generate a reply.'))
          }
          if (done) break
        }
      }
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) {
        const message = cause instanceof Error ? cause.message : tx('답변을 불러오지 못했습니다.','Could not load the response.')
        setError(message)
        updateMessage(assistantMessage.id, current => current.content ? current : { ...current, content: message })
      }
    } finally {
      controllersRef.current.delete(assistantMessage.id)
      setStreaming(false)
      try {
        const [messagesResponse, threadsResponse] = await Promise.all([
          fetch(`/api/local-chat/threads/${threadId}/messages`),
          fetch('/api/local-chat/threads'),
        ])
        if (messagesResponse.ok) {
          const rows = await messagesResponse.json() as Array<{ id: string; role: Role; content: string; tool?: ToolActivity | null }>
          setMessages(rows.map(row => ({ id: row.id, role: row.role, content: row.content, tool: row.tool })))
        }
        if (threadsResponse.ok) setThreads(await threadsResponse.json() as ChatThread[])
      } catch { /* Keep the streamed conversation visible if refresh is unavailable. */ }
    }
  }

  voiceSendRef.current = async text => { await sendMessage(undefined, false, text, true) }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void sendMessage(undefined, true) }
  }

  function speakText(text: string) {
    if (!('speechSynthesis' in window) || !text.trim()) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = speechLocales[locale] ?? 'en-US'
    utterance.onstart = () => { voiceSpeakingRef.current = true; setVoiceStatus('Speaking') }
    utterance.onend = () => { voiceSpeakingRef.current = false; if (voiceActiveRef.current && !voiceMutedRef.current) setVoiceStatus('Listening') }
    utterance.onerror = () => { voiceSpeakingRef.current = false; if (voiceActiveRef.current) setVoiceStatus('Voice output stopped') }
    window.speechSynthesis.speak(utterance)
  }

  function startContinuousRecognition() {
    const speechWindow = window as typeof window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    if (!SpeechRecognition) { setError('Continuous speech recognition is not supported. You can keep typing.'); return }
    const recognition = new SpeechRecognition()
    recognition.lang = speechLocales[locale] ?? 'en-US'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.onresult = event => {
      let finalText = ''
      let interimText = ''
      for (let index = event.resultIndex ?? 0; index < event.results.length; index += 1) {
        const result = event.results[index]
        const transcript = result?.[0]?.transcript ?? ''
        if (result?.[0]?.isFinal) finalText += transcript
        else interimText += transcript
      }
      if (finalText.trim()) {
        if (voiceSpeakingRef.current) window.speechSynthesis.cancel()
        voiceSpeakingRef.current = false
        if (voiceSendingRef.current) return
        voiceSendingRef.current = true
        setDraft('')
        setVoiceStatus('Listening')
        void voiceSendRef.current(finalText.trim()).finally(() => { voiceSendingRef.current = false })
      } else if (interimText.trim()) setVoiceStatus(interimText.trim())
    }
    recognition.onerror = event => {
      if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
        setError('Speech was not recognized. Please try again.')
        voiceActiveRef.current = false
        setVoiceActive(false)
        voiceRestartRef.current = false
      } else if (voiceActiveRef.current && !voiceMutedRef.current) setVoiceStatus('Speech was not recognized. Please try again.')
    }
    recognition.onend = () => {
      if (voiceActiveRef.current && !voiceMutedRef.current && voiceRestartRef.current) window.setTimeout(() => { try { recognition.start() } catch { /* Recognition may be transitioning. */ } }, 250)
    }
    continuousRecognitionRef.current = recognition
    try { recognition.start(); voiceRestartRef.current = true; setError('') }
    catch { setError('Could not start the microphone. Check permission or type instead.') }
  }

  function startVoiceConversation() {
    if (!chatGPTConnected || !selectedModel) { setError('Connect your ChatGPT account in settings to use voice conversation.'); return }
    if (!voiceSupported) { setError('Continuous speech recognition is not supported. You can keep typing.'); return }
    if (!('speechSynthesis' in window)) { setError('? ????? ?? Listening.'); return }
    voiceActiveRef.current = true
    voiceMutedRef.current = false
    setVoiceActive(true)
    setVoiceMuted(false)
    setVoiceStatus('Listening')
    setError('')
    startContinuousRecognition()
  }

  function stopVoiceSession() {
    voiceRestartRef.current = false
    continuousRecognitionRef.current?.stop()
    continuousRecognitionRef.current = null
    window.speechSynthesis?.cancel()
    voiceSpeakingRef.current = false
    voiceActiveRef.current = false
    voiceMutedRef.current = false
    setVoiceActive(false)
    setVoiceMuted(false)
    setVoiceStatus('')
  }

  function toggleVoiceMute() {
    if (!voiceActive) return
    if (voiceMuted) {
      voiceMutedRef.current = false
      setVoiceMuted(false)
      setVoiceStatus('Listening')
      startContinuousRecognition()
    } else {
      voiceMutedRef.current = true
      voiceRestartRef.current = false
      continuousRecognitionRef.current?.stop()
      continuousRecognitionRef.current = null
      window.speechSynthesis.cancel()
      voiceSpeakingRef.current = false
      setVoiceMuted(true)
      setVoiceStatus('Listening')
    }
  }

  function toggleMicrophone() {
    if (voiceActive) { toggleVoiceMute(); return }
    if (listening) { recognitionRef.current?.stop(); setListening(false); return }
    const speechWindow = window as typeof window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    if (!SpeechRecognition) { setError(tx('????? ?? Listening. ??? ??? ?? ??? ? ????.','Voice input is not supported in this browser. You can continue typing.')); return }
    const recognition = new SpeechRecognition()
    recognition.lang = speechLocales[locale] ?? 'en-US'
    recognition.continuous = false
    recognition.interimResults = true
    recognition.onresult = event => setDraft(Array.from(event.results).map(result => result[0]?.transcript ?? '').join(''))
    recognition.onerror = () => { setListening(false); setError(tx('?? ?Listening??. ???? ?? ??? ? ????.','Speech recognition failed. You can keep typing.')) }
    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition
    try { recognition.start(); setListening(true); setError('') }
    catch { setListening(false); setError(tx('?Listening?. ???? ??? ? ????.','Could not start the microphone. You can keep typing.')) }
  }

  function handleVoiceAction() {
    if (voiceActive) stopVoiceSession()
    else startVoiceConversation()
  }

  function speakLatestAnswer() {
    const answer = [...messages].reverse().find(message => message.role === 'assistant' && message.content)?.content
    if (!answer || !('speechSynthesis' in window)) return
    speakText(answer)
  }

  function toggleTool(id: string) {
    setExpandedTools(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])
  }

  function renderComposer() {
    return <form className="gpt-composer" onSubmit={event => { void sendMessage(event) }}>
      {voiceActive && <div className="gpt-live-controls"><span>{voiceStatus || 'Listening'}</span><button type="button" className={voiceMuted ? 'is-muted' : ''} onClick={toggleVoiceMute}>{voiceMuted ? <MicOff size={14}/> : <Mic size={14}/>}{voiceMuted ? 'Unmute' : 'Mute'}</button><button type="button" onClick={stopVoiceSession}><PhoneOff size={14}/>End</button></div>}
      <input ref={fileRef} className="gpt-file-input" type="file" accept=".txt,.md,.csv,text/plain,text/markdown,text/csv" onChange={async event => {
        const file = event.target.files?.[0]
        if (!file) return
        setAttachmentName(file.name)
        try { const content = await file.text(); setDraft(current => `${current}${current ? '\n\n' : ''}${content}`); composerRef.current?.focus() }
        catch { setError(tx('텍스트 파일을 읽지 못했습니다.','Could not read the text file.')) }
        event.target.value = ''
      }}/>
      {attachmentName && <span className="gpt-attachment-label">{attachmentName}<button type="button" onClick={() => { setAttachmentName(''); setDraft('') }} aria-label={tx('첨부 제거','Remove attachment')}><X size={12}/></button></span>}
      <div className="gpt-composer-row"><button type="button" className="gpt-composer-add" onClick={() => fileRef.current?.click()} aria-label={tx('텍스트 파일 추가','Add text file')}><Plus size={19}/></button>
        <textarea ref={composerRef} value={draft} onChange={event => {
          setDraft(event.target.value)
          event.currentTarget.style.height = '24px'
          event.currentTarget.style.height = `${Math.min(event.currentTarget.scrollHeight, 180)}px`
        }} onKeyDown={handleComposerKey} placeholder={tx('Career Control\uC5D0\uAC8C \uBB3C\uC5B4\uBCF4\uC138\uC694','Message Career Control')} rows={1} aria-label={tx('메시지 입력','Write a message')}/>
        <button type="button" className={`gpt-composer-think ${thinkMode ? 'is-active' : ''}`} onClick={() => setThinkMode(value => !value)} aria-pressed={thinkMode} disabled={!chatGPTConnected || !thinkAvailable} title={!chatGPTConnected || !thinkAvailable ? 'Connect a ChatGPT reasoning model to use Think.' : 'Toggle reasoning mode'}><Brain size={17}/><span>Think</span></button>
        <button type="button" className={`gpt-composer-mic ${listening ? 'is-active' : ''}`} onClick={voiceActive ? toggleVoiceMute : toggleMicrophone} aria-label={voiceActive ? (voiceMuted ? 'Unmute microphone' : 'Mute microphone') : listening ? tx('\uC74C\uC131 \uC785\uB825 \uC911\uC9C0','Stop voice input') : tx('\uC74C\uC131 \uC785\uB825','Voice input')}>{voiceActive && voiceMuted ? <MicOff size={18}/> : <Mic size={18}/>}</button>
        <button type="button" className={`gpt-composer-voice ${voiceActive ? 'is-active' : ''}`} onClick={handleVoiceAction} aria-label={voiceActive ? 'End voice conversation' : 'Start voice conversation'} title={!chatGPTConnected ? 'Connect your ChatGPT account in settings to use voice conversation' : !voiceSupported ? 'Speech recognition is not supported by this browser' : voiceActive ? 'End voice conversation' : 'Start voice conversation'}><AudioLines size={18}/></button>
        <button className={`gpt-composer-send ${streaming ? 'is-stop' : ''}`} type={streaming ? 'button' : 'submit'} onClick={streaming ? stopGeneration : undefined} disabled={!streaming && !draft.trim()} aria-label={streaming ? tx('생성 중지','Stop generating') : tx('메시지 보내기','Send message')}>{streaming ? <Square size={14} fill="currentColor"/> : <ArrowUp size={19}/>}</button>
      </div>
    </form>
  }

  return <main className="gpt-page">
    {!experienceStarted ? <section className="gpt-intro" aria-label={tx('GPT 체험 소개','GPT introduction')}>
      <video className={`gpt-background-video ${introVideoFinished ? 'is-finished' : ''}`} aria-hidden="true" autoPlay muted playsInline preload="auto" onEnded={() => setIntroVideoFinished(true)} onError={() => setIntroVideoFinished(true)}>
        <source src="/gpt-page-background.mp4" type="video/mp4" />
      </video>
      {introVideoFinished && <div className="gpt-intro-actions">
        <button type="button" className="gpt-connect-launch" onClick={() => void connectChatGPT()} disabled={connecting} aria-label={tx('ChatGPT 계정 연결','Connect ChatGPT account')}>ChatGPT</button>
        <button type="button" className="gpt-experience-launch" onClick={() => setExperienceStarted(true)}>{tx('\uCCB4\uD5D8\uD558\uAE30','Try it')}</button>
        {error && <div className="gpt-error" role="status"><span>{error}</span><button type="button" onClick={() => setError('')} aria-label={tx('\uB2EB\uAE30','Dismiss')}><X size={15}/></button></div>}
      </div>}
    </section> : <>
    {mobileSidebarOpen && <button type="button" className="gpt-mobile-backdrop" aria-label={tx('사이드바 닫기','Close sidebar')} onClick={() => setMobileSidebarOpen(false)}/>}
    <div className="gpt-local-workspace">
      <aside className={`gpt-sidebar ${sidebarCollapsed ? 'collapsed' : ''} ${mobileSidebarOpen ? 'is-open' : ''}`}>
        <div className="gpt-brand-row"><strong>Career Control</strong><div className="gpt-brand-actions"><button type="button" className="gpt-search-icon" onClick={() => { setSidebarCollapsed(false); setSearchOpen(value => !value); setSearchQuery('') }} aria-label={tx('\uCC44\uD305 \uAC80\uC0C9','Search chats')}><Search size={18}/></button><button type="button" className="gpt-collapse-button" onClick={() => setSidebarCollapsed(value => !value)} aria-label={sidebarCollapsed ? tx('\uC0AC\uC774\uD2B8\uBC14 \uD3BC\uCE58\uAE30','Expand sidebar') : tx('\uC0AC\uC774\uD2B8\uBC14 \uC811\uAE30','Collapse sidebar')}>{sidebarCollapsed ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}</button></div></div>
        <button type="button" className="gpt-sidebar-action selected" onClick={createThread} aria-label={tx('\uC0C8 \uCC44\uD305','New chat')}><Pencil size={18}/><span>{tx('\uC0C8 \uCC44\uD305','New chat')}</span></button>
        {searchOpen && <input className="gpt-search-input" autoFocus value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder={tx('대화 검색','Search conversations')} aria-label={tx('대화 검색','Search conversations')}/>}
        <div className="gpt-sidebar-heading">{tx('\uCD5C\uADFC','Recent')}</div>
        <div className="gpt-thread-list">{filteredThreads.map(thread => <div className={`gpt-thread-row ${thread.id === activeThreadId ? 'active' : ''}`} key={thread.id}>
          {renamingId === thread.id ? <form className="gpt-rename-form" onSubmit={event => { event.preventDefault(); void renameThread(thread.id) }}><input autoFocus value={renameDraft} maxLength={80} onChange={event => setRenameDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') setRenamingId('') }}/><button type="submit" aria-label={tx('저장','Save')}><Check size={14}/></button><button type="button" onClick={() => setRenamingId('')} aria-label={tx('취소','Cancel')}><X size={14}/></button></form> : <><button className="gpt-thread-open" title={thread.title} onClick={() => { stopGeneration(); void loadMessages(thread.id); setDraft('') }}>{thread.title}</button><button type="button" className="gpt-thread-rename" aria-label={tx('대화 제목 변경','Rename conversation')} onClick={() => { setRenamingId(thread.id); setRenameDraft(thread.title) }}><Pencil size={13}/></button></>}
        </div>)}</div>
        <div className="gpt-sidebar-profile-wrap">
          {settingsOpen && <section className="gpt-settings-popover" aria-label={tx('설정','Settings')}><div className="gpt-settings-title"><Settings2 size={16}/><strong>{tx('설정','Settings')}</strong><button type="button" onClick={() => setSettingsOpen(false)} aria-label={tx('닫기','Close')}><X size={15}/></button></div><p>{chatGPTConnected ? tx('ChatGPT 계정이 연결되어 있습니다.','ChatGPT account connected.') : tx('ChatGPT 계정을 연결하면 해당 계정으로 답변을 생성합니다.','Connect a ChatGPT account to use its responses.')}</p>{chatGPTConnected ? <><label className="gpt-settings-model">{tx('모델','Model')}<select value={selectedModel} onChange={event => setSelectedModel(event.target.value)}>{chatGPTModels.map(model => <option value={model.id} key={model.id}>{model.name}</option>)}</select></label><button className="gpt-settings-connect" type="button" onClick={() => { void fetch('/api/chatgpt/disconnect',{method:'POST'}).then(() => { setChatGPTConnected(false); setChatGPTModels([]); setSelectedModel('') }) }}>{tx('계정 연결 해제','Disconnect account')}</button></> : <button className="gpt-settings-connect" type="button" onClick={() => void connectChatGPT()} disabled={connecting}>{connecting ? tx('연결 중…','Connecting…') : tx('ChatGPT 계정 연결','Connect ChatGPT')}</button>}</section>}
          <button type="button" className="gpt-sidebar-profile" onClick={() => setSettingsOpen(value => !value)} aria-expanded={settingsOpen}><span className="gpt-profile-icon"><UserRound size={17}/></span><span className="gpt-profile-copy"><strong>{tx('\uB0B4 \uC791\uC5C5\uACF5\uAC04','My workspace')}</strong><small>Pro</small></span></button>
        </div>
      </aside>
      <section className="gpt-chat-main">
        <button type="button" className="gpt-reopen-button" onClick={() => { if (document.documentElement.dataset.device === 'mobile' || window.matchMedia('(max-width: 700px)').matches) setMobileSidebarOpen(true); else setSidebarCollapsed(false) }} aria-label={tx('\uC0AC\uC774\uD2B8\uBC14 \uC5F4\uAE30','Open sidebar')}><Menu size={19}/></button>
        <div className={`gpt-conversation ${messages.length ? 'has-messages' : 'is-empty'}`}>
          {!messages.length ? <div className="gpt-empty-state"><h1>{tx('\uC900\uBE44\uB418\uBA74 \uC2DC\uC791\uD558\uC138\uC694.','Ready when you are.')}</h1>{renderComposer()}<div className="gpt-suggestions">{quickPrompts.map(([ko, english], index) => <button type="button" key={ko} onClick={() => { setDraft(tx(ko, english)); composerRef.current?.focus() }}><span className="gpt-suggestion-icon">{index === 0 ? <CalendarDays size={18}/> : index === 1 ? <NotebookPen size={18}/> : <ListTodo size={18}/>}</span><span>{tx(ko, english)}</span></button>)}</div></div> : <>
            <div className="gpt-messages" aria-live="polite">{messages.map(message => <article className={`gpt-message ${message.role}`} key={message.id}>
              {message.role === 'assistant' ? <div className="gpt-assistant-label">Career Control</div> : null}
              <div className="gpt-message-content">
                {message.tool && <div className={`gpt-tool-card ${message.tool.status}`}><button type="button" onClick={() => toggleTool(message.id)}><span className="gpt-tool-indicator">{message.tool.status === 'running' ? <span className="gpt-tool-spinner"/> : <Check size={15}/>}</span><strong>{message.tool.status === 'running' ? tx('일정 조회 중','Searching schedules') : tx('일정 조회 완료','Schedule search complete')}</strong><span className="gpt-tool-count">{message.tool.status === 'complete' ? `${message.tool.results.length}${tx('건',' found')}` : ''}</span><ChevronDown size={14}/></button>{expandedTools.includes(message.id) && <div className="gpt-tool-details">{message.tool.results.length ? message.tool.results.map((item,index)=><div className="gpt-tool-result" key={`${item.start}-${index}`}><strong>{item.title}</strong><span>{new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : locale, { dateStyle:'medium', timeStyle:'short' }).format(new Date(item.start))}{item.company ? ` · ${item.company}` : ''}{item.location ? ` · ${item.location}` : ''}</span>{item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noreferrer">{tx('공고 원문 열기','Open original posting')}</a>}</div>) : <span>{tx('조회된 일정이 없습니다.','No matching schedules found.')}</span>}</div>}</div>}
                {message.content ? message.content.split(/(\*\*.*?\*\*)/g).map((part,index) => part.startsWith('**') && part.endsWith('**') ? <strong key={index}>{part.slice(2,-2)}</strong> : part) : streaming && message.role === 'assistant' ? <span className="gpt-thinking">{tx('답변 작성 중','Thinking')}</span> : null}
              </div>
              {message.role === 'assistant' && Boolean(message.content) && <div className="gpt-message-actions"><button type="button" onClick={() => speakLatestAnswer()}><AudioLines size={14}/>{tx('읽어주기','Read aloud')}</button></div>}
            </article>)}<div ref={bottomRef}/></div>
            <div className="gpt-composer-dock">{renderComposer()}</div>
          </>}
          {error && <div className="gpt-error" role="status"><span>{error}</span><button type="button" onClick={() => setError('')} aria-label={tx('\uB2EB\uAE30','Dismiss')}><X size={15}/></button></div>}
        </div>
      </section>
    </div>
    </>}
  </main>
}
