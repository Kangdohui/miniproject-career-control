import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { FilePlus2, Search, X } from 'lucide-react'
import type { DemoEvent } from '../data/demo/events'
import './ApplicationsPage.css'

type AppEvent = DemoEvent
type Memo = { id: string; title: string; content: string; scheduledAt: string; updatedAt: string }
type Stage = 'interest' | 'applied' | 'aptitude' | 'first' | 'second' | 'offer'
type Application = { id: string; company: string; role: string; industry: string; posting: string; stage: Stage; appliedAt: string; deadline: string }
const storageKey = 'career-control-applications-v1'
const stageList: { id: Stage; label: string }[] = [
  { id:'interest', label:'관심공고' }, { id:'applied', label:'서류제출' }, { id:'aptitude', label:'인적성' },
  { id:'first', label:'1차면접' }, { id:'second', label:'2차면접' }, { id:'offer', label:'최종합격' },
]
const stageRank: Record<Stage, number> = { interest:0, applied:1, aptitude:2, first:3, second:4, offer:5 }
const parseStage = (value = ''): Stage => value.includes('최종') || value.includes('입사') ? 'offer' : value.includes('2차') ? 'second' : value.includes('1차') || value.includes('면접') ? 'first' : value.includes('인적성') ? 'aptitude' : value.includes('서류') || value.includes('지원') ? 'applied' : 'interest'
const dateLabel = (value: string) => value ? new Intl.DateTimeFormat('ko-KR',{month:'short',day:'numeric'}).format(new Date(`${value}T12:00:00`)) : ''

export default function ApplicationsPage({ events, setEvents, memos, openCalendar, tx }: { events: AppEvent[]; setEvents: (updater: (current: AppEvent[]) => AppEvent[]) => void; memos: Memo[]; openCalendar: () => void; tx: (korean: string, english: string) => string }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Stage | 'all'>('all')
  const [view, setView] = useState<'board'|'list'>('board')
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [memoCompany, setMemoCompany] = useState<string | null>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [jobText, setJobText] = useState('')
  const [form, setForm] = useState({ company:'', role:'', industry:'', posting:'', deadline:'' })
  const [apps, setApps] = useState<Application[]>(() => {
    try {
      const stored = localStorage.getItem(storageKey)
      if (stored) return JSON.parse(stored) as Application[]
    } catch { /* use calendar records */ }
    const base = events.filter(event => event.id.startsWith('demo-application-') || (event.company && event.posting && event.stage === '관심공고'))
    const initial = base.map(event => {
      const history = events.filter(row => row.company === event.company && row.posting === event.posting)
      const latestStage = history.reduce<Stage>((current, row) => {
        const next = parseStage(row.stage)
        return stageRank[next] > stageRank[current] ? next : current
      }, 'interest')
      return { id:event.id, company:event.company || event.title, role:event.role || '', industry:event.industry || '', posting:event.posting || '', stage:latestStage, appliedAt:event.start.slice(0,10), deadline:'' }
    })
    return initial
  })
  const persist = (next: Application[]) => { setApps(next); localStorage.setItem(storageKey, JSON.stringify(next)) }
  const filtered = useMemo(() => apps.filter(app => (filter === 'all' || app.stage === filter) && `${app.company} ${app.role} ${app.industry} ${app.posting}`.toLowerCase().includes(query.toLowerCase())), [apps, filter, query])
  const move = (app: Application, stage: Stage) => {
    const next = apps.map(item => item.id === app.id ? { ...item, stage } : item)
    persist(next)
    setEvents(current => current.map(event => event.id === app.id ? { ...event, stage:stageList.find(item=>item.id===stage)?.label } : event))
  }
  const parseJob = () => {
    const text = jobText.trim()
    let urlCompany = ''; let urlRole = ''; let urlPosting = ''
    try { const url = new URL(text); urlCompany = url.hostname.replace(/^www\./,'').split('.')[0].replace(/[-_]/g,' '); const slug = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) || '').replace(/[-_]+/g,' '); urlRole = slug; urlPosting = slug } catch { /* parse pasted job text */ }
    const company = text.match(/(?:회사명|기업명|회사|기업)\s*[:：]\s*([^\n,]+)/)?.[1]?.trim() || text.match(/^([^\n|]+?)(?:\s*[|｜-]\s*|\s{2,})/)?.[1]?.trim() || urlCompany
    const role = text.match(/(?:직무|모집분야|포지션)\s*[:：]\s*([^\n,]+)/)?.[1]?.trim() || urlRole
    const industry = text.match(/(?:산업|업종)\s*[:：]\s*([^\n,]+)/)?.[1]?.trim() || ''
    const posting = text.match(/(?:공고명|채용명)\s*[:：]\s*([^\n]+)/)?.[1]?.trim() || urlPosting
    const rawDate = text.match(/(?:마감|접수마감|서류마감)\s*[:：]?\s*(20\d{2})[./년 -]\s*(\d{1,2})[./월 -]\s*(\d{1,2})/) 
    const deadline = rawDate ? `${rawDate[1]}-${rawDate[2].padStart(2,'0')}-${rawDate[3].padStart(2,'0')}` : ''
    setForm(current => ({ ...current, company, role, industry, posting:posting || current.posting, deadline }))
  }
  const addApplication = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const id = crypto.randomUUID()
    const now = new Date(); const todayString = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`
    const start = form.deadline ? `${form.deadline}T23:00` : `${todayString}T09:00`
    const end = form.deadline ? `${form.deadline}T23:59` : `${todayString}T10:00`
    const app: Application = { id, ...form, stage:'interest', appliedAt:todayString }
    persist([app,...apps])
    setEvents(current => [{ id, title:`${form.company} ${form.deadline ? '서류 마감' : (form.posting || form.role)}`, start, end, category:'지원', notes:jobText, location:'', company:form.company, role:form.role, industry:form.industry, posting:form.posting || form.role, stage:form.deadline ? '서류 마감' : '관심공고', outcome:'pending' }, ...current])
    setForm({company:'',role:'',industry:'',posting:'',deadline:''}); setJobText(''); setPasteOpen(false)
  }
  const [todayTimestamp] = useState(() => { const current = new Date(); current.setHours(0,0,0,0); return current.getTime() })
  const daysLeft = (date: string) => Math.ceil((Date.parse(`${date}T00:00:00`)-todayTimestamp)/86400000)
  const matchingMemos = memoCompany ? memos.filter(memo => `${memo.title} ${memo.content}`.toLowerCase().includes(memoCompany.toLowerCase())) : []
  const stageLabel = (stage: Stage) => tx(stageList.find(item => item.id === stage)?.label ?? '', ({interest:'Interested',applied:'Applied',aptitude:'Aptitude test',first:'First interview',second:'Second interview',offer:'Offer'} as Record<Stage,string>)[stage])

  return <main className="applications-page">
    <header className="applications-header"><div><span className="eyebrow">APPLICATION TRACKER</span><h1>{tx('지원 현황','Applications')}</h1></div><div className="applications-actions"><button type="button" className="outline-button" onClick={openCalendar}>{tx('일정','Calendar')}</button><button type="button" className="primary-button" onClick={()=>setPasteOpen(value=>!value)}><FilePlus2 size={16}/>{tx('공고 등록','Add posting')}</button></div></header>
    <div className="applications-toolbar"><div className="applications-search"><Search size={16}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder={tx('회사, 직무, 공고 검색','Search company, role, posting')}/></div><select value={filter} onChange={event=>setFilter(event.target.value as Stage|'all')}><option value="all">{tx('전체 단계','All stages')}</option>{stageList.map(stage=><option key={stage.id} value={stage.id}>{stageLabel(stage.id)}</option>)}</select><div className="applications-view-toggle"><button className={view==='board'?'selected':''} onClick={()=>setView('board')}>{tx('보드','Board')}</button><button className={view==='list'?'selected':''} onClick={()=>setView('list')}>{tx('목록','List')}</button></div><strong>{filtered.length}<small> / {apps.length}</small></strong></div>
    {pasteOpen && <form className="application-import" onSubmit={addApplication}><div className="application-import-top"><strong>채용 공고</strong><button type="button" className="icon-button" onClick={()=>setPasteOpen(false)} aria-label="닫기"><X size={16}/></button></div><textarea value={jobText} onChange={event=>setJobText(event.target.value)} placeholder="공고 텍스트 또는 URL"/><div className="application-parse-row"><button type="button" className="outline-button" onClick={parseJob} disabled={!jobText.trim()}>정보 추출</button></div><div className="application-fields"><input placeholder="회사명" value={form.company} onChange={event=>setForm({...form,company:event.target.value})} required/><input placeholder="직무" value={form.role} onChange={event=>setForm({...form,role:event.target.value})}/><input placeholder="산업" value={form.industry} onChange={event=>setForm({...form,industry:event.target.value})}/><input placeholder="공고명" value={form.posting} onChange={event=>setForm({...form,posting:event.target.value})}/><label>마감일<input type="date" value={form.deadline} onChange={event=>setForm({...form,deadline:event.target.value})}/></label></div><button className="primary-button" type="submit">등록</button></form>}
    {view==='board' ? <div className="application-board">{stageList.map(stage=>{const items=filtered.filter(app=>app.stage===stage.id);return <section className="application-lane" key={stage.id} onDragOver={event=>event.preventDefault()} onDrop={()=>{const app=apps.find(item=>item.id===draggingId);if(app)move(app,stage.id);setDraggingId(null)}}><header><strong>{stageLabel(stage.id)}</strong><span>{items.length}</span></header><div className="application-lane-cards">{items.map(app=><article className="application-card" key={app.id} draggable onDragStart={()=>setDraggingId(app.id)}><div className="application-card-top"><span>{app.industry || tx('지원','Application')}</span><button type="button" className="memo-link" onClick={()=>setMemoCompany(app.company)}>{tx('메모','Notes')}</button></div><h2>{app.company}</h2><p>{app.role || app.posting}</p><small>{app.posting}</small>{app.deadline && <time className={daysLeft(app.deadline)<=3?'deadline-soon':''}>{daysLeft(app.deadline)<0?tx('마감','Closed'):daysLeft(app.deadline)===0?'D-Day':`D-${daysLeft(app.deadline)}` } · {dateLabel(app.deadline)}</time>}<select aria-label={`${app.company} ${tx('단계 이동','move stage')}`} value={app.stage} onChange={event=>move(app,event.target.value as Stage)}>{stageList.map(item=><option key={item.id} value={item.id}>{stageLabel(item.id)}</option>)}</select></article>)}</div></section>})}</div> : <div className="application-list"><div className="application-list-head"><span>{tx('회사 / 공고','Company / posting')}</span><span>{tx('직무','Role')}</span><span>{tx('단계','Stage')}</span><span>{tx('마감','Deadline')}</span><span/></div>{filtered.map(app=><div className="application-list-row" key={app.id}><strong>{app.company}<small>{app.posting}</small></strong><span>{app.role}</span><select value={app.stage} onChange={event=>move(app,event.target.value as Stage)}>{stageList.map(stage=><option key={stage.id} value={stage.id}>{stageLabel(stage.id)}</option>)}</select><span>{app.deadline ? `${daysLeft(app.deadline) < 0 ? tx('마감','Closed') : `D-${daysLeft(app.deadline)}`} · ${dateLabel(app.deadline)}` : '—'}</span><button className="memo-link" onClick={()=>setMemoCompany(app.company)}>{tx('메모','Notes')}</button></div>)}</div>}
    {memoCompany && <div className="application-modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)setMemoCompany(null)}}><section className="application-memo-modal" role="dialog" aria-modal="true"><header><h2>{memoCompany}</h2><button className="icon-button" onClick={()=>setMemoCompany(null)} aria-label="닫기"><X size={17}/></button></header>{matchingMemos.length ? matchingMemos.map(memo=><article key={memo.id}><strong>{memo.title}</strong><p>{memo.content}</p></article>) : <div className="application-memo-empty">{memos.length ? '일치하는 메모가 없습니다.' : '메모가 없습니다.'}</div>}</section></div>}
  </main>
}
