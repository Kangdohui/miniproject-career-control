import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { CSSProperties } from 'react'
import { AlertTriangle, Calculator, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Eye, EyeOff, LogOut, Mail, Monitor, Moon, Pencil, Plus, Printer, Smartphone, Sun, Trash2, UserRound, X } from 'lucide-react'
import logo from '../logo.png'
import GPTPage from './GPTPage'
import './CalendarPage.css'

type EventItem = { id: string; title: string; start: string; end: string; category: string; notes: string; location: string; industry?: string; company?: string; posting?: string; role?: string; stage?: string; outcome?: 'pending' | 'passed' | 'rejected' | 'accepted' }
type EventCategory = { name: string; color: string }
type MemoItem = { id: string; title: string; content: string; scheduledAt: string; updatedAt: string }
type ViewMode = 'year' | 'month' | 'week' | 'day' | 'list'
type PrintLayout = 'day' | 'week' | 'month' | 'list'
type Locale = 'ko' | 'en'
const STORAGE_KEY = 'career-control-events-v1'
const preferenceKey = 'career-control-preferences-v1'
const timezoneRegions = [
  { id: 'KR', nameKo: '\uB300\uD55C\uBBFC\uAD6D', nameEn: 'South Korea', zones: [{ id: 'Asia/Seoul', nameKo: '\uC11C\uC6B8', nameEn: 'Seoul' }] },
  { id: 'US', nameKo: '\uBBF8\uAD6D', nameEn: 'United States', zones: [{ id: 'America/Los_Angeles', nameKo: '\uB85C\uC2A4\uC564\uC824\uB808\uC2A4', nameEn: 'Los Angeles' }, { id: 'America/Chicago', nameKo: '\uC2DC\uCE74\uACE0', nameEn: 'Chicago' }, { id: 'America/New_York', nameKo: '\uB274\uC695', nameEn: 'New York' }] },
  { id: 'JP', nameKo: '\uC77C\uBCF8', nameEn: 'Japan', zones: [{ id: 'Asia/Tokyo', nameKo: '\uB3C4\uCFC4', nameEn: 'Tokyo' }] },
  { id: 'GB', nameKo: '\uC601\uAD6D', nameEn: 'United Kingdom', zones: [{ id: 'Europe/London', nameKo: '\uB7F0\uB358', nameEn: 'London' }] },
] as const
const defaultCategories: EventCategory[] = [
  { name: '지원', color: '#2F6DCC' },
  { name: '자격증', color: '#EAA454' },
  { name: '공모전', color: '#E87575' },
  { name: '교육', color: '#43A68A' },
  { name: '봉사', color: '#9270C5' },
  { name: '기타', color: '#6F8096' },
]
const categoryStorageKey = 'career-control-categories-v1'
const memosStorageKey = 'career-control-memos-v1'
const memoDocumentStorageKey = 'career-control-memo-doc-url-v1'
const localAccountsKey = 'career-control-local-accounts-v1'
const localSessionKey = 'career-control-local-session-v1'
type LocalAccount = { id: string; salt: string; passwordHash: string }
const temporaryAccounts: LocalAccount[] = [
  { id: 'admin', salt: 'career-control-temp-admin-v1', passwordHash: 'beb0522eb64a4263ab0dfc2f2a4ec34cdff38ffdae96beb24439649a7eea856f' },
  { id: 'user', salt: 'career-control-temp-user-v1', passwordHash: '77a4edc55b6ddfef3f9f6da28b430b1ab6fc3d5d0de8fe457b071afa08cf9b35' },
]
async function hashLocalPassword(password: string, salt: string) {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: encoder.encode(salt), iterations: 120000, hash: 'SHA-256' }, key, 256)
  return Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('')
}
const holidayMap: Record<string, string> = {
  '2026-01-01': '신정', '2026-02-16': '설날 연휴', '2026-02-17': '설날', '2026-02-18': '설날 연휴',
  '2026-03-01': '삼일절', '2026-05-05': '어린이날', '2026-05-24': '부처님오신날', '2026-05-25': '대체공휴일',
  '2026-06-06': '현충일', '2026-08-15': '광복절', '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴',
  '2026-10-03': '개천절', '2026-10-09': '한글날', '2026-12-25': '성탄절',
  '2027-01-01': '신정', '2027-02-06': '설날 연휴', '2027-02-07': '설날', '2027-02-08': '설날 연휴', '2027-02-09': '대체공휴일',
  '2027-03-01': '삼일절', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일',
  '2027-08-15': '광복절', '2027-09-14': '추석 연휴', '2027-09-15': '추석', '2027-09-16': '추석 연휴',
  '2027-10-03': '개천절', '2027-10-09': '한글날', '2027-12-25': '성탄절',
}
const seedEvents: EventItem[] = [
  { id: 'seed-1', title: '포트폴리오 정리', start: '2026-12-19T10:00', end: '2026-12-19T11:30', category: '지원', notes: '프로젝트 설명을 보강하고 업데이트해요.', location: '집' },
  { id: 'seed-2', title: '이력서 문장 다듬기', start: '2026-12-21T14:00', end: '2026-12-21T15:00', category: '지원', notes: 'Career Control 프로젝트를 추가해요.', location: '' },
  { id: 'seed-3', title: '클라우드 엔지니어 면접 준비', start: '2026-12-23T19:00', end: '2026-12-23T20:30', category: '교육', notes: '기술 질문과 경험 답변을 복습해요.', location: '온라인' },
  { id: 'seed-4', title: '주간 계획 세우기', start: '2026-12-28T09:30', end: '2026-12-28T10:00', category: '개인', notes: '', location: '' },
]
const today = new Date()
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const dateFrom = (value: string) => new Date(`${value}T12:00:00`)
const monthStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
const pad = (value: number) => String(value).padStart(2, '0')
const dateTimeLocal = (date: Date, hour = 9) => `${localDate(date)}T${pad(hour)}:00`
const googleDocumentId = (value: string) => value.match(/docs\.google\.com\/document\/d\/([A-Za-z0-9_-]+)/)?.[1] ?? ''
function isLocalPopupOrigin(origin: string) {
  try {
    const source = new URL(origin)
    const current = new URL(window.location.origin)
    const isLoopback = (hostname: string) => hostname === 'localhost' || hostname === '127.0.0.1'
    return source.protocol === 'http:' && current.protocol === 'http:' && source.port === current.port && isLoopback(source.hostname) && isLoopback(current.hostname)
  } catch { return false }
}

function YearOverview({ year, events, locale, weekStartsOn, onSelectMonth }: { year: number; events: EventItem[]; locale: Locale; weekStartsOn: 0 | 1; onSelectMonth: (month: number) => void }) {
  const weekdayNames = locale === 'en' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['일', '월', '화', '수', '목', '금', '토']
  const weekdays = [...weekdayNames.slice(weekStartsOn), ...weekdayNames.slice(0, weekStartsOn)]
  return <div className="year-overview">
    {Array.from({ length: 12 }, (_, month) => {
      const firstDay = new Date(year, month, 1)
      const offset = (firstDay.getDay() - weekStartsOn + 7) % 7
      const dayCount = new Date(year, month + 1, 0).getDate()
      const cellCount = Math.ceil((offset + dayCount) / 7) * 7
      const eventDays = new Set(events.filter(event => {
        const date = dateFrom(event.start.slice(0, 10))
        return date.getFullYear() === year && date.getMonth() === month
      }).map(event => Number(event.start.slice(8, 10))))
      return <section className="year-month" key={month}>
        <button className="year-month-title" onClick={() => onSelectMonth(month)} aria-label={`${year}.${pad(month + 1)}`}>
          <strong>{String(month + 1).padStart(2, '0')}</strong><span>{locale === 'en' ? new Intl.DateTimeFormat('en-US', { month: 'short' }).format(firstDay) : `${month + 1}월`}</span>
        </button>
        <div className="year-weekdays">{weekdays.map((day, index) => <span key={`${day}-${index}`} className={index === 0 ? 'sunday' : index === 6 ? 'saturday' : ''}>{day}</span>)}</div>
        <div className="year-days">{Array.from({ length: cellCount }, (_, index) => {
          const day = index - offset + 1
          if (day < 1 || day > dayCount) return <span className="year-day empty" key={index}/>
          const dateKey = `${year}-${pad(month + 1)}-${pad(day)}`
          const weekday = (weekStartsOn + index) % 7
          return <span className={`year-day ${weekday === 0 || holidayMap[dateKey] ? 'sunday' : weekday === 6 ? 'saturday' : ''} ${eventDays.has(day) ? 'has-event' : ''}`} key={index}>
            <i>{day}</i>{holidayMap[dateKey] && <b className="year-holiday-mark"/>}{eventDays.has(day) && <b className="year-event-mark"/>}
          </span>
        })}</div>
      </section>
    })}
  </div>
}

export default function CalendarPage() {
  const [locale] = useState<Locale>(() => {
    try { return JSON.parse(localStorage.getItem(preferenceKey) || '{}').locale ?? 'ko' } catch { return 'ko' }
  })
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return JSON.parse(localStorage.getItem(preferenceKey) || '{}').theme ?? 'light' } catch { return 'light' }
  })
  const [device, setDevice] = useState<'auto' | 'desktop' | 'mobile'>(() => {
    try { return JSON.parse(localStorage.getItem(preferenceKey) || '{}').device ?? 'auto' } catch { return 'auto' }
  })
  const [categories, setCategories] = useState<EventCategory[]>(() => {
    try {
      const saved = localStorage.getItem(categoryStorageKey)
      if (!saved) return defaultCategories
      const savedCategories = JSON.parse(saved) as EventCategory[]
      const aliases: Record<string, string> = { '입사지원': '지원' }
      return defaultCategories.map(category => {
        const previous = savedCategories.find(item => (aliases[item.name] ?? item.name) === category.name)
        return previous ? { ...category, color: previous.color } : category
      })
    } catch { return defaultCategories }
  })
  const [events, setEvents] = useState<EventItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      const rows = saved ? JSON.parse(saved) as EventItem[] : seedEvents
      const categoryAliases: Record<string, string> = { '입사지원': '지원', '업무': '지원', '학습': '교육', '면접': '지원', '건강': '기타', '개인': '기타', '커리어': '기타' }
      return rows.map(row => ({ ...row, category: categoryAliases[row.category] ?? (defaultCategories.some(item => item.name === row.category) ? row.category : '기타') }))
    } catch { return seedEvents }
  })
  const [activeDate, setActiveDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), today.getDate()))
  const [view, setView] = useState<ViewMode>('month')
  const [timezone, setTimezone] = useState(() => localStorage.getItem('career-control-timezone') ?? 'Asia/Seoul')
  const [weekStartsOn, setWeekStartsOn] = useState<'sunday' | 'monday'>(() => { try { return JSON.parse(localStorage.getItem(preferenceKey) || '{}').weekStartsOn ?? 'sunday' } catch { return 'sunday' } })
  const [weekStartsToday, setWeekStartsToday] = useState(() => { try { return JSON.parse(localStorage.getItem(preferenceKey) || '{}').weekStartsToday ?? false } catch { return false } })
  const [timeFormat, setTimeFormat] = useState<'ampm' | '24h'>(() => { try { return JSON.parse(localStorage.getItem(preferenceKey) || '{}').timeFormat ?? 'ampm' } catch { return 'ampm' } })
  const [displayStartTime, setDisplayStartTime] = useState(() => { try { return JSON.parse(localStorage.getItem(preferenceKey) || '{}').displayStartTime ?? '00:00' } catch { return '00:00' } })
  const [displayEndTime, setDisplayEndTime] = useState(() => { try { return JSON.parse(localStorage.getItem(preferenceKey) || '{}').displayEndTime ?? '00:00' } catch { return '00:00' } })
  const [desktopAlertsEnabled, setDesktopAlertsEnabled] = useState(() => localStorage.getItem('career-control-desktop-alerts') !== 'false')
  const [emailAlertsEnabled, setEmailAlertsEnabled] = useState(() => localStorage.getItem('career-control-email-alerts') !== 'false')
  const [shortcutsEnabled, setShortcutsEnabled] = useState(() => { try { return JSON.parse(localStorage.getItem(preferenceKey) || '{}').shortcutsEnabled ?? false } catch { return false } })
  const [editing, setEditing] = useState<EventItem | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [utilityModal, setUtilityModal] = useState<'date' | 'print' | null>(null)
  const [calcBaseDate, setCalcBaseDate] = useState(localDate(today))
  const [calcDays, setCalcDays] = useState('')
  const [printLayout, setPrintLayout] = useState<PrintLayout>('month')
  const [printContent, setPrintContent] = useState<'all' | 'events' | 'holidays'>('all')
  const [printStart, setPrintStart] = useState(localDate(new Date(today.getFullYear(), today.getMonth(), 1)))
  const [printEnd, setPrintEnd] = useState(localDate(new Date(today.getFullYear(), today.getMonth() + 1, 0)))
  const [printOrientation, setPrintOrientation] = useState<'landscape' | 'portrait'>('landscape')
  const [title, setTitle] = useState('')
  const [start, setStart] = useState(dateTimeLocal(activeDate))
  const [end, setEnd] = useState(dateTimeLocal(activeDate, 10))
  const [category, setCategory] = useState('지원')
  const [eventIndustry, setEventIndustry] = useState('')
  const [eventCompany, setEventCompany] = useState('')
  const [eventPosting, setEventPosting] = useState('')
  const [eventRole, setEventRole] = useState('')
  const [eventStage, setEventStage] = useState('')
  const [eventOutcome, setEventOutcome] = useState<EventItem['outcome']>('pending')
  const [newCategoryName, setNewCategoryName] = useState('')
  const [newCategoryColor, setNewCategoryColor] = useState('#2F6DCC')
  const [notes, setNotes] = useState('')
  const [location, setLocation] = useState('')
  const [notice, setNotice] = useState('')
  const [page, setPage] = useState<'home' | 'calendar' | 'activity' | 'gpt' | 'notes' | 'mypage'>('home')
  const [activityMode, setActivityMode] = useState<'usage' | 'company' | 'schedule'>('usage')
  const [activityMenuOpen, setActivityMenuOpen] = useState(false)
  const [activityIndustry, setActivityIndustry] = useState('')
  const [activityCompany, setActivityCompany] = useState('')
  const [activityPosting, setActivityPosting] = useState('')
  const [activityRole, setActivityRole] = useState('')
  const [activityGranularity, setActivityGranularity] = useState<'year' | 'month' | 'day'>('month')
  const [activityDateScope, setActivityDateScope] = useState<'range' | 'day'>('range')
  const [activityDateFrom, setActivityDateFrom] = useState(localDate(new Date(today.getFullYear(), today.getMonth(), 1)))
  const [activityDateTo, setActivityDateTo] = useState(localDate(new Date(today.getFullYear(), today.getMonth() + 1, 0)))
  const [activitySelectedDay, setActivitySelectedDay] = useState(localDate(today))
  const [activityDatePickerOpen, setActivityDatePickerOpen] = useState(false)
  const [activityCalendarMonth, setActivityCalendarMonth] = useState(monthStart(today))
  const [activityRangeStart, setActivityRangeStart] = useState<string | null>(null)
  const [usageGroupOpen, setUsageGroupOpen] = useState<Record<string, boolean>>({ agent: true, direct: true })
  const [selectedActivityCategory, setSelectedActivityCategory] = useState<string | null>(null)
  const [usageChartType, setUsageChartType] = useState<'line' | 'bar' | 'gantt'>('line')
  const [usageChartFilter, setUsageChartFilter] = useState<'all' | 'batch' | 'non-batch'>('all')
  const [usageGrouping, setUsageGrouping] = useState('none')
  const [usageChartMenu, setUsageChartMenu] = useState<'filter' | 'metrics' | null>(null)
  const [selectedTokenMetrics, setSelectedTokenMetrics] = useState(['input', 'uncached', 'cached', 'cache-write', 'audio-input', 'output', 'audio-output'])
  const [userEmail, setUserEmail] = useState('')
  const [userProvider, setUserProvider] = useState<'google' | 'kakao' | 'local' | null>(null)
  const [authBusy, setAuthBusy] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [authId, setAuthId] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authPasswordConfirm, setAuthPasswordConfirm] = useState('')
  const [showAuthPassword, setShowAuthPassword] = useState(false)
  const [openAuthHelp, setOpenAuthHelp] = useState<'id' | 'password' | null>(null)
  const [authMessage, setAuthMessage] = useState('')
  const homeVideoRef = useRef<HTMLVideoElement>(null)
  const homeVideoLoopPending = useRef(false)
  const [homeVideoStartFrame, setHomeVideoStartFrame] = useState('')
  const [showHomeVideoStartFrame, setShowHomeVideoStartFrame] = useState(false)
  const [legalPage, setLegalPage] = useState<'terms' | 'privacy' | null>(null)
  const [sheetUrl, setSheetUrl] = useState(() => localStorage.getItem('career-control-sheet-url') ?? '')
  const [sheetDraft, setSheetDraft] = useState(() => localStorage.getItem('career-control-sheet-url') ?? '')
  const sheetIsRegistered = Boolean(sheetUrl)
  const [memos, setMemos] = useState<MemoItem[]>(() => {
    try { return JSON.parse(localStorage.getItem(memosStorageKey) ?? '[]') as MemoItem[] } catch { return [] }
  })
  const [memoDocumentUrl, setMemoDocumentUrl] = useState(() => localStorage.getItem(memoDocumentStorageKey) ?? '')
  const [memoDocumentDraft, setMemoDocumentDraft] = useState(() => localStorage.getItem(memoDocumentStorageKey) ?? '')
  const [memoTitle, setMemoTitle] = useState('')
  const [memoContent, setMemoContent] = useState('')
  const [memoScheduledAt, setMemoScheduledAt] = useState(() => dateTimeLocal(today))
  const [memoMonth, setMemoMonth] = useState(() => monthStart(today))
  const [editingMemoId, setEditingMemoId] = useState<string | null>(null)

  const en = locale === 'en'
  const tx = (ko: string, english: string) => en ? english : ko
  function captureHomeVideoStartFrame() {
    const video = homeVideoRef.current
    if (!video || homeVideoStartFrame || video.videoWidth === 0) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth; canvas.height = video.videoHeight
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    setHomeVideoStartFrame(canvas.toDataURL('image/jpeg', 0.9))
  }
  function prepareHomeVideoLoop() {
    const video = homeVideoRef.current
    if (video && video.duration > 0 && video.currentTime >= video.duration - 0.4 && !homeVideoLoopPending.current) {
      homeVideoLoopPending.current = true
      setShowHomeVideoStartFrame(true)
    }
  }
  function restartHomeVideo() {
    const video = homeVideoRef.current
    if (!video) return
    video.currentTime = 0
    void video.play().catch(() => undefined)
  }
  function finishHomeVideoLoop() {
    const video = homeVideoRef.current
    if (homeVideoLoopPending.current && video && video.currentTime < 0.1) {
      homeVideoLoopPending.current = false
      setShowHomeVideoStartFrame(false)
    }
  }
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events))
  }, [events])
  useEffect(() => { localStorage.setItem(memosStorageKey, JSON.stringify(memos)) }, [memos])
  useEffect(() => { localStorage.setItem(categoryStorageKey, JSON.stringify(categories)) }, [categories])
  useEffect(() => {
    localStorage.setItem(preferenceKey, JSON.stringify({ theme, locale, device, weekStartsOn, weekStartsToday, timeFormat, displayStartTime, displayEndTime, shortcutsEnabled }))
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.device = device
    document.documentElement.lang = locale
  }, [theme, locale, device, weekStartsOn, weekStartsToday, timeFormat, displayStartTime, displayEndTime, shortcutsEnabled])
  useEffect(() => { localStorage.setItem('career-control-timezone', timezone) }, [timezone])
  useEffect(() => { localStorage.setItem('career-control-desktop-alerts', String(desktopAlertsEnabled)) }, [desktopAlertsEnabled])
  useEffect(() => { localStorage.setItem('career-control-email-alerts', String(emailAlertsEnabled)) }, [emailAlertsEnabled])
  useEffect(() => {
    if (page !== 'notes' || !memoDocumentUrl) return
    const documentId = googleDocumentId(memoDocumentUrl)
    if (!documentId) return
    let active = true
    void fetch(`/api/docs/load?documentId=${encodeURIComponent(documentId)}`).then(async response => {
      const result = await response.json() as { memos?: MemoItem[]; error?: string }
      if (!response.ok) throw new Error(result.error || 'Google Docs에서 메모를 불러오지 못했습니다.')
      if (active && result.memos) setMemos(result.memos)
    }).catch(cause => {
      if (active) setNotice(cause instanceof Error ? cause.message : 'Google Docs에서 메모를 불러오지 못했습니다.')
    })
    return () => { active = false }
  }, [page, memoDocumentUrl])
  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3000)
    return () => window.clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    let active = true
    async function refreshAuth() {
      try {
        const localId = localStorage.getItem(localSessionKey)
        if (localId) { setUserEmail(localId); setUserProvider('local'); setPage('calendar'); return }
        const response = await fetch('/api/auth/status')
        const status = await response.json() as { connected?: boolean; email?: string; provider?: 'google' | 'kakao' | null }
        if (!response.ok) throw new Error('로그인 상태를 확인하지 못했습니다.')
        if (!active) return
        const email = status.connected ? status.email ?? '' : ''
        setUserEmail(email)
        setUserProvider(email ? status.provider ?? null : null)
        if (email) { setLoginOpen(false); setPage('calendar') }
      } catch {
        if (active) { setUserEmail(''); setUserProvider(null) }
      }
    }
    function onAuthMessage(event: MessageEvent) {
      if (!isLocalPopupOrigin(event.origin) || event.data?.type !== 'career-control-auth') return
      if (event.data.ok) {
        setLoginOpen(false)
        void refreshAuth()
      } else {
        setNotice(tx('로그인에 실패했습니다. 제공자 설정과 동의 항목을 확인해 주세요.','Sign-in failed. Check the provider settings and consent items.'))
      }
    }
    void refreshAuth()
    window.addEventListener('message', onAuthMessage)
    return () => { active = false; window.removeEventListener('message', onAuthMessage) }
  }, [])

  const weekStartIndex: 0 | 1 = weekStartsOn === 'monday' ? 1 : 0
  const weekViewStart = view === 'week' && weekStartsToday ? activeDate.getDay() : weekStartIndex
  const calendarWeekdayNames = en ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['일', '월', '화', '수', '목', '금', '토']
  const calendarWeekdayLabels = Array.from({ length: 7 }, (_, index) => calendarWeekdayNames[(weekViewStart + index) % 7])
  const selectedTimezoneRegion = timezoneRegions.find(region => region.zones.some(zone => zone.id === timezone)) ?? timezoneRegions[0]
  const timeChoices = Array.from({ length: 48 }, (_, index) => `${pad(Math.floor(index / 2))}:${index % 2 ? '30' : '00'}`)
  const formatTimeChoice = (value: string) => {
    const [rawHour, minute] = value.split(':').map(Number)
    if (timeFormat === '24h') return `${pad(rawHour)}:${pad(minute)}`
    const period = rawHour < 12 ? tx('오전', 'AM') : tx('오후', 'PM')
    return `${period} ${pad(rawHour % 12 || 12)}:${pad(minute)}`
  }
  const timezoneOffset = (zone: string) => new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'longOffset' }).formatToParts(new Date()).find(part => part.type === 'timeZoneName')?.value ?? 'GMT'
  const visibleDates = useMemo(() => {
    if (view === 'year' || view === 'list') return []
    if (view === 'day') return [activeDate]
    if (view === 'week') {
      const weekOffset = (activeDate.getDay() - weekViewStart + 7) % 7
      return Array.from({ length: 7 }, (_, i) => addDays(activeDate, -weekOffset + i))
    }
    const first = monthStart(activeDate)
    const weekOffset = (first.getDay() - weekStartIndex + 7) % 7
    const days = new Date(activeDate.getFullYear(), activeDate.getMonth() + 1, 0).getDate()
    const cells = Math.ceil((weekOffset + days) / 7) * 7
    return Array.from({ length: cells }, (_, i) => addDays(first, i - weekOffset))
  }, [activeDate, view, weekStartIndex, weekViewStart])
  const sortedEvents = useMemo(() => [...events].sort((a, b) => a.start.localeCompare(b.start)), [events])
  const activityIndustries = [...new Set(events.map(event => event.industry?.trim()).filter((value): value is string => Boolean(value)))].sort()
  const activityCompanies = [...new Set(events.filter(event => !activityIndustry || event.industry === activityIndustry).map(event => event.company?.trim()).filter((value): value is string => Boolean(value)))].sort()
  const activityPostings = [...new Set(events.filter(event => (!activityIndustry || event.industry === activityIndustry) && (!activityCompany || event.company === activityCompany)).map(event => event.posting?.trim()).filter((value): value is string => Boolean(value)))].sort()
  const activityRoles = [...new Set(events.filter(event => (!activityIndustry || event.industry === activityIndustry) && (!activityCompany || event.company === activityCompany)).map(event => event.role?.trim()).filter((value): value is string => Boolean(value)))].sort()
  const activityFrom = activityDateScope === 'day' ? activitySelectedDay : activityDateFrom
  const activityTo = activityDateScope === 'day' ? activitySelectedDay : activityDateTo
  const activityEvents = activityMode === 'company'
    ? events.filter(event => (!activityIndustry || event.industry === activityIndustry) && (!activityCompany || event.company === activityCompany) && (!activityPosting || event.posting === activityPosting) && (!activityRole || event.role === activityRole))
    : events.filter(event => event.start.slice(0, 10) >= activityFrom && event.start.slice(0, 10) <= activityTo)
  const selectedCategoryInfo = categories.find(category => category.name === selectedActivityCategory)
  const selectedCategoryEvents = selectedCategoryInfo ? activityEvents.filter(event => event.category === selectedCategoryInfo.name).sort((a,b) => a.start.localeCompare(b.start)) : []
  const supportEvents = activityEvents.filter(event => event.stage ? event.stage === '지원' : event.category === '지원')
  const weeklySupportTotals = Array.from({ length: 8 }, (_, index) => {
    const latest = activityEvents.reduce((max, event) => event.start.slice(0, 10) > max ? event.start.slice(0, 10) : max, '0000-00-00')
    const anchor = latest === '0000-00-00' ? dateFrom(todayKey) : dateFrom(latest)
    const monday = addDays(anchor, -((anchor.getDay() + 6) % 7) - (7 * (7 - index)))
    const weekEnd = addDays(monday, 7)
    return supportEvents.filter(event => { const day = dateFrom(event.start.slice(0, 10)); return day >= monday && day < weekEnd }).length
  })
  const supportTrend = (() => {
    const start = dateFrom(activityFrom)
    const end = dateFrom(activityTo)
    const buckets: { label: string; start: Date; end: Date }[] = []
    if (activityGranularity === 'year') {
      for (let year = start.getFullYear(); year <= end.getFullYear(); year++) buckets.push({ label: String(year), start: new Date(year, 0, 1), end: new Date(year + 1, 0, 1) })
    } else if (activityGranularity === 'month') {
      for (let cursor = new Date(start.getFullYear(), start.getMonth(), 1); cursor <= end; cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1)) buckets.push({ label: `${String(cursor.getFullYear()).slice(-2)}.${pad(cursor.getMonth() + 1)}`, start: cursor, end: new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1) })
    } else {
      for (let cursor = start; cursor <= end; cursor = addDays(cursor, 1)) buckets.push({ label: `${pad(cursor.getMonth() + 1)}.${pad(cursor.getDate())}`, start: cursor, end: addDays(cursor, 1) })
    }
    return buckets.map(bucket => ({ ...bucket, count: supportEvents.filter(event => { const date = dateFrom(event.start.slice(0, 10)); return date >= bucket.start && date < bucket.end }).length }))
  })()
  const stageGroups = ['지원', '서류 마감', '인적성', '면접', '최종 발표']
  const postingTimelines = new Map<string, Map<string, Date>>()
  activityEvents.forEach(event => {
    if (!event.stage) return
    const key = `${event.company ?? ''}|${event.posting || event.role || event.id}`
    const timeline = postingTimelines.get(key) ?? new Map<string, Date>()
    const date = dateFrom(event.start.slice(0, 10))
    const prior = timeline.get(event.stage)
    if (!prior || date < prior) timeline.set(event.stage, date)
    postingTimelines.set(key, timeline)
  })
  const leadTimes = stageGroups.slice(1).map((stage, index) => {
    const values = [...postingTimelines.values()].flatMap(timeline => {
      const previous = timeline.get(stageGroups[index])
      const next = timeline.get(stage)
      return previous && next && next >= previous ? [Math.round((next.getTime() - previous.getTime()) / 86400000)] : []
    })
    return { stage, days: values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null }
  })
  const similarPostingEvents = events.filter(event => event.company && event.industry && (!activityIndustry || event.industry === activityIndustry) && (!activityCompany || event.company === activityCompany) && (!activityPosting || event.posting !== activityPosting) && (!activityRole || event.role === activityRole))
  const similarTimelines = new Map<string, Map<string, Date>>()
  similarPostingEvents.forEach(event => {
    if (!event.stage) return
    const timeline = similarTimelines.get(event.posting ?? event.id) ?? new Map<string, Date>()
    const date = dateFrom(event.start.slice(0, 10))
    const prior = timeline.get(event.stage)
    if (!prior || date < prior) timeline.set(event.stage, date)
    similarTimelines.set(event.posting ?? event.id, timeline)
  })
  const similarStageLeadTimes = stageGroups.slice(1).map((stage, index) => {
    const values = [...similarTimelines.values()].flatMap(timeline => {
      const before = timeline.get(stageGroups[index]); const after = timeline.get(stage)
      return before && after && after >= before ? [Math.round((after.getTime() - before.getTime()) / 86400000)] : []
    })
    return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null
  })
  const outcomeByApplication = new Map<string, EventItem>()
  activityEvents.filter(event => event.outcome === 'passed' || event.outcome === 'rejected' || event.outcome === 'accepted').forEach(event => {
    const key = `${event.company ?? ''}|${event.posting || event.role || event.id}`
    const prior = outcomeByApplication.get(key)
    if (!prior || event.start > prior.start) outcomeByApplication.set(key, event)
  })
  const completedOutcomes = [...outcomeByApplication.values()]
  const acceptedOutcomes = completedOutcomes.filter(event => event.outcome === 'passed' || event.outcome === 'accepted').length
  const stageLoad = [
    { name: tx('서류 마감', 'Application deadlines'), count: activityEvents.filter(event => event.stage === '서류 마감' || /마감|deadline/i.test(`${event.title} ${event.notes}`)).length, color: '#E87575' },
    { name: tx('인적성', 'Aptitude tests'), count: activityEvents.filter(event => event.stage === '인적성' || /인적성|적성검사|aptitude/i.test(`${event.title} ${event.notes}`)).length, color: '#EAA454' },
    { name: tx('면접', 'Interviews'), count: activityEvents.filter(event => event.stage === '면접' || /면접|interview/i.test(`${event.title} ${event.notes}`)).length, color: '#2F6DCC' },
  ]
  const stageLoadTotal = stageLoad.reduce((total, item) => total + item.count, 0)
  const focusedStageEvents = activityEvents.filter(event => {
    const description = `${event.stage ?? ''} ${event.title} ${event.notes}`
    return /deadline|\uB9C8\uAC10|aptitude|\uC778\uC801\uC131|\uC801\uC131\uAC80\uC0AC|interview|\uBA74\uC811/i.test(description)
  })
  const stageLoadByDay = [...focusedStageEvents.reduce((counts, event) => counts.set(event.start.slice(0,10), (counts.get(event.start.slice(0,10)) ?? 0) + 1), new Map<string, number>())].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const peakStageLoadDay = stageLoadByDay[0]
  const multiStageLoadDays = stageLoadByDay.filter(([,count]) => count >= 2).length
  const busiestStage = [...stageLoad].sort((a,b) => b.count - a.count)[0]
  const leadTimeValues = leadTimes.map(item => item.days).filter((value): value is number => value !== null)
  const averageLeadTime = leadTimeValues.length ? Math.round(leadTimeValues.reduce((sum, value) => sum + value, 0) / leadTimeValues.length) : null
  const selectedPostingEvents = activityEvents.filter(event => !activityPosting || event.posting === activityPosting).sort((a, b) => a.start.localeCompare(b.start))
  const lastPostingEvent = selectedPostingEvents.at(-1)
  const lastStageIndex = lastPostingEvent ? stageGroups.indexOf(lastPostingEvent.stage ?? '지원') : -1
  const predictedNextStage = lastStageIndex >= 0 && lastStageIndex < stageGroups.length - 1 ? stageGroups[lastStageIndex + 1] : null
  const nextStageLeadTime = lastStageIndex >= 0 && lastStageIndex < similarStageLeadTimes.length ? similarStageLeadTimes[lastStageIndex] ?? averageLeadTime : averageLeadTime
  const estimatedNextDate = lastPostingEvent && nextStageLeadTime !== null ? localDate(addDays(dateFrom(lastPostingEvent.start.slice(0, 10)), nextStageLeadTime)) : null
  const outcomeRate = completedOutcomes.length ? Math.round(acceptedOutcomes / completedOutcomes.length * 100) : null
  const stageOutcomeRows = stageGroups.map(stage => {
    const records = activityEvents.filter(event => event.stage === stage && (event.outcome === 'passed' || event.outcome === 'rejected' || event.outcome === 'accepted'))
    const passed = records.filter(event => event.outcome === 'passed' || event.outcome === 'accepted').length
    return { stage, passed, total: records.length, rate: records.length ? Math.round(passed / records.length * 100) : null }
  }).filter(item => item.total > 0)
  const todayKey = localDate(today)
  const fmtMonth = new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { year: 'numeric', month: 'long' })
  const fmtDay = (date: Date, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', weekday: 'short' }) => new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', options).format(date)
  const fmtHour = (value: string) => new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { hour: '2-digit', minute: '2-digit', hour12: timeFormat === 'ampm', timeZone: timezone }).format(new Date(value))
  const weekOfMonth = Math.ceil((activeDate.getDate() + monthStart(activeDate).getDay()) / 7)
  const shortMonth = `${String(activeDate.getFullYear()).slice(-2)}.${pad(activeDate.getMonth() + 1)}`
  const calendarTitle = view === 'year' ? String(activeDate.getFullYear())
    : view === 'month' ? `${activeDate.getFullYear()}.${pad(activeDate.getMonth() + 1)}`
      : view === 'week' ? shortMonth
        : view === 'list' ? `${activeDate.getFullYear()}.${pad(activeDate.getMonth() + 1)}`
        : `${String(activeDate.getFullYear()).slice(-2)}.${pad(activeDate.getMonth() + 1)}.${pad(activeDate.getDate())}`
  const calcBase = dateFrom(calcBaseDate)
  const calcResultDate = Number.isFinite(Number(calcDays)) && calcDays !== '' ? addDays(calcBase, Number(calcDays)) : null
  const calcDistanceToday = Math.round((dateFrom(todayKey).getTime() - calcBase.getTime()) / 86400000)
  const printMonthAnchor = dateFrom(printStart)
  const printMonthFirst = monthStart(printMonthAnchor)
  const printMonthOffset = printMonthFirst.getDay()
  const printMonthCells = Array.from({ length: 42 }, (_, i) => addDays(printMonthFirst, i - printMonthOffset))

  function shiftPeriod(direction: number) {
    if (view === 'year') {
      const year = activeDate.getFullYear() + direction
      const day = Math.min(activeDate.getDate(), new Date(year, activeDate.getMonth() + 1, 0).getDate())
      setActiveDate(new Date(year, activeDate.getMonth(), day))
    }
    else if (view === 'month' || view === 'list') setActiveDate(new Date(activeDate.getFullYear(), activeDate.getMonth() + direction, 1))
    else setActiveDate(addDays(activeDate, direction * (view === 'week' ? 7 : 1)))
  }
  function openCreate(date = activeDate) {
    setEditing(null); setTitle(''); setCategory('개인'); setNotes(''); setLocation('')
    setEventIndustry(''); setEventCompany(''); setEventPosting(''); setEventRole(''); setEventStage(''); setEventOutcome('pending')
    setStart(dateTimeLocal(date)); setEnd(dateTimeLocal(date, 10)); setFormOpen(true)
  }
  function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newCategoryName.trim()
    if (!name || name === '공휴일' || categories.some(item => item.name === name)) {
      setNotice(tx('중복되지 않는 분류 이름을 입력해 주세요.','Enter a unique category name.'))
      return
    }
    setCategories(current => [...current, { name, color: newCategoryColor }])
    setNewCategoryName('')
  }
  function updateCategory(index: number, changes: Partial<EventCategory>) {
    const previous = categories[index]
    if (changes.name !== undefined && (!changes.name.trim() || changes.name === '공휴일' || categories.some((item, i) => i !== index && item.name === changes.name))) {
      setNotice(tx('분류 이름은 비어 있거나 중복될 수 없어요.','Category names must be unique.'))
      return
    }
    if (changes.name !== undefined && previous && previous.name !== changes.name) {
      setEvents(rows => rows.map(row => row.category === previous.name ? { ...row, category: changes.name! } : row))
    }
    setCategories(current => current.map((item, i) => i === index ? { ...item, ...changes } : item))
  }
  function deleteCategory(name: string) {
    const fallback = categories.find(item => item.name !== name)?.name
    if (!fallback) { setNotice(tx('분류는 최소 한 개 이상 있어야 해요.','Keep at least one category.')); return }
    setCategories(current => current.filter(item => item.name !== name))
    setEvents(current => current.map(item => item.category === name ? { ...item, category: fallback } : item))
    if (category === name) setCategory(fallback)
  }
  function openEdit(event: EventItem) {
    setEditing(event); setTitle(event.title); setStart(event.start); setEnd(event.end)
    setCategory(event.category); setNotes(event.notes); setLocation(event.location); setFormOpen(true)
    setEventIndustry(event.industry ?? ''); setEventCompany(event.company ?? ''); setEventPosting(event.posting ?? '')
    setEventRole(event.role ?? ''); setEventStage(event.stage ?? ''); setEventOutcome(event.outcome ?? 'pending')
  }
  function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (end <= start) { setNotice(tx('종료 시간은 시작 시간보다 뒤여야 합니다.','End time must be after the start time.')); return }
    const item: EventItem = { id: editing?.id ?? crypto.randomUUID(), title: title.trim(), start, end, category, notes: notes.trim(), location: location.trim(), industry: eventIndustry.trim(), company: eventCompany.trim(), posting: eventPosting.trim(), role: eventRole.trim(), stage: eventStage || undefined, outcome: eventOutcome }
    setEvents(current => editing ? current.map(row => row.id === item.id ? item : row) : [...current, item])
    setActiveDate(dateFrom(start.slice(0, 10))); setFormOpen(false); setNotice(tx('일정을 저장했어요.','Event saved.'))
  }

  useEffect(() => {
    if (!shortcutsEnabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const editingText = !!target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      const key = event.key.toLowerCase()
      if ((event.ctrlKey || event.metaKey) && key === 's' && formOpen) {
        event.preventDefault()
        document.querySelector<HTMLFormElement>('.event-form')?.requestSubmit()
        return
      }
      if ((event.ctrlKey || event.metaKey) && key === 'z' && formOpen) {
        event.preventDefault(); setFormOpen(false); setEditing(null); return
      }
      if (editingText || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.shiftKey) {
        if (key === 'm') { event.preventDefault(); setPage('mypage') }
        else if (key === 'i') { event.preventDefault(); setPage('calendar') }
        return
      }
      if (key === '1') setView('day')
      else if (key === '2') setView('week')
      else if (key === '3') setView('month')
      else if (key === '4') setView('list')
      else if (key === '5') setView('year')
      else if (key === 'o' && userEmail) setPage('mypage')
      else if (key === 's') setActiveDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()))
      else if ((key === 'q' || key === 'w') && page === 'calendar' && !formOpen) openCreate(activeDate)
      else if (key === 'p' && page === 'calendar') shiftPeriod(-1)
      else if (key === 'n' && page === 'calendar') shiftPeriod(1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [shortcutsEnabled, formOpen, userEmail, page, today, activeDate, view])
  function deleteEvent(id: string) {
    setEvents(current => current.filter(event => event.id !== id)); setFormOpen(false); setNotice(tx('일정을 삭제했어요.','Event deleted.'))
  }
  function saveSheet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!userEmail) { setNotice(tx('먼저 로그인해 주세요.','Sign in first.')); return }
    const match = sheetDraft.trim().match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/)
    if (!match) { setNotice(tx('올바른 Google Sheets 주소를 입력해 주세요.','Enter a valid Google Sheets URL.')); return }
    const cleanUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/edit`
    localStorage.setItem('career-control-sheet-url', cleanUrl)
    setSheetUrl(cleanUrl); setSheetDraft(cleanUrl)
    setNotice(tx('시트 주소를 등록했어요. Google 동기화는 OAuth 설정 후 사용할 수 있어요.','Sheet URL saved. Google sync needs OAuth setup.'))
  }
  async function saveMemoArchive(documentId: string, nextMemos: MemoItem[]) {
    const response = await fetch('/api/docs/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documentId, memos: nextMemos }) })
    const result = await response.json() as { error?: string }
    if (!response.ok) throw new Error(result.error || '메모를 Google Docs에 저장하지 못했습니다.')
  }
  async function registerMemoDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const documentId = googleDocumentId(memoDocumentDraft)
    if (!documentId) { setNotice(tx('올바른 Google Docs 주소를 입력해 주세요.','Enter a valid Google Docs URL.')); return }
    try {
      const response = await fetch('/api/docs/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ documentId }) })
      const result = await response.json() as { memos?: MemoItem[]; error?: string }
      if (!response.ok) throw new Error(result.error || 'Google Docs 문서에 접근하지 못했습니다.')
      const url = `https://docs.google.com/document/d/${documentId}/edit`
      const loadedMemos = result.memos ?? []
      const nextMemos = loadedMemos.length ? loadedMemos : memos
      if (!loadedMemos.length && memos.length) await saveMemoArchive(documentId, memos)
      setMemoDocumentUrl(url); setMemoDocumentDraft(url); localStorage.setItem(memoDocumentStorageKey, url)
      setMemos(nextMemos)
      setNotice(tx('메모 문서를 연결했어요.','Memo document connected.'))
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : 'Google Docs 문서에 접근하지 못했습니다.') }
  }
  async function saveMemo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const now = new Date().toISOString()
    const updated: MemoItem = { id: editingMemoId ?? crypto.randomUUID(), title: memoTitle.trim(), content: memoContent, scheduledAt: memoScheduledAt, updatedAt: now }
    const next = editingMemoId ? memos.map(item => item.id === editingMemoId ? updated : item) : [updated, ...memos]
    setMemos(next)
    const documentId = googleDocumentId(memoDocumentUrl)
    if (!documentId) { setNotice(tx('마이페이지에서 Google Docs 문서를 먼저 등록해 주세요.','Register a Google Docs file in My Page first.')); return }
    try {
      await saveMemoArchive(documentId, next)
      setMemoTitle(''); setMemoContent(''); setEditingMemoId(null); setMemoScheduledAt(dateTimeLocal(today))
      setNotice(tx('메모를 저장했어요.','Memo saved.'))
    } catch (cause) { setNotice(cause instanceof Error ? cause.message : '메모를 Google Docs에 저장하지 못했습니다.') }
  }
  function editMemo(item: MemoItem) {
    setEditingMemoId(item.id); setMemoTitle(item.title); setMemoContent(item.content); setMemoScheduledAt(item.scheduledAt)
    setMemoMonth(monthStart(new Date(item.scheduledAt)))
  }
  async function deleteMemo(id: string) {
    const next = memos.filter(item => item.id !== id)
    setMemos(next)
    const documentId = googleDocumentId(memoDocumentUrl)
    if (!documentId) { setNotice(tx('메모 문서가 등록되지 않았어요.','No memo document is registered.')); return }
    try { await saveMemoArchive(documentId, next); setEditingMemoId(null); setMemoTitle(''); setMemoContent(''); setNotice(tx('메모를 삭제했어요.','Memo deleted.')) }
    catch (cause) { setNotice(cause instanceof Error ? cause.message : '메모를 삭제하지 못했습니다.') }
  }
  async function signInWithProvider(provider: 'google' | 'kakao') {
    setAuthBusy(true)
    const popup = window.open('about:blank', 'career-control-provider-signin', 'popup,width=520,height=720')
    if (!popup) {
      setNotice(tx('브라우저에서 팝업을 허용한 후 다시 시도해 주세요.','Allow pop-ups in your browser and try again.'))
      setAuthBusy(false)
      return
    }
    try {
      const response = await fetch('/api/auth/authorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider }),
      })
      const result = await response.json() as { authorizationUrl?: string; error?: string }
      if (!response.ok || !result.authorizationUrl) throw new Error(result.error || '로그인 주소를 만들지 못했습니다.')
      popup.location.href = result.authorizationUrl
      popup.focus()
    } catch (cause) {
      popup.close()
      setNotice(cause instanceof Error ? cause.message : tx('로그인에 실패했어요.','Sign-in failed.'))
    } finally { setAuthBusy(false) }
  }
  async function submitLocalAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAuthMessage('')
    if (!/^[A-Za-z]+$/.test(authId)) {
      setAuthMessage(tx('아이디는 영문자만 입력할 수 있어요.','Use English letters only for the ID.'))
      return
    }
    if (authMode === 'signup' && (authPassword.length < 6 || !/[A-Za-z]/.test(authPassword) || !/[0-9]/.test(authPassword) || !/[^A-Za-z0-9]/.test(authPassword))) {
      setAuthMessage(tx('영문·숫자·기호를 각각 포함해 6자 이상 입력해 주세요.','Use at least 6 characters, including a letter, number, and symbol.'))
      return
    }
    if (authMode === 'signup' && authPassword !== authPasswordConfirm) {
      setAuthMessage(tx('비밀번호가 일치하지 않아요.','Passwords do not match.'))
      return
    }
    try {
      const accounts = JSON.parse(localStorage.getItem(localAccountsKey) ?? '[]') as LocalAccount[]
      const existing = [...temporaryAccounts, ...accounts].find(account => account.id.toLowerCase() === authId.toLowerCase())
      if (authMode === 'signup') {
        if (existing) { setAuthMessage(tx('이미 사용 중인 아이디예요.','That ID is already in use.')); return }
        const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
        accounts.push({ id: authId, salt, passwordHash: await hashLocalPassword(authPassword, salt) })
        localStorage.setItem(localAccountsKey, JSON.stringify(accounts))
      } else {
        if (!existing || existing.passwordHash !== await hashLocalPassword(authPassword, existing.salt)) {
          setAuthMessage(tx('아이디 또는 비밀번호를 확인해 주세요.','Check your ID and password.'))
          return
        }
      }
      localStorage.setItem(localSessionKey, authId)
      setUserEmail(authId); setUserProvider('local'); setPage('calendar'); setLoginOpen(false)
      setAuthId(''); setAuthPassword(''); setAuthPasswordConfirm(''); setAuthMode('login')
    } catch {
      setAuthMessage(tx('계정 정보를 저장하지 못했어요.','Could not save account information.'))
    }
  }
  async function signOut() {
    if (localStorage.getItem(localSessionKey)) {
      localStorage.removeItem(localSessionKey)
      setUserEmail(''); setUserProvider(null); setPage('home'); setNotice(tx('로그아웃했어요.','Signed out.'))
      return
    }
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Could not sign out.')
      setUserEmail('')
      setUserProvider(null)
      setPage('home')
      setNotice(tx('로그아웃했어요.','Signed out.'))
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : tx('로그아웃하지 못했어요.','Could not sign out.'))
    }
  }

  const activityFilterControls = activityMode === 'company' ? <div className="activity-drill-filters"><label>{tx('산업','Industry')}<select value={activityIndustry} onChange={event => { setActivityIndustry(event.target.value); setActivityCompany(''); setActivityPosting(''); setActivityRole('') }}><option value="">{tx('전체 산업','All industries')}</option>{activityIndustries.map(value => <option key={value}>{value}</option>)}</select></label><label>{tx('회사','Company')}<select value={activityCompany} onChange={event => { setActivityCompany(event.target.value); setActivityPosting(''); setActivityRole('') }}><option value="">{tx('전체 회사','All companies')}</option>{activityCompanies.map(value => <option key={value}>{value}</option>)}</select></label><label>{tx('공고','Posting')}<select value={activityPosting} onChange={event => setActivityPosting(event.target.value)}><option value="">{tx('전체 공고','All postings')}</option>{activityPostings.map(value => <option key={value}>{value}</option>)}</select></label><label>{tx('직무','Role')}<select value={activityRole} onChange={event => setActivityRole(event.target.value)}><option value="">{tx('전체 직무','All roles')}</option>{activityRoles.map(value => <option key={value}>{value}</option>)}</select></label></div> : activityMode === 'schedule' ? <div className="activity-drill-filters activity-date-filters"><label>{tx('기준','Period')}<select value={activityGranularity} onChange={event => { const next = event.target.value as 'year' | 'month' | 'day'; setActivityGranularity(next); if (next === 'year') { setActivityDateFrom(`${activityDateFrom.slice(0,4)}-01-01`); setActivityDateTo(`${activityDateTo.slice(0,4)}-12-31`) } else if (next === 'month') { const [year, month] = activityDateTo.slice(0,7).split('-').map(Number); setActivityDateFrom(`${activityDateFrom.slice(0,7)}-01`); setActivityDateTo(localDate(new Date(year, month, 0))) } }}><option value="year">{tx('연도','Year')}</option><option value="month">{tx('월','Month')}</option><option value="day">{tx('일','Day')}</option></select></label><label>{tx('범위','Scope')}<select value={activityDateScope} onChange={event => setActivityDateScope(event.target.value as 'range' | 'day')}><option value="range">{tx('기간','Date range')}</option><option value="day">{tx('당일','Single day')}</option></select></label>{activityDateScope === 'day' ? <label>{tx('날짜','Date')}<input type="date" value={activitySelectedDay} onChange={event => setActivitySelectedDay(event.target.value)}/></label> : activityGranularity === 'year' ? <><label>{tx('시작 연도','From year')}<input type="number" min="2000" max="2100" value={activityDateFrom.slice(0,4)} onChange={event => setActivityDateFrom(`${event.target.value}-01-01`)}/></label><label>{tx('종료 연도','To year')}<input type="number" min="2000" max="2100" value={activityDateTo.slice(0,4)} onChange={event => setActivityDateTo(`${event.target.value}-12-31`)}/></label></> : activityGranularity === 'month' ? <><label>{tx('시작 월','From month')}<input type="month" value={activityDateFrom.slice(0,7)} onChange={event => setActivityDateFrom(`${event.target.value}-01`)}/></label><label>{tx('종료 월','To month')}<input type="month" value={activityDateTo.slice(0,7)} onChange={event => { const [year, month] = event.target.value.split('-').map(Number); setActivityDateTo(localDate(new Date(year, month, 0))) }}/></label></> : <><label>{tx('시작일','From date')}<input type="date" value={activityDateFrom} onChange={event => setActivityDateFrom(event.target.value)}/></label><label>{tx('종료일','To date')}<input type="date" value={activityDateTo} onChange={event => setActivityDateTo(event.target.value)}/></label></>}</div> : null
  const activityCalendarMonths = [activityCalendarMonth, new Date(activityCalendarMonth.getFullYear(), activityCalendarMonth.getMonth() + 1, 1)]
  const activityMonthDates = (month: Date) => {
    const first = monthStart(month)
    const start = addDays(first, -first.getDay())
    return Array.from({ length: 42 }, (_, index) => addDays(start, index))
  }
  const activityRangeLabel = (value: string) => new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { month: 'short', day: 'numeric' }).format(dateFrom(value))
  const activityChartDateLabel = (ratio: number) => {
    const from = dateFrom(activityDateFrom)
    const to = dateFrom(activityDateTo)
    const date = addDays(from, Math.round((to.getTime() - from.getTime()) / 86400000 * ratio))
    return `${new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date)} UTC`
  }
  const chooseActivityRangeDate = (value: string) => {
    if (!activityRangeStart) {
      setActivityRangeStart(value)
      setActivityDateFrom(value)
      setActivityDateTo(value)
      return
    }
    setActivityDateFrom(activityRangeStart < value ? activityRangeStart : value)
    setActivityDateTo(activityRangeStart < value ? value : activityRangeStart)
    setActivityRangeStart(null)
    setActivityDatePickerOpen(false)
  }
  const chooseActivityPreset = (preset: string) => {
    const end = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    let start = end
    if (preset === 'yesterday') start = addDays(end, -1)
    else if (preset === 'week') start = addDays(end, -((end.getDay() + 6) % 7))
    else if (preset === 'month') start = monthStart(end)
    else if (/^\d+$/.test(preset)) start = addDays(end, 1 - Number(preset))
    setActivityDateFrom(localDate(start))
    setActivityDateTo(localDate(preset === 'yesterday' ? start : end))
    setActivityRangeStart(null)
    setActivityDatePickerOpen(false)
  }
  const usageDetailGroups = [
    { key: 'agent', title: tx('\uC5D0\uC774\uC804\uD2B8 API','Agent API'), rows: [
      ['completion', tx('\uC751\uB2F5 \uBC0F \uCC44\uD305 Completion','Responses and chat Completion'), '0', '0', '0', '0', '—'],
      ['image', tx('\uC774\uBBF8\uC9C0','Images'), '0', '—', '—', '—', tx('\uC774\uBBF8\uC9C0 0\uAC1C','0 images')],
      ['web', tx('\uC6F9 \uAC80\uC0C9','Web search'), '0', '—', '—', '—', '—'],
      ['container', tx('OpenAI\uAC00 \uD638\uC2A4\uD305\uD558\uB294 \uCEE8\uD14C\uC774\uB108','OpenAI-hosted containers'), '—', '—', '—', '—', tx('\uC138\uC158 0\uAC1C','0 sessions')],
    ] },
    { key: 'direct', title: tx('API \uC9C1\uC811 \uD638\uCD9C','Direct API calls'), rows: [
      ['completion', tx('\uC751\uB2F5 \uBC0F \uCC44\uD305 Completion','Responses and chat Completion'), '0', '0', '0', '0', '—'],
      ['decision', tx('\uACB0\uC815','Decision'), '0', '0', '0', '0', '—'],
      ['image', tx('\uC774\uBBF8\uC9C0','Images'), '0', '—', '—', '—', tx('\uC774\uBBF8\uC9C0 0\uAC1C','0 images')],
      ['web', tx('\uC6F9 \uAC80\uC0C9','Web search'), '0', '—', '—', '—', '—'],
      ['file', tx('\uD30C\uC77C \uAC80\uC0C9','File search'), '0', '—', '—', '—', '—'],
      ['moderation', tx('\uBAA8\uB354\uB808\uC774\uC158','Moderation'), '0', '0', '—', '0', '—'],
      ['embedding', tx('\uC784\uBCA0\uB529','Embeddings'), '0', '0', '—', '0', '—'],
      ['speech', tx('\uC74C\uC131 \uBC1C\uD654','Speech generation'), '0', '—', '—', '—', tx('0\uC790','0 chars')],
      ['transcription', tx('\uC74C\uC131 \uBC18\uD658\uC4F0\uAE30','Speech transcription'), '0', '—', '—', '—', '0.00s'],
      ['vector', tx('\uBCA1\uD130 \uC800\uC7A5\uC18C','Vector stores'), '—', '—', '—', '—', tx('\uC0AC\uC6A9\uD560 \uC218 \uC5C6\uC74C','Unavailable')],
      ['code', tx('\uCF54\uB4DC \uC778\uD130\uD504\uB9AC\uD130 \uC138\uC158','Code interpreter sessions'), '—', '—', '—', '—', tx('\uC138\uC158 0\uAC1C','0 sessions')],
    ] },
  ] as const
  const tokenMetricDefinitions = [
    { key: 'input', label: tx('\uC785\uB825 \uD1A0\uD070','Input tokens'), color: '#4567d8' },
    { key: 'uncached', label: tx('\uCE90\uC2DC\uB418\uC9C0 \uC54A\uC740 \uC785\uB825 \uD1A0\uD070','Uncached input tokens'), color: '#8799df' },
    { key: 'cached', label: tx('\uCE90\uC2DC\uB41C \uC785\uB825 \uD1A0\uD070','Cached input tokens'), color: '#239b84' },
    { key: 'cache-write', label: tx('\uCE90\uC2DC\uC5D0 \uAE30\uB85D\uB41C \uC785\uB825 \uD1A0\uD070','Input tokens written to cache'), color: '#d6a000' },
    { key: 'audio-input', label: tx('\uC785\uB825 \uC624\uB514\uC624 \uD1A0\uD070','Input audio tokens'), color: '#9447dc' },
    { key: 'output', label: tx('\uCD9C\uB825 \uD1A0\uD070','Output tokens'), color: '#3478ed' },
    { key: 'audio-output', label: tx('\uCD9C\uB825 \uC624\uB514\uC624 \uD1A0\uD070','Output audio tokens'), color: '#d83d91' },
  ]
  const renderActivityMonth = (month: Date, monthIndex: number) => {
    const weekdayLabels = en ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['\uC77C', '\uC6D4', '\uD654', '\uC218', '\uBAA9', '\uAE08', '\uD1A0']
    return <section className="activity-calendar-month" key={monthIndex}>
      <div className="activity-calendar-month-heading">{monthIndex === 0 ? <button className="activity-calendar-nav" onClick={() => setActivityCalendarMonth(current => new Date(current.getFullYear(), current.getMonth() - 1, 1))} aria-label={tx('\uC774\uC804 \uC6D4','Previous month')}><ChevronLeft size={16}/></button> : <span/>}<strong>{new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { year: 'numeric', month: 'long' }).format(month)}</strong>{monthIndex === 1 ? <button className="activity-calendar-nav" onClick={() => setActivityCalendarMonth(current => new Date(current.getFullYear(), current.getMonth() + 1, 1))} aria-label={tx('\uB2E4\uC74C \uC6D4','Next month')}><ChevronRight size={16}/></button> : <span/>}</div>
      <div className="activity-calendar-grid">{weekdayLabels.map((label, index) => <span key={`${label}-${index}`} className={index === 0 ? 'sunday' : index === 6 ? 'saturday' : ''}>{label}</span>)}{activityMonthDates(month).map((date, index) => {
        const value = localDate(date)
        const inMonth = date.getMonth() === month.getMonth()
        const rangeStart = activityRangeStart ?? activityDateFrom
        const isInRange = value >= activityDateFrom && value <= activityDateTo
        return inMonth ? <button key={index} type="button" className={`${isInRange ? 'in-range' : ''} ${value === rangeStart ? 'range-start' : ''} ${value === activityDateTo ? 'range-end' : ''}`} onClick={() => chooseActivityRangeDate(value)} aria-label={new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR', { dateStyle: 'full' }).format(date)}>{date.getDate()}</button> : <span key={index} className="outside-month"/> 
      })}</div>
    </section>
  }

  return (
    <div className="career-app">
      <header className={`topbar ${page === 'home' ? 'home-topbar' : ''}`}>
        <a className="brand" href={userEmail ? '#calendar' : '#home'} aria-label="Career Control home" onClick={event => { event.preventDefault(); setPage(userEmail ? 'calendar' : 'home') }}><span className="brand-mark"><img src={logo} alt="" /></span><span>Career Control</span></a>
        {page !== 'home' && <nav className="primary-nav" aria-label={tx('주 메뉴','Main navigation')}>
          <a className={page === 'calendar' ? 'active' : ''} href="#calendar" onClick={event => { event.preventDefault(); setPage('calendar') }}>{tx('일정','Calendar')}</a>
          <a className={page === 'gpt' ? 'active' : ''} href="#gpt" onClick={event => { event.preventDefault(); setPage('gpt') }}>GPT</a>
          <a className={page === 'notes' ? 'active' : ''} href="#notes" onClick={event => { event.preventDefault(); setPage('notes') }}>{tx('메모','Notes')}</a>
          <div className={`nav-activity-menu ${activityMenuOpen ? 'open' : ''}`} onMouseEnter={() => setActivityMenuOpen(true)} onMouseLeave={() => setActivityMenuOpen(false)}>
            <button type="button" className={`nav-activity-trigger ${page === 'activity' ? 'active' : ''}`} aria-expanded={activityMenuOpen} onClick={() => setActivityMenuOpen(open => !open)}>{tx('\uD65C\uB3D9 \uD1B5\uACC4','Activity')}<ChevronDown size={13}/></button>
            {activityMenuOpen && <div className="nav-activity-dropdown" role="menu">
              {([ ['usage', tx('OpenAI \uC0AC\uC6A9\uB7C9','OpenAI usage')], ['company', tx('\uD68C\uC0AC\uBCC4','By company')], ['schedule', tx('\uC77C\uC815\uBCC4','By schedule')] ] as const).map(([mode, label]) => <button key={mode} type="button" role="menuitem" className={activityMode === mode ? 'selected' : ''} onClick={() => { setActivityMode(mode); setPage('activity'); setActivityMenuOpen(false) }}>{label}</button>)}
            </div>}
          </div>
        </nav>}
        {(page !== 'home' || !userEmail) && <div className={`top-actions ${page === 'home' ? 'home-top-actions' : ''}`}>
          <button className={`icon-button theme-toggle ${theme === 'dark' ? 'is-dark' : ''}`} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? tx('다크 모드로 전환','Switch to dark mode') : tx('라이트 모드로 전환','Switch to light mode')} title={theme === 'light' ? tx('다크 모드로 전환','Switch to dark mode') : tx('라이트 모드로 전환','Switch to light mode')}><span className="theme-toggle-icon theme-toggle-sun" aria-hidden="true"><Sun size={18}/></span><span className="theme-toggle-icon theme-toggle-moon" aria-hidden="true"><Moon size={18}/></span></button>
          <div className="device-toggle" aria-label={tx('화면 모드','Layout mode')}>
            <button className={device === 'desktop' ? 'selected' : ''} onClick={() => setDevice('desktop')} aria-label={tx('컴퓨터 보기','Desktop layout')} title={tx('컴퓨터 보기','Desktop layout')}><Monitor size={16} /></button>
            <button className={device === 'mobile' ? 'selected' : ''} onClick={() => setDevice('mobile')} aria-label={tx('모바일 보기','Mobile layout')} title={tx('모바일 보기','Mobile layout')}><Smartphone size={16} /></button>
          </div>
          {page !== 'home' && !userEmail && <button className="login-trigger" onClick={() => { setLegalPage(null); setLoginOpen(true) }}>{tx('로그인','Log in')}</button>}
          {page !== 'home' && userEmail && <button className="icon-button mypage-trigger" onClick={() => setPage('mypage')} aria-label="My page" title={userEmail}><UserRound size={18}/></button>}
          {page !== 'home' && userEmail && <button className="icon-button signout-trigger" onClick={() => void signOut()} aria-label="Sign out" title="Sign out"><LogOut size={18}/></button>}
        </div>}
      </header>

      {page === 'home' ? <main className="home-screen">
        <div className="home-video-frame" aria-hidden="true">
          <video ref={homeVideoRef} src="/career-control-home.mp4" muted autoPlay playsInline preload="auto" onLoadedData={captureHomeVideoStartFrame} onTimeUpdate={prepareHomeVideoLoop} onEnded={restartHomeVideo} onSeeked={finishHomeVideoLoop}/>
          {homeVideoStartFrame && <img className={`home-video-start-frame ${showHomeVideoStartFrame ? 'visible' : ''}`} src={homeVideoStartFrame} alt=""/>}
        </div>
        <section className="home-hero">
          <h1>Career Control</h1>
          <p>{tx('Career Control에서 시간을 관리하세요.','Manage your time with Career Control.')}<br/>{tx('취업을 위한 일정을 놓치지 마세요.','Never miss a schedule for your career.')}</p>
          <button className="primary-button home-login" onClick={() => { setLegalPage(null); setLoginOpen(true) }}>{tx('로그인','Log in')}</button>
        </section>
      </main> : page === 'mypage' && userEmail ? <main className="my-page">
        <section className="mypage-card account-card"><div className="mypage-card-title"><div className="account-card-copy"><h2>{tx('\uB85C\uADF8\uC778 \uACC4\uC815','Login account')}</h2><div className="account-identity"><p>{userEmail}</p>{userProvider === 'google' && <><span className="account-status-badge primary">Primary</span><span className="account-status-badge verified">Verified</span><span className="account-status-badge connected">Connected to Google</span></>}</div></div></div></section>
        <section className="mypage-card schedule-settings-card"><h2>{tx('\uC77C\uC815 \uC124\uC815','Calendar settings')}</h2><div className="schedule-settings">
          <div className="schedule-setting-row"><strong>{tx('\uD55C \uC8FC\uC758 \uC2DC\uC791','Week starts')}</strong><div className="schedule-setting-controls"><label><input type="radio" name="week-start" checked={weekStartsOn === 'sunday'} onChange={() => setWeekStartsOn('sunday')}/>{tx('\uC77C\uC694\uC77C','Sunday')}</label><label><input type="radio" name="week-start" checked={weekStartsOn === 'monday'} onChange={() => setWeekStartsOn('monday')}/>{tx('\uC6D4\uC694\uC77C','Monday')}</label><label className="setting-inline-check"><input type="checkbox" checked={weekStartsToday} onChange={event => setWeekStartsToday(event.target.checked)}/>{tx('\uC8FC\uAC04 \uBDF0 \'\uC624\uB298\'\uBD80\uD130 \uC2DC\uC791','Start weekly view from today')}<button type="button" className="setting-help" title={tx('\uC8FC\uAC04 \uBDF0\uC758 \uCCAB\uC9F8 \uB0A0\uC744 \uC624\uB298\uB85C \uC2DC\uC791\uD574\uC694.','Start the weekly view on the current day.')} aria-label={tx('\uC124\uC815 \uB3C4\uC6C0\uB9D0','Setting help')}>?</button></label></div></div>
          <div className="schedule-setting-row"><strong>{tx('\uC2DC\uAC04 \uD45C\uC2DC','Time format')}</strong><div className="schedule-setting-controls"><label><input type="radio" name="time-format" checked={timeFormat === 'ampm'} onChange={() => setTimeFormat('ampm')}/>{tx('\uC624\uC804/\uC624\uD6C4','AM/PM')}</label><label><input type="radio" name="time-format" checked={timeFormat === '24h'} onChange={() => setTimeFormat('24h')}/>{tx('24\uC2DC\uAC04','24-hour')}</label></div></div>
          <div className="schedule-setting-row"><strong>{tx('\uC77C\uC815 \uD45C\uC2DC \uC2DC\uAC04','Visible schedule hours')}</strong><div className="schedule-setting-controls schedule-hours"><label>{tx('\uC2DC\uC791 \uC2DC\uAC04','Start')}<select value={displayStartTime} onChange={event => setDisplayStartTime(event.target.value)}>{timeChoices.map(value => <option key={value} value={value}>{formatTimeChoice(value)}</option>)}</select></label><label>{tx('\uC885\uB8CC \uC2DC\uAC04','End')}<select value={displayEndTime} onChange={event => setDisplayEndTime(event.target.value)}>{timeChoices.map(value => <option key={value} value={value}>{formatTimeChoice(value)}</option>)}</select></label></div></div>
          <div className="schedule-setting-row"><strong>{tx('\uC2DC\uAC04\uB300','Time zone')}</strong><div className="schedule-setting-controls schedule-timezone"><select aria-label={tx('\uAD6D\uAC00','Country')} value={selectedTimezoneRegion.id} onChange={event => { const region = timezoneRegions.find(item => item.id === event.target.value); if (region) setTimezone(region.zones[0].id) }}>{timezoneRegions.map(region => <option key={region.id} value={region.id}>{tx(region.nameKo, region.nameEn)}</option>)}</select><select aria-label={tx('\uB3C4\uC2DC \uC2DC\uAC04\uB300','City time zone')} value={timezone} onChange={event => setTimezone(event.target.value)}>{selectedTimezoneRegion.zones.map(zone => <option key={zone.id} value={zone.id}>{tx(zone.nameKo, zone.nameEn)} ({timezoneOffset(zone.id)})</option>)}</select></div></div>
        </div></section>
        <section className="mypage-card alert-settings-card"><div className="alert-settings-heading"><div><h2>{tx('\uC54C\uB9BC \uC124\uC815','Notifications')}</h2><span>{tx('\uC77C\uC815 \uBBF8\uB9AC \uC54C\uB9BC \uC218\uC2E0 \uC124\uC815','Schedule reminder delivery')}</span></div><small>{tx('OFF\uB85C \uC124\uC815\uD558\uBA74 \uD574\uB2F9 \uC720\uD615\uC758 \uC54C\uB9BC\uC774 \uC77C\uC2DC\uC801\uC73C\uB85C \uC218\uC2E0\uB418\uC9C0 \uC54A\uC544\uC694.','Turn a notification type off to pause its delivery.')}</small></div><div className="alert-settings-options">
          <div className="alert-setting-option"><Monitor className="alert-setting-icon" size={38}/><div className="alert-option-copy"><strong>{tx('PC\uC6F9 \uD31D\uC5C5 \uC54C\uB9BC \uBC1B\uAE30','Desktop pop-up alerts')}</strong><button type="button" role="switch" aria-checked={desktopAlertsEnabled} className={`alert-toggle ${desktopAlertsEnabled ? 'enabled' : ''}`} onClick={() => setDesktopAlertsEnabled(enabled => !enabled)}><span>{desktopAlertsEnabled ? 'ON' : 'OFF'}</span></button></div></div>
          <div className="alert-setting-option"><Mail className="alert-setting-icon" size={38}/><div className="alert-option-copy"><strong>{tx('\uBA54\uC77C \uC54C\uB9BC \uBC1B\uAE30','Email alerts')}</strong><button type="button" role="switch" aria-checked={emailAlertsEnabled} className={`alert-toggle ${emailAlertsEnabled ? 'enabled' : ''}`} onClick={() => setEmailAlertsEnabled(enabled => !enabled)}><span>{emailAlertsEnabled ? 'ON' : 'OFF'}</span></button></div></div>
          <div className="alert-setting-option calendar-app-alerts"><Smartphone className="alert-setting-icon" size={38}/><div className="alert-option-copy"><strong>{tx('\uCE98\uB9B0\uB354\uC571 \uC54C\uB9BC \uBC1B\uAE30','Calendar app alerts')}</strong><strong className="alert-platform-label">Android</strong><span>{tx('\uCE98\uB9B0\uB354\uC571 > \uC124\uC815 > \uC54C\uB9BC \uC124\uC815','Calendar app > Settings > Notifications')}</span><strong className="alert-platform-label">iOS</strong><span>{tx('\uAE30\uAE30 \uC124\uC815 > \uC54C\uB9BC > \uCE98\uB9B0\uB354','Device Settings > Notifications > Calendar')}</span></div></div>
        </div></section>
        <section className="mypage-card shortcut-settings-card"><div className="shortcut-settings-heading"><h2>{tx('\uB2E8\uCD95\uD0A4 \uC0AC\uC6A9','Keyboard shortcuts')}</h2><div className="schedule-setting-controls"><label><input type="radio" name="shortcuts-enabled" checked={shortcutsEnabled} onChange={() => setShortcutsEnabled(true)}/>{tx('\uC0AC\uC6A9\uD568','On')}</label><label><input type="radio" name="shortcuts-enabled" checked={!shortcutsEnabled} onChange={() => setShortcutsEnabled(false)}/>{tx('\uC0AC\uC6A9 \uC548 \uD568','Off')}</label></div></div><div className="shortcut-help-panel"><div className="shortcut-help-tip"><strong>TIP</strong><span>{tx('\uB2E8\uCD95\uD0A4\uB97C \uC774\uC6A9\uD558\uC5EC \uCE98\uB9B0\uB354\uB97C \uB354\uC6B1 \uD3B8\uB9AC\uD558\uAC8C \uC0AC\uC6A9\uD558\uC138\uC694.','Use shortcuts to navigate Career Control more quickly.')}</span></div><div className="shortcut-groups">
          <div className="shortcut-group"><strong>{tx('\uCE98\uB9B0\uB354 \uBCF4\uAE30','Calendar views')}</strong>{[['1',tx('\uC77C\uAC04 \uBCF4\uAE30','Day view')],['2',tx('\uC8FC\uAC04 \uBCF4\uAE30','Week view')],['3',tx('\uC6D4\uAC04 \uBCF4\uAE30','Month view')],['4',tx('\uC5F0\uAC04 \uBCF4\uAE30','Year view')],['5',tx('\uC77C\uC815 \uBAA9\uB85D','Schedule list')],['O',tx('\uB9C8\uC774\uD398\uC774\uC9C0','My page')],['S',tx('\uC624\uB298 \uC77C\uC815 \uBCF4\uAE30','Today')]].map(([key,label])=><div className="shortcut-row" key={key}><kbd>{key}</kbd><span>{label}</span></div>)}</div>
          <div className="shortcut-group"><strong>{tx('\uC77C\uC815 \uB4F1\uB85D','Create and save')}</strong><div className="shortcut-row"><kbd>Q</kbd><span>or</span><kbd>W</kbd><span>{tx('\uC0C8 \uC77C\uC815 \uCD94\uAC00','New event')}</span></div><div className="shortcut-row"><kbd>Ctrl</kbd><kbd>S</kbd><span>{tx('\uC77C\uC815 \uC800\uC7A5','Save event')}</span></div><div className="shortcut-row"><kbd>Ctrl</kbd><kbd>Z</kbd><span>{tx('\uC800\uC7A5\uD558\uC9C0 \uC54A\uACE0 \uB2EB\uAE30','Close without saving')}</span></div></div>
          <div className="shortcut-group"><strong>{tx('\uD654\uBA74 \uC774\uB3D9','Navigate')}</strong><div className="shortcut-row"><kbd>Shift</kbd><kbd>M</kbd><span>{tx('\uB9C8\uC774\uD398\uC774\uC9C0\uB85C \uC774\uB3D9','Open My page')}</span></div><div className="shortcut-row"><kbd>Shift</kbd><kbd>I</kbd><span>{tx('\uC77C\uC815 \uD654\uBA74\uC73C\uB85C \uC774\uB3D9','Open calendar')}</span></div><div className="shortcut-row"><kbd>P</kbd><span>{tx('\uC774\uC804 \uAE30\uAC04\uC73C\uB85C \uC774\uB3D9','Previous period')}</span></div><div className="shortcut-row"><kbd>N</kbd><span>{tx('\uB2E4\uC74C \uAE30\uAC04\uC73C\uB85C \uC774\uB3D9','Next period')}</span></div></div>
        </div></div></section>
        <section className="mypage-card google-integrations-card"><div className="google-integration-block"><div className="mypage-card-title integration-title-row"><div><h2>{tx('\uC77C\uC815','Schedule')}</h2></div><label className="integration-url-label" htmlFor="sheet-url">Google Sheets URL</label></div>
          <form className="sheet-form" onSubmit={saveSheet}><div><input id="sheet-url" type="url" value={sheetDraft} onChange={e=>setSheetDraft(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/..." required/><button className="primary-button" type="submit">{sheetIsRegistered ? tx('시트 변경','Replace sheet') : tx('시트 등록','Register sheet')}</button></div></form>
          {sheetIsRegistered && <div className="registered-sheet"><span className="sheet-status-dot"/><div><strong>{tx('등록된 시트','Registered sheet')}</strong><a href={sheetUrl} target="_blank" rel="noreferrer">{sheetUrl}</a></div><button className="remove-sheet" onClick={()=>{localStorage.removeItem('career-control-sheet-url');setSheetUrl('');setSheetDraft('')}}>{tx('삭제','Remove')}</button></div>}
        </div>
        <div className="google-integration-block memo-doc-card"><div className="mypage-card-title integration-title-row"><div><h2>{tx('\uBA54\uBAA8','Memo')}</h2></div><label className="integration-url-label" htmlFor="memo-doc-url">Google Docs URL</label></div>
          <form className="sheet-form" onSubmit={registerMemoDocument}><div><input id="memo-doc-url" type="url" value={memoDocumentDraft} onChange={event=>setMemoDocumentDraft(event.target.value)} placeholder="https://docs.google.com/document/d/..." required/><button className="primary-button" type="submit">{memoDocumentUrl ? tx('문서 변경','Replace document') : tx('문서 등록','Register document')}</button></div></form>
          {memoDocumentUrl && <div className="memo-doc-actions"><button className="remove-sheet" type="button" onClick={()=>{localStorage.removeItem(memoDocumentStorageKey);setMemoDocumentUrl('');setMemoDocumentDraft('')}}>{tx('연결 해제','Disconnect')}</button></div>}
          {memoDocumentUrl && <div className="registered-sheet"><span className="sheet-status-dot"/><div><strong>{tx('등록한 메모 문서','Registered memo document')}</strong><a href={memoDocumentUrl} target="_blank" rel="noreferrer">{memoDocumentUrl}</a></div></div>}
        </div></section>
        <section className="mypage-card category-card"><div className="mypage-card-title category-title"><div className="category-title-content"><h2>{tx('\uC77C\uC815 \uBD84\uB958 \uBC0F \uC0C9\uC0C1','Event categories and colors')}</h2><div className="category-row system-category"><span className="category-color" style={{ backgroundColor: '#D65F5F' }}/><strong>{tx('\uACF5\uD734\uC77C (\uC790\uB3D9 \uD45C\uC2DC)','Public holiday (automatic)')}</strong></div></div></div>
          <div className="category-manager">{categories.map((item, index) => <div className="category-row" key={`${item.name}-${index}`}><input aria-label={tx('분류 이름','Category name')} value={item.name} onChange={event => updateCategory(index, { name: event.target.value })}/><input aria-label={tx(`${item.name} 색상`, `${item.name} color`)} type="color" value={item.color} onChange={event => updateCategory(index, { color: event.target.value })}/><button type="button" className="remove-sheet category-remove-button" aria-label={tx('분류 삭제','Delete category')} title={tx('삭제','Delete')} onClick={() => deleteCategory(item.name)}>X</button></div>)}
            <form className="category-add-form" onSubmit={addCategory}><input aria-label={tx('새 분류 이름','New category name')} value={newCategoryName} onChange={event => setNewCategoryName(event.target.value)} placeholder={tx('새 분류 이름','New category name')} required/><input aria-label={tx('새 분류 색상','New category color')} type="color" value={newCategoryColor} onChange={event => setNewCategoryColor(event.target.value)}/><button className="primary-button" type="submit" aria-label={tx('분류 추가','Add category')} title={tx('분류 추가','Add category')}>+</button></form>

          </div>
        </section>
       </main> : page === 'activity' ? <main className="activity-page" id="activity">
        {activityMode === 'usage' && <div className="activity-date-picker">
          <div className="activity-date-toolbar"><button className="activity-date-shift" onClick={() => { const duration = Math.max(0, Math.round((dateFrom(activityDateTo).getTime() - dateFrom(activityDateFrom).getTime()) / 86400000)); const start = addDays(dateFrom(activityDateFrom), -(duration + 1)); setActivityDateFrom(localDate(start)); setActivityDateTo(localDate(addDays(start, duration))) }} aria-label={tx('\uC774\uC804 \uAE30\uAC04','Previous range')}><ChevronLeft size={17}/></button><button className="activity-date-trigger" onClick={() => { setActivityCalendarMonth(monthStart(dateFrom(activityDateFrom))); setActivityRangeStart(null); setActivityDatePickerOpen(open => !open) }} aria-expanded={activityDatePickerOpen}><CalendarDays size={16}/><span>{activityRangeLabel(activityDateFrom)} - {activityRangeLabel(activityDateTo)}</span><ChevronDown size={13}/></button><button className="activity-date-shift" onClick={() => { const duration = Math.max(0, Math.round((dateFrom(activityDateTo).getTime() - dateFrom(activityDateFrom).getTime()) / 86400000)); const start = addDays(dateFrom(activityDateFrom), duration + 1); setActivityDateFrom(localDate(start)); setActivityDateTo(localDate(addDays(start, duration))) }} aria-label={tx('\uB2E4\uC74C \uAE30\uAC04','Next range')}><ChevronRight size={17}/></button></div>
          {activityDatePickerOpen && <div className="activity-date-popover"><div className="activity-date-presets">{[['today', tx('\uC624\uB298','Today')], ['yesterday', tx('\uC5B4\uC81C','Yesterday')], ['week', tx('\uC774\uBC88 \uC8FC','This week')], ['month', tx('\uC774\uBC88 \uB2EC','This month')], ['7', tx('\uCD5C\uADFC 7\uC77C','Last 7 days')], ['14', tx('\uCD5C\uADFC 14\uC77C','Last 14 days')], ['30', tx('\uCD5C\uADFC 30\uC77C','Last 30 days')], ['90', tx('\uCD5C\uADFC 90\uC77C','Last 90 days')]].map(([value, label]) => <button type="button" key={value} onClick={() => chooseActivityPreset(value)}>{label}</button>)}</div><div className="activity-date-months">{activityCalendarMonths.map(renderActivityMonth)}</div></div>}
        </div>}
        {activityMode === 'usage' && <section className="activity-token-chart">
          <div className="activity-token-chart-heading"><div><span>{tx('\uD1A0\uD070 \uC218 \uD569\uACC4','Total tokens')}</span><strong>0</strong></div><div className="activity-token-chart-actions">
            <div className="activity-chart-control"><button type="button" onClick={() => setUsageChartMenu(menu => menu === 'filter' ? null : 'filter')}>{tx('\uD544\uD130','Filter')}</button>{usageChartMenu === 'filter' && <div className="activity-chart-menu"><strong>{tx('\uCC28\uD2B8 \uD544\uD130','Chart filter')}</strong>{[['all', tx('\uC694\uCCAD \uC804\uCCB4','All requests')], ['batch', tx('\uC77C\uAD04 \uCC98\uB9AC\uB9CC','Batch only')], ['non-batch', tx('\uC77C\uAD04 \uCC98\uB9AC\uB418\uC9C0 \uC54A\uC74C','Not batch processed')]].map(([value, label]) => <button type="button" key={value} className={usageChartFilter === value ? 'selected' : ''} onClick={() => { setUsageChartFilter(value as typeof usageChartFilter); setUsageChartMenu(null) }}>{usageChartFilter === value && <span>&#10003;</span>}{label}</button>)}</div>}</div>
            <div className="activity-chart-control"><button type="button" onClick={() => setUsageChartMenu(menu => menu === 'metrics' ? null : 'metrics')}>{tx('\uC9C0\uD45C','Metrics')} <span className="activity-metric-count">{selectedTokenMetrics.length}</span></button>{usageChartMenu === 'metrics' && <div className="activity-chart-menu activity-metric-menu"><strong>{tx('\uC9C0\uD45C','Metrics')}</strong>{tokenMetricDefinitions.map(metric => <label key={metric.key}><input type="checkbox" checked={selectedTokenMetrics.includes(metric.key)} onChange={() => setSelectedTokenMetrics(current => current.includes(metric.key) ? current.filter(key => key !== metric.key) : [...current, metric.key])}/><i style={{backgroundColor:metric.color}}/>{metric.label}</label>)}</div>}</div>
            <label className="activity-grouping-select">{tx('\uADF8\uB8F9\uD654 \uAE30\uC900','Group by')}<select value={usageGrouping} onChange={event => setUsageGrouping(event.target.value)}>{[['none', tx('\uC5C6\uC74C','None')], ['source', tx('API \uC18C\uC2A4','API source')], ['key', tx('API \uD0A4','API key')], ['batch', tx('\uC77C\uAD04 \uCC98\uB9AC','Batch processing')], ['project', tx('\uD504\uB85C\uC81D\uD2B8','Project')], ['user', tx('\uC0AC\uC6A9\uC790','User')], ['model', tx('\uBAA8\uB378','Model')], ['tier', tx('\uCC98\uB9AC \uB4F1\uAE09','Processing tier')]].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            <div className="activity-chart-type-switch">{[['line', tx('\uAF2C\uC740\uC120\uD615','Line')], ['bar', tx('\uB9C9\uB300\uCC28\uD2B8','Bar')], ['gantt', tx('\uAC04\uD2B8\uCC28\uD2B8','Gantt')]].map(([type,label]) => <button type="button" key={type} className={usageChartType === type ? 'selected' : ''} aria-pressed={usageChartType === type} onClick={() => setUsageChartType(type as typeof usageChartType)}>{label}</button>)}</div>
          </div></div>
          <div className="activity-token-chart-plot"><div className="activity-token-y-axis">{[4,3,2,1,0].map(value => <span key={value}>{value}</span>)}</div><svg viewBox="0 0 1000 200" preserveAspectRatio="none" role="img" aria-label={tx('\uC120\uD0DD\uD55C \uAE30\uAC04\uC758 \uD1A0\uD070 \uC0AC\uC6A9\uB7C9','Token usage for the selected period')}><line x1="0" y1="25" x2="1000" y2="25"/><line x1="0" y1="67.5" x2="1000" y2="67.5"/><line x1="0" y1="110" x2="1000" y2="110"/><line x1="0" y1="152.5" x2="1000" y2="152.5"/><line x1="0" y1="195" x2="1000" y2="195" className="activity-token-zero-line"/>{usageChartType === 'line' && selectedTokenMetrics.map(key => <polyline key={key} points="0,195 1000,195" className="activity-token-series" style={{stroke:tokenMetricDefinitions.find(metric => metric.key === key)?.color}}/>)}{usageChartType === 'bar' && Array.from({length:14}, (_, index) => <rect key={index} x={30 + index * 70} y="192" width="22" height="3" rx="2" fill={tokenMetricDefinitions[index % tokenMetricDefinitions.length].color}/>)}{usageChartType === 'gantt' && selectedTokenMetrics.map((key, index) => <g key={key}><line x1="0" y1={20 + index * 24} x2="1000" y2={20 + index * 24}/><rect x="100" y={16 + index * 24} width="3" height="8" rx="2" fill={tokenMetricDefinitions.find(metric => metric.key === key)?.color}/></g>)}</svg></div>
          <div className="activity-token-x-axis"><span>{activityChartDateLabel(0)}</span><span>{activityChartDateLabel(.5)}</span><span>{activityChartDateLabel(1)}</span></div>
          <div className="activity-token-legend">{tokenMetricDefinitions.filter(metric => selectedTokenMetrics.includes(metric.key)).map(metric => <span key={metric.key}><i style={{backgroundColor:metric.color}}/>{metric.label}</span>)}</div>
        </section>}
        {activityMode === 'usage' && <section className="activity-usage-details" aria-label={tx('\uC0AC\uC6A9\uB7C9 \uC138\uBD80 \uC815\uBCF4','Usage details')}>
          <div className="usage-detail-row usage-detail-header"><span>{tx('\uC18C\uC2A4 / \uAE30\uB2A5','Source / feature')}</span><span>{tx('\uCD94\uC774','Trend')}</span><span>{tx('\uC694\uCCAD','Requests')}</span><span>{tx('\uC785\uB825 \uD1A0\uD070','Input tokens')}</span><span>{tx('\uCD9C\uB825 \uD1A0\uD070','Output tokens')}</span><span>{tx('\uD1A0\uD070 \uC218 \uD569\uACC4','Total tokens')}</span><span>{tx('\uAE30\uD0C0 \uC0AC\uC6A9\uB7C9','Other usage')}</span></div>
          {usageDetailGroups.map(group => <div className="usage-detail-group" key={group.key}>
            <button className="usage-detail-row usage-detail-group-heading" onClick={() => setUsageGroupOpen(current => ({ ...current, [group.key]: !current[group.key] }))} aria-expanded={usageGroupOpen[group.key]}><span><ChevronDown size={13} className={usageGroupOpen[group.key] ? '' : 'collapsed'}/>{group.title}</span><i className="usage-detail-sparkline"/><strong>0</strong><strong>0</strong><strong>0</strong><strong>0</strong><strong>{tx('\uC138\uBD80 \uB0B4\uC5ED \uBCF4\uAE30','View details')}</strong></button>
            {usageGroupOpen[group.key] && group.rows.map(([key, name, requests, input, output, total, other]) => <div className="usage-detail-row usage-detail-item" key={`${group.key}-${key}`}><span>{name}</span><i className="usage-detail-sparkline"/><span>{requests}</span><span>{input}</span><span>{output}</span><span>{total}</span><span>{other}</span></div>)}
          </div>)}
          <div className="usage-detail-row usage-detail-total"><strong>{tx('\uC18C\uC2A4 \uC804\uCCB4 \uD569\uACC4','Total')}</strong><i className="usage-detail-sparkline"/><strong>0</strong><strong>0</strong><strong>0</strong><strong>0</strong><strong>{tx('\uC138\uBD80 \uB0B4\uC5ED \uBCF4\uAE30','View details')}</strong></div>
        </section>}
        {activityFilterControls && <div className="activity-heading">{activityFilterControls}</div>}
        {activityMode === 'usage' ? null : <>
          {activityMode === 'company' ? <>
            <div className="activity-summary"><section className="activity-metric"><span>{tx('지원 일정','Applications')}</span><strong>{supportEvents.length}<small>{tx('건','events')}</small></strong></section><section className="activity-metric"><span>{tx('전형 단계 평균 소요','Average stage lead time')}</span><strong>{averageLeadTime === null ? '—' : averageLeadTime}<small>{averageLeadTime === null ? '' : tx('일','days')}</small></strong></section><section className="activity-metric"><span>{tx('전형 합격률','Stage pass rate')}</span><strong>{outcomeRate === null ? '—' : `${outcomeRate}%`}</strong></section></div>
            <div className="activity-analysis-grid"><section className="activity-chart"><h2>{tx('주차별 지원 추이','Weekly application trend')}</h2><div className="weekly-bars">{weeklySupportTotals.map((count, index) => <div className="weekly-bar-column" key={index}><span>{count}</span><i style={{height:`${Math.max(8, count / Math.max(1, ...weeklySupportTotals) * 140)}px`}}/><small>{tx('주','W')}{index + 1}</small></div>)}</div></section>
              <section className="activity-detail-card"><h2>{tx('전형 단계별 평균 소요 기간','Average time between stages')}</h2>{leadTimes.map(item => <div className="activity-detail-row" key={item.stage}><span>{tx(item.stage, item.stage === '서류 마감' ? 'Application deadline' : item.stage === '인적성' ? 'Aptitude test' : item.stage === '면접' ? 'Interview' : 'Final result')}</span><strong>{item.days === null ? '—' : `${item.days}${tx('일','d')}`}</strong></div>)}</section>
              <section className="activity-detail-card"><h2>{tx('동일하거나 유사한 공고 일정 예측','Similar posting timeline estimate')}</h2><p>{activityPosting ? `${tx('회사','Company')}: ${activityCompany || tx('선택한 회사','Selected company')} / ${tx('공고','Posting')}: ${activityPosting}` : tx('공고를 선택하면 예상 일정을 계산합니다.','Select a posting to estimate its timeline.')}</p><strong>{predictedNextStage && estimatedNextDate ? `${tx(predictedNextStage, predictedNextStage === '서류 마감' ? 'Application deadline' : predictedNextStage === '인적성' ? 'Aptitude test' : predictedNextStage === '면접' ? 'Interview' : predictedNextStage === '최종 발표' ? 'Final result' : 'Applied')} / ${tx('예정일','Estimated date')}: ${estimatedNextDate}` : tx('전형 일정 데이터가 더 필요합니다.','More stage history is needed for an estimate.')}</strong><small>{tx('비교 가능한 이전의 동일하거나 유사한 공고','Comparable previous postings')}: {similarPostingEvents.length}{tx('건','')}</small></section>
              <section className="activity-detail-card"><h2>{tx('직무 및 회사별 결과','Outcomes by role and company')}</h2><p>{tx('직무','Role')}: {activityRole || tx('전체 직무','All roles')} / {tx('회사','Company')}: {activityCompany || tx('전체 회사','All companies')}</p><strong>{outcomeRate === null ? tx('완료된 결과 데이터가 없습니다.','No completed outcomes recorded.') : `${acceptedOutcomes}/${completedOutcomes.length} (${outcomeRate}%)`}</strong>{stageOutcomeRows.length ? stageOutcomeRows.map(item => <div className="activity-detail-row" key={item.stage}><span>{tx(item.stage, item.stage === '서류 마감' ? 'Application deadline' : item.stage === '인적성' ? 'Aptitude test' : item.stage === '면접' ? 'Interview' : item.stage === '최종 발표' ? 'Final result' : 'Applied')}</span><strong>{item.rate}% <small>({item.passed}/{item.total})</small></strong></div>) : <small>{tx('전형 단계별 결과를 일정에 기록하면 합격률이 표시됩니다.','Record stage outcomes in events to see pass rates.')}</small>}</section></div>
          </> : <>
            <div className="activity-summary"><section className="activity-metric"><span>{activityDateScope === 'day' ? tx('선택한 날짜 일정','Events on selected date') : tx('선택 기간 일정','Events in selected period')}</span><strong>{activityEvents.length}<small>{tx('건','events')}</small></strong></section><section className="activity-metric"><span>{tx('가장 바쁜 분류','Busiest category')}</span><strong>{[...categories].sort((a, b) => activityEvents.filter(event => event.category === b.name).length - activityEvents.filter(event => event.category === a.name).length)[0]?.name ?? tx('없음','None')}</strong></section><section className="activity-metric"><span>{tx('집중 일정','High-load events')}</span><strong>{stageLoadTotal}<small>{tx('건','events')}</small></strong></section></div>
            <div className="activity-analysis-grid"><section className="activity-chart"><h2>{activityGranularity === 'year' ? tx('\uC5F0\uB3C4\uBCC4 \uC9C0\uC6D0 \uAC74\uC218 \uCD94\uC774','Applications by year') : activityGranularity === 'month' ? tx('\uC6D4\uBCC4 \uC9C0\uC6D0 \uAC74\uC218 \uCD94\uC774','Applications by month') : tx('\uC77C\uBCC4 \uC9C0\uC6D0 \uAC74\uC218 \uCD94\uC774','Applications by day')}</h2><div className="weekly-bars support-trend-bars">{supportTrend.map((item, index) => <div className="weekly-bar-column" key={`${item.label}-${index}`}><span>{item.count}</span><i style={{height:`${Math.max(8, item.count / Math.max(1, ...supportTrend.map(value => value.count)) * 140)}px`}}/><small>{item.label}</small></div>)}</div></section>
              <section className="activity-detail-card activity-load-card"><div className="activity-load-heading"><h2>{tx('\uB9C8\uAC10\u00B7\uC804\uD615 \uC9D1\uC911\uB3C4','Deadline and interview load')}</h2><strong>{stageLoadTotal}<small>{tx('\uAC74','events')}</small></strong></div>{stageLoadTotal > 0 ? <><div className="activity-load-stacked" role="img" aria-label={tx('\uB9C8\uAC10\uACFC \uC804\uD615 \uC77C\uC815 \uBE44\uC728','Deadline and interview event mix')}>{stageLoad.map(item => item.count > 0 && <span key={item.name} style={{width:`${item.count / stageLoadTotal * 100}%`,backgroundColor:item.color}}/>)}</div><div className="activity-load-breakdown">{stageLoad.map(item => <div className="activity-load-breakdown-row" key={item.name}><span><i style={{backgroundColor:item.color}}/>{item.name}</span><strong>{item.count}<small>{Math.round(item.count / stageLoadTotal * 100)}%</small></strong><div><i style={{width:`${item.count / stageLoadTotal * 100}%`,backgroundColor:item.color}}/></div></div>)}</div><div className="activity-load-insights"><div><small>{tx('\uAC00\uC7A5 \uC77C\uC815\uC774 \uBAB0\uB9B0 \uB0A0','Busiest day')}</small><strong>{peakStageLoadDay ? `${new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR',{year:'numeric',month:'short',day:'numeric'}).format(dateFrom(peakStageLoadDay[0]))} ? ${peakStageLoadDay[1]}${tx('\uAC74',' events')}` : '?'}</strong></div><div><small>{tx('\uD558\uB8E8 2\uAC74 \uC774\uC0C1 \uC9D1\uC911\uC77C','Days with 2+ events')}</small><strong>{multiStageLoadDays}{tx('\uC77C',' days')}</strong></div><div><small>{tx('\uAC00\uC7A5 \uB9CE\uC740 \uC804\uD615','Most frequent stage')}</small><strong>{busiestStage?.count ? busiestStage.name : '?'}</strong></div></div></> : <p className="activity-load-empty">{tx('\uC120\uD0DD\uD55C \uAE30\uAC04\uC5D0 \uB9C8\uAC10\u00B7\uC778\uC801\uC131\u00B7\uBA74\uC811 \uC77C\uC815\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.','No deadline, aptitude test, or interview events in this period.')}</p>}</section>
              <section className="activity-detail-card activity-category-card"><h2>{tx('\uBC94\uB840\uBCC4 \uC77C\uC815 \uD1B5\uACC4','Events by category')}</h2><div className="category-stat-layout"><div className="category-stat-list">{categories.map(item => { const count = activityEvents.filter(event => event.category === item.name).length; const selected = selectedActivityCategory === item.name; return <button type="button" className={`activity-load-row category-stat-select ${selected ? 'selected' : ''}`} key={item.name} aria-pressed={selected} onClick={() => setSelectedActivityCategory(selected ? null : item.name)}><span><i style={{backgroundColor:item.color}}/>{item.name}</span><strong>{count}<small>{activityEvents.length ? `${Math.round(count / activityEvents.length * 100)}%` : '0%'}</small></strong></button>})}</div><div className="category-stat-chart" role="group" aria-label={tx('\uBC94\uB840\uBCC4 \uC77C\uC815 \uAC74\uC218 \uADF8\uB798\uD504','Event counts by category chart')}>{categories.map(item => { const count = activityEvents.filter(event => event.category === item.name).length; const maximum = Math.max(1, ...categories.map(category => activityEvents.filter(event => event.category === category.name).length)); const selected = selectedActivityCategory === item.name; return <button type="button" className={`category-stat-bar-column ${selected ? 'selected' : ''}`} key={item.name} aria-label={`${item.name}: ${count}`} aria-pressed={selected} onClick={() => setSelectedActivityCategory(selected ? null : item.name)}><strong>{count}</strong><span><i style={{height:`${Math.max(4, count / maximum * 100)}%`,backgroundColor:item.color}}/></span><small>{item.name}</small></button>})}</div></div></section><section className="activity-detail-card activity-category-detail-card"><h2>{tx('\uBC94\uB840\uBCC4 \uC77C\uC815 \uC0C1\uC138','Category event details')}</h2>{selectedCategoryInfo ? <><div className="category-detail-selected"><i style={{backgroundColor:selectedCategoryInfo.color}}/>{selectedCategoryInfo.name}<strong>{selectedCategoryEvents.length}{tx('\uAC74',' events')}</strong><button type="button" onClick={() => setSelectedActivityCategory(null)}>{tx('\uC120\uD0DD \uD574\uC81C','Clear')}</button></div>{selectedCategoryEvents.length ? <div className="category-detail-events category-detail-selected-events">{selectedCategoryEvents.map(event => <article key={event.id}><time>{new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(event.start))}</time><strong>{event.title}</strong>{event.company && <small>{event.company}</small>}</article>)}</div> : <p className="category-detail-empty">{tx('\uC120\uD0DD\uD55C \uAE30\uAC04\uC5D0 \uD574\uB2F9 \uBC94\uB840 \uC77C\uC815\uC774 \uC5C6\uC2B5\uB2C8\uB2E4.','No events in this category for the selected period.')}</p>}</> : <p className="category-detail-empty">{tx('\uBC94\uB840\uBCC4 \uC77C\uC815 \uD1B5\uACC4\uC5D0\uC11C \uBC94\uB840\uB97C \uC120\uD0DD\uD558\uBA74 \uC0C1\uC138 \uC77C\uC815\uC774 \uD45C\uC2DC\uB429\uB2C8\uB2E4.','Select a category in the statistics to view its events.')}</p>}</section></div>
          </>}
        </>}
       </main> : page === 'gpt' ? <GPTPage locale={locale}/> : page === 'notes' ? <main className="memo-page" id="notes">
        {!memoDocumentUrl && <div className="memo-page-heading"><span className="memo-doc-required"><AlertTriangle size={14}/>{tx('Google Docs \uC5F0\uACB0 \uD544\uC694','Connect Google Docs')}</span></div>}
        <div className="memo-layout">
          <div className="memo-compose-column">
            <form className="memo-editor-card" onSubmit={saveMemo}>
              <h2>{editingMemoId ? tx('메모 편집','Edit memo') : tx('새 메모','New memo')}</h2>
              <label>{tx('제목','Title')}<input value={memoTitle} onChange={event => setMemoTitle(event.target.value)} maxLength={200} required/></label>
              <label>{tx('날짜와 시간','Date and time')}<input type="datetime-local" value={memoScheduledAt} onChange={event => setMemoScheduledAt(event.target.value)} required/></label>
              <label className="memo-content-label">{tx('메모 내용','Memo')}<textarea value={memoContent} onChange={event => setMemoContent(event.target.value)} maxLength={4000} required/></label>
              <div className="memo-editor-actions"><small>{memoContent.length} / 4000</small>{editingMemoId && <button type="button" className="memo-delete-button" onClick={() => void deleteMemo(editingMemoId)} aria-label={tx('메모 삭제','Delete memo')} title={tx('메모 삭제','Delete memo')}><Trash2 size={17}/></button>}{editingMemoId && <button type="button" className="outline-button" onClick={() => { setEditingMemoId(null); setMemoTitle(''); setMemoContent('') }}>{tx('취소','Cancel')}</button>}<button className="primary-button" type="submit" disabled={!memoDocumentUrl}>{editingMemoId ? tx('수정 저장','Save changes') : tx('메모 추가','Add memo')}</button></div>
            </form>
            <section className="memo-mini-calendar">
              <div className="memo-mini-heading"><h2>{new Intl.DateTimeFormat(en ? 'en-US' : 'ko-KR',{year:'numeric',month:'long'}).format(memoMonth)}</h2><div><button className="icon-button" onClick={() => setMemoMonth(new Date(memoMonth.getFullYear(),memoMonth.getMonth()-1,1))} aria-label={tx('이전 달','Previous month')}><ChevronLeft size={16}/></button><button className="icon-button" onClick={() => setMemoMonth(new Date(memoMonth.getFullYear(),memoMonth.getMonth()+1,1))} aria-label={tx('다음 달','Next month')}><ChevronRight size={16}/></button></div></div>
              <div className="memo-mini-grid">{(en ? ['S','M','T','W','T','F','S'] : ['일','월','화','수','목','금','토']).map((day,index)=><span className={index===0?'sunday':index===6?'saturday':''} key={`${day}-${index}`}>{day}</span>)}{Array.from({length:Math.ceil((new Date(memoMonth.getFullYear(),memoMonth.getMonth(),1).getDay()+new Date(memoMonth.getFullYear(),memoMonth.getMonth()+1,0).getDate())/7)*7},(_,index)=>{const offset=new Date(memoMonth.getFullYear(),memoMonth.getMonth(),1).getDay();const day=index-offset+1;const inMonth=day>0&&day<=new Date(memoMonth.getFullYear(),memoMonth.getMonth()+1,0).getDate();const date=inMonth?new Date(memoMonth.getFullYear(),memoMonth.getMonth(),day):null;const selectedDate=memoScheduledAt.slice(0,10);const dateKey=date?localDate(date):'';const hasMemo=memos.some(item=>item.scheduledAt.slice(0,10)===dateKey);return <button type="button" key={index} disabled={!inMonth} className={`${dateKey===selectedDate?'selected':''} ${hasMemo?'has-memo':''} ${index%7===0?'sunday':''} ${index%7===6?'saturday':''}`} onClick={()=>{if(!date)return;const current=new Date(memoScheduledAt);const selected=new Date(date.getFullYear(),date.getMonth(),date.getDate(),current.getHours(),current.getMinutes());setMemoScheduledAt(`${localDate(selected)}T${pad(selected.getHours())}:${pad(selected.getMinutes())}`)}}>{inMonth?day:''}</button>})}</div>
            </section>
          </div>
          <section className="memo-list-card"><div className="memo-list-heading"><h2>{tx('메모','Notes')} <span>{memos.length}{tx('개','')}</span></h2><span>{tx('일정일 순','By scheduled date')}</span></div>
            {memos.length===0?<p className="memo-empty">{tx('저장된 메모가 없습니다.','No saved memos.')}</p>:<div className="memo-list">{[...memos].sort((a,b)=>a.scheduledAt.localeCompare(b.scheduledAt)).map(item=><article className="memo-list-item" key={item.id}><div className="memo-list-item-main"><time>{new Intl.DateTimeFormat(en?'en-US':'ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(item.scheduledAt))}</time><h3>{item.title}</h3><p>{item.content}</p><small>{tx('작성(편집)','Created / edited')}: {new Intl.DateTimeFormat(en?'en-US':'ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(item.updatedAt))}</small></div><button className="icon-button" onClick={()=>editMemo(item)} aria-label={tx('메모 편집','Edit memo')} title={tx('메모 편집','Edit memo')}><Pencil size={16}/></button></article>)}</div>}
          </section>
        </div>
       </main> : <main className="workspace">
        <section className="calendar-panel" id="calendar">
          <div className="calendar-heading"><div className="calendar-heading-meta"><div className="calendar-title"><p className="eyebrow">{tx('일정 관리', 'SCHEDULE')}</p><h2>{view === 'week' ? <>{shortMonth}<span className="calendar-week-label">{tx(`${weekOfMonth}주차`, `Week ${weekOfMonth}`)}</span></> : calendarTitle}</h2></div>
            <div className="calendar-legend">{categories.filter(item => item.name !== '기타').map(item => <span key={item.name}><i className="dot" style={{ backgroundColor: item.color }} />{tx(item.name, item.name === '개인' ? 'Personal' : item.name === '커리어' ? 'Career' : item.name)}</span>)}</div></div><div className="calendar-actions"><div className="calendar-tools"><span className="tool-icon-wrap"><button className="tool-icon-button" onClick={() => setUtilityModal('date')} aria-label={tx('날짜 계산','Date calculator')} aria-describedby="date-calculator-tooltip"><Calculator size={17}/></button><span id="date-calculator-tooltip" className="tool-tooltip">{tx('날짜 계산','Date calculator')}</span></span><span className="tool-icon-wrap"><button className="tool-icon-button" onClick={() => setUtilityModal('print')} aria-label={tx('캘린더 인쇄','Print calendar')} aria-describedby="print-calendar-tooltip"><Printer size={17}/></button><span id="print-calendar-tooltip" className="tool-tooltip">{tx('캘린더 인쇄','Print calendar')}</span></span><span className="tool-icon-wrap"><button className="today-button" onClick={() => setActiveDate(new Date(today.getFullYear(), today.getMonth(), today.getDate()))} aria-label={tx('오늘로 이동','Go to today')} aria-describedby="go-to-today-tooltip"><CalendarDays size={16}/></button><span id="go-to-today-tooltip" className="tool-tooltip">{tx('오늘로 이동','Go to today')}</span></span></div><div className="period-nav"><button className="icon-button" onClick={() => shiftPeriod(-1)} aria-label={tx('이전', 'Previous')}><ChevronLeft size={18} /></button><button className="icon-button" onClick={() => shiftPeriod(1)} aria-label={tx('다음', 'Next')}><ChevronRight size={18} /></button></div><div className="view-switch">{(['year','month','week','day'] as const).map(mode => <button key={mode} className={view === mode ? 'selected' : ''} onClick={() => setView(mode)}>{mode === 'year' ? tx('연간','Year') : mode === 'month' ? tx('월간','Month') : mode === 'week' ? tx('주간','Week') : tx('일간','Day')}</button>)}</div><button className="primary-button calendar-add" onClick={() => openCreate(activeDate)} aria-label={tx('새 일정','New event')} title={tx('새 일정','New event')}><Plus size={16}/></button></div>
          </div>
          
          <div className="calendar-body">{view === 'year' ? <YearOverview year={activeDate.getFullYear()} events={events} locale={locale} weekStartsOn={weekStartIndex} onSelectMonth={month => { setActiveDate(new Date(activeDate.getFullYear(), month, 1)); setView('month') }} /> : view === 'list' ? <div className="calendar-event-list">{sortedEvents.filter(item => { const date = dateFrom(item.start.slice(0, 10)); return date.getFullYear() === activeDate.getFullYear() && date.getMonth() === activeDate.getMonth() }).map(item => <button type="button" className="calendar-event-list-row" key={item.id} onClick={() => { setActiveDate(dateFrom(item.start.slice(0, 10))); setView('day') }}><time>{fmtDay(dateFrom(item.start.slice(0, 10)), { month: 'short', day: 'numeric', weekday: 'short' })} · {fmtHour(item.start)}</time><i style={{ backgroundColor: categories.find(category => category.name === item.category)?.color ?? '#2F6DCC' }}/><strong>{item.title}</strong><span>{item.category}</span></button>)}</div> : <div className={`calendar-grid ${view} ${view === 'month' ? `month-${visibleDates.length / 7}` : ''}`}>
            {view !== 'day' && calendarWeekdayLabels.map((label, i) => { const weekdayIndex = (weekViewStart + i) % 7; return <div key={`${label}-${i}`} className={`weekday ${weekdayIndex === 0 ? 'sunday' : weekdayIndex === 6 ? 'saturday' : ''}`}>{label}</div> })}
            {visibleDates.map(date => {
              const key = localDate(date); const dayEvents = sortedEvents.filter(item => item.start.slice(0, 10) === key); const holiday = holidayMap[key]
              return <button key={key} className={`date-cell ${view === 'month' && date.getMonth() !== activeDate.getMonth() ? 'muted-day' : ''} ${key === todayKey ? 'is-today' : ''} ${key === localDate(activeDate) ? 'is-selected' : ''} ${date.getDay() === 0 ? 'sunday-cell' : ''} ${date.getDay() === 6 ? 'saturday-cell' : ''} ${holiday ? 'holiday-cell' : ''}`} onClick={() => view === 'month' ? (setActiveDate(date), setView('day')) : openCreate(date)}>
                <span className="date-number">{view === 'month' ? date.getDate() : fmtDay(date, { month: 'short', day: 'numeric' })}</span>
                {holiday && <span className="holiday-label">{holiday}</span>}
                 <span className="cell-events">{dayEvents.map(event => <span key={event.id} className="event-chip" style={{ '--event-color': categories.find(item => item.name === event.category)?.color ?? '#2F6DCC' } as CSSProperties} onClick={e => { e.stopPropagation(); if (view === 'day') openEdit(event); else { setActiveDate(dateFrom(event.start.slice(0, 10))); setView('day') } }}><time>{fmtHour(event.start)}</time><b>{event.title}</b></span>)}</span>
                {view === 'month' && <span className="cell-add">+</span>}
              </button>
            })}
          </div>}</div>
        </section>

      </main>}
       {formOpen && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setFormOpen(false) }}><section className="event-modal" role="dialog" aria-modal="true" aria-labelledby="event-form-title"><div className="modal-heading"><div><p className="eyebrow">{editing ? tx('일정 편집','EDIT EVENT') : tx('새 일정','NEW EVENT')}</p><h2 id="event-form-title">{editing ? tx('일정 수정','Edit event') : tx('일정 등록','Create an event')}</h2></div><button className="icon-button" onClick={() => setFormOpen(false)} aria-label={tx('닫기','Close')}><X size={19}/></button></div><form onSubmit={saveEvent} className="event-form"><label className="form-full">{tx('일정 이름','Event title')}<input required autoFocus value={title} onChange={e=>setTitle(e.target.value)} placeholder={tx('예: 포트폴리오 검토','e.g. Review portfolio')}/></label><label>{tx('시작','Starts')}<input type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/></label><label>{tx('종료','Ends')}<input type="datetime-local" required value={end} onChange={e=>setEnd(e.target.value)}/></label><label>{tx('분류','Category')}<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(item=><option key={item.name} value={item.name}>{tx(item.name, item.name === '개인' ? 'Personal' : item.name === '커리어' ? 'Career' : item.name)}</option>)}</select></label><label>{tx('장소','Location')}<input value={location} onChange={e=>setLocation(e.target.value)} placeholder={tx('장소 또는 온라인','Place or online')}/></label><fieldset className="event-career-fields"><legend>{tx('채용 정보 (선택)','Recruitment details (optional)')}</legend><label>{tx('산업','Industry')}<input value={eventIndustry} onChange={e=>setEventIndustry(e.target.value)} /></label><label>{tx('회사','Company')}<input value={eventCompany} onChange={e=>setEventCompany(e.target.value)} /></label><label>{tx('공고','Job posting')}<input value={eventPosting} onChange={e=>setEventPosting(e.target.value)} /></label><label>{tx('직무','Role')}<input value={eventRole} onChange={e=>setEventRole(e.target.value)} /></label><label>{tx('전형 단계','Stage')}<select value={eventStage} onChange={e=>setEventStage(e.target.value)}><option value="">{tx('선택 안 함','Not set')}</option>{['지원','서류 마감','인적성','면접','최종 발표'].map(stage=><option key={stage} value={stage}>{tx(stage, stage === '지원' ? 'Applied' : stage === '서류 마감' ? 'Application deadline' : stage === '인적성' ? 'Aptitude test' : stage === '면접' ? 'Interview' : 'Final result')}</option>)}</select></label><label>{tx('결과','Outcome')}<select value={eventOutcome} onChange={e=>setEventOutcome(e.target.value as EventItem['outcome'])}><option value="pending">{tx('진행 중','In progress')}</option><option value="passed">{tx('합격','Passed')}</option><option value="rejected">{tx('불합격','Rejected')}</option><option value="accepted">{tx('최종 합격','Accepted')}</option></select></label></fieldset><label className="form-full">{tx('메모','Notes')}<textarea rows={3} value={notes} onChange={e=>setNotes(e.target.value)} placeholder={tx('준비할 내용이나 기억할 일을 적어주세요.','Add notes or reminders.')}/></label><div className="modal-footer">{editing && <button type="button" className="delete-button" onClick={()=>deleteEvent(editing.id)}>{tx('일정 삭제','Delete event')}</button>}<span/><button type="button" className="outline-button" onClick={() => setFormOpen(false)}>{tx('취소','Cancel')}</button><button className="primary-button" type="submit">{tx('저장하기','Save event')}</button></div></form></section></div>}
       {loginOpen && <div className="modal-backdrop login-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) { setLoginOpen(false); setLegalPage(null) } }}><section className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="login-title">{legalPage ? <div className="legal-copy"><div className="legal-title-row"><button className="legal-back" onClick={() => setLegalPage(null)}>{tx('로그인으로 돌아가기','Back to sign in')}</button><button className="icon-button login-close" onClick={() => { setLoginOpen(false); setLegalPage(null) }} aria-label={tx('닫기','Close')}><X size={18}/></button></div><h2>{legalPage === 'terms' ? tx('이용약관','Terms of service') : tx('개인정보처리방침','Privacy policy')}</h2>{legalPage === 'terms' ? <><p>{tx('Career Control은 개인 일정과 취업 준비 일정을 등록하고 관리하는 서비스입니다.','Career Control helps you manage personal and career schedules.')}</p><p>{tx('사용자는 본인 계정으로 일정과 메모를 등록, 수정, 삭제할 수 있습니다.','You can create, edit, and delete your own events and notes.')}</p><p>{tx('Google Docs 및 Google Sheets 연동은 사용자가 동의하고 문서를 등록한 경우에 제공됩니다.','Google Docs and Sheets features are available after you grant access and register a document.')}</p></> : <><p>{tx('아이디와 비밀번호 정보는 브라우저에 저장되며 비밀번호는 PBKDF2 방식으로 해시 처리됩니다.','Local account IDs are stored in this browser; passwords are protected with PBKDF2 hashing.')}</p><p>{tx('일정, 분류, 환경 설정은 브라우저 저장소에 보관됩니다. Google 연동을 사용하면 승인된 계정으로 문서에 접근합니다.','Events, categories, and preferences are stored in this browser. Google features access documents through your authorized account.')}</p><p>{tx('GPT 기능을 이용하면 사용자가 작성한 메시지가 OpenAI로 전송되어 응답을 생성합니다.','When you use GPT, your messages are sent to OpenAI to generate responses.')}</p></>}</div> : <><div className="login-content"><div className="login-title-row"><h1 id="login-title">{authMode === 'login' ? tx('로그인','Sign in') : tx('회원가입','Create account')}</h1><button className="icon-button login-close" onClick={() => { setLoginOpen(false); setLegalPage(null); setAuthMessage('') }} aria-label={tx('닫기','Close')}><X size={18}/></button></div><form className="credential-form" onSubmit={submitLocalAuth}><label>{tx('아이디','ID')}<span className="credential-input-help"><input autoComplete="username" value={authId} onChange={event => setAuthId(event.target.value.replace(/[^A-Za-z]/g, ''))} pattern="[A-Za-z]+" required/><button type="button" className="credential-help-button" onClick={() => setOpenAuthHelp(openAuthHelp === 'id' ? null : 'id')} aria-expanded={openAuthHelp === 'id'} data-open={openAuthHelp === 'id'} data-tooltip={tx('아이디는 영문자만 입력할 수 있어요.','Use English letters only for the ID.')} aria-label={tx('아이디 안내','ID requirements')}>?</button></span></label><label>{tx('비밀번호','Password')}<span className="credential-input-help"><input autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} type={showAuthPassword ? 'text' : 'password'} value={authPassword} onChange={event => setAuthPassword(event.target.value)} minLength={6} required/><button type="button" className="credential-visibility-button" onClick={() => setShowAuthPassword(value => !value)} aria-label={showAuthPassword ? 'Hide password' : 'Show password'}>{showAuthPassword ? <EyeOff size={15}/> : <Eye size={15}/>}</button><button type="button" className="credential-help-button" onClick={() => setOpenAuthHelp(openAuthHelp === 'password' ? null : 'password')} aria-expanded={openAuthHelp === 'password'} data-open={openAuthHelp === 'password'} data-tooltip={tx('영문·숫자·기호를 포함해 6자 이상 입력하세요.','Use at least 6 characters with a letter, number, and symbol.')} aria-label={tx('비밀번호 안내','Password requirements')}>?</button></span></label>{authMode === 'signup' && <label>{tx('비밀번호 확인','Confirm password')}<input type={showAuthPassword ? 'text' : 'password'} value={authPasswordConfirm} onChange={event => setAuthPasswordConfirm(event.target.value)} required/></label>}{authMessage && <p className="auth-message" role="alert">{authMessage}</p>}<button className="primary-button credential-submit" type="submit">{authMode === 'login' ? tx('로그인','Sign in') : tx('회원가입','Create account')}</button></form><div className="login-provider-actions"><button className="google-login-button" onClick={() => void signInWithProvider('google')} disabled={authBusy}><span className="google-g">G</span>{authBusy ? tx('로그인 중…','Signing in…') : tx('Google로 시작하기','Continue with Google')}</button></div><button className="auth-mode-toggle" onClick={() => { setAuthMode(authMode === 'login' ? 'signup' : 'login'); setAuthMessage('') }}>{authMode === 'login' ? tx('계정이 없으신가요? 회원가입','No account? Sign up') : tx('이미 계정이 있으신가요? 로그인','Already registered? Sign in')}</button></div><div className="login-legal"><button onClick={() => setLegalPage('terms')}>{tx('이용약관','Terms of service')}</button><button onClick={() => setLegalPage('privacy')}>{tx('개인정보처리방침','Privacy policy')}</button></div><p className="login-copyright">Copyright © Career Control</p></>}</section></div>}
        {utilityModal === 'date' && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setUtilityModal(null) }}><section className="utility-modal date-calculator" role="dialog" aria-modal="true" aria-labelledby="date-calculator-title"><div className="utility-heading"><h2 id="date-calculator-title">{tx('날짜 계산','Date calculator')}</h2><button className="icon-button" onClick={() => setUtilityModal(null)} aria-label={tx('닫기','Close')}><X size={18}/></button></div><p className="utility-description">{tx('기준일을 선택하고 날짜 간격을 계산하세요.','Choose a base date and calculate date intervals.')}</p><label className="calc-base-row"><strong>{tx('기준일','Base date')}</strong><input type="date" value={calcBaseDate} onChange={event => setCalcBaseDate(event.target.value)}/><span>{tx(`오늘 기준 ${Math.abs(calcDistanceToday)}일 ${calcDistanceToday >= 0 ? '전' : '후'}`,`${Math.abs(calcDistanceToday)} days ${calcDistanceToday >= 0 ? 'ago' : 'from now'}`)}</span></label><div className="calc-question"><span>{tx('기준일로부터 며칠 뒤인가요?','How many days after the base date?')}</span><input type="number" step="1" value={calcDays} onChange={event => setCalcDays(event.target.value)} placeholder="0"/><strong>{calcResultDate ? localDate(calcResultDate) : '-'}</strong></div><div className="calc-question"><span>{tx('기준일부터 오늘까지','From the base date to today')}</span><strong>{Math.abs(calcDistanceToday)} {tx('일','days')}</strong></div><div className="calc-result"><b>{tx('계산일','Calculation date')}</b><span>{calcResultDate ? localDate(calcResultDate) : calcBaseDate}</span></div><div className="utility-footer"><button className="outline-button" onClick={() => setUtilityModal(null)}>{tx('닫기','Close')}</button></div></section></div>}
       {utilityModal === 'print' && <div className="modal-backdrop print-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setUtilityModal(null) }}><section className={`utility-modal print-dialog ${printOrientation}`} role="dialog" aria-modal="true" aria-labelledby="print-title"><style>{`@page { size: ${printOrientation}; margin: 12mm; }`}</style><div className="utility-heading"><h2 id="print-title">{tx('캘린더 인쇄하기','Print calendar')}</h2><button className="icon-button no-print" onClick={() => setUtilityModal(null)} aria-label={tx('닫기','Close')}><X size={18}/></button></div><div className="print-preview"><div className="print-preview-sheet"><div className="preview-title"><strong>{printLayout === 'month' ? fmtMonth.format(printMonthAnchor) : `${printStart} - ${printEnd}`}</strong><small>Career Control</small></div>{printLayout === 'month' ? <div className="preview-month-grid">{(en ? ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'] : ['일','월','화','수','목','금','토']).map((day, i) => <b className={i === 0 ? 'sunday' : i === 6 ? 'saturday' : ''} key={day}>{day}</b>)}{printMonthCells.map(date => { const key = localDate(date); const eventsOnDate = printContent === 'holidays' ? [] : sortedEvents.filter(item => item.start.slice(0,10) === key && key >= printStart && key <= printEnd); return <div key={key} className={`${date.getMonth() === printMonthAnchor.getMonth() ? '' : 'preview-muted'} ${date.getDay() === 0 || holidayMap[key] ? 'sunday' : date.getDay() === 6 ? 'saturday' : ''}`}><strong>{date.getDate()}</strong>{printContent !== 'events' && holidayMap[key] && <small>{holidayMap[key]}</small>}{eventsOnDate.slice(0,2).map(item => <small key={item.id}>{item.title}</small>)}</div>})}</div> : <div className="preview-list">{printContent !== 'holidays' && sortedEvents.filter(item => item.start.slice(0,10) >= printStart && item.start.slice(0,10) <= printEnd).map(item => <div key={item.id}><time>{item.start.slice(0,16).replace('T',' ')}</time><strong>{item.title}</strong><span>{item.category}</span></div>)}{printContent !== 'events' && Object.entries(holidayMap).filter(([key]) => key >= printStart && key <= printEnd).map(([key,name]) => <div key={key}><time>{key}</time><strong>{name}</strong><span>{tx('공휴일','Holiday')}</span></div>)}</div>}</div></div><div className="print-options"><fieldset><legend>{tx('인쇄 항목','Items')}</legend>{(['all','events','holidays'] as const).map(item => <label key={item}><input type="radio" name="print-content" checked={printContent === item} onChange={() => setPrintContent(item)}/>{item === 'all' ? tx('전체','All') : item === 'events' ? tx('일정만','Events only') : tx('공휴일만','Holidays only')}</label>)}</fieldset><fieldset><legend>{tx('레이아웃','Layout')}</legend>{(['day','week','month','list'] as const).map(mode => <label key={mode}><input type="radio" name="print-layout" checked={printLayout === mode} onChange={() => setPrintLayout(mode)}/>{mode === 'day' ? tx('일간','Day') : mode === 'week' ? tx('주간','Week') : mode === 'month' ? tx('월간','Month') : tx('목록','List')}</label>)}</fieldset><fieldset><legend>{tx('날짜 범위','Date range')}</legend><input type="date" value={printStart} onChange={event => setPrintStart(event.target.value)}/><span>-</span><input type="date" value={printEnd} onChange={event => setPrintEnd(event.target.value)}/></fieldset><fieldset><legend>{tx('용지 방향','Orientation')}</legend><label><input type="radio" name="print-orientation" checked={printOrientation === 'landscape'} onChange={() => setPrintOrientation('landscape')}/>{tx('가로','Landscape')}</label><label><input type="radio" name="print-orientation" checked={printOrientation === 'portrait'} onChange={() => setPrintOrientation('portrait')}/>{tx('세로','Portrait')}</label></fieldset></div><div className="utility-footer no-print"><button className="outline-button" onClick={() => setUtilityModal(null)}>{tx('닫기','Close')}</button><button className="primary-button" onClick={() => window.print()}>{tx('인쇄하기','Print')}</button></div></section></div>}
      {notice && <div role="status" className="toast">{notice}</div>}
    </div>
  )
}
