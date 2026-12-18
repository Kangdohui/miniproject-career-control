import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import './GoalPaceDashboard.css'

type GoalEvent = { id: string; start: string; company?: string; posting?: string; stage?: string; category?: string }
type Targets = { applications: number; certificateTarget: number; certificateDone: number; developmentTarget: number; developmentDone: number }

export default function GoalPaceDashboard({ events, targets, tx, localeTag, todayKey }: {
  events: GoalEvent[]
  targets: Targets
  tx: (korean: string, english: string) => string
  localeTag: string
  todayKey: string
}) {
  const today = new Date(`${todayKey}T12:00:00`)
  const defaultStartDate = new Date(today.getTime() - 99 * 86400000)
  const defaultStart = `${defaultStartDate.getFullYear()}-${String(defaultStartDate.getMonth()+1).padStart(2,'0')}-${String(defaultStartDate.getDate()).padStart(2,'0')}`
  const [period, setPeriod] = useState(() => {
    try { return { start: localStorage.getItem('career-control-goal-period-start') || defaultStart, end: localStorage.getItem('career-control-goal-period-end') || todayKey } }
    catch { return { start: defaultStart, end: todayKey } }
  })
  useEffect(() => { localStorage.setItem('career-control-goal-period-start', period.start); localStorage.setItem('career-control-goal-period-end', period.end) }, [period])
  const campaignStart = new Date(`${period.start}T12:00:00`)
  const campaignEnd = new Date(`${period.end}T12:00:00`)
  const periodDays = Math.max(1, Math.floor((campaignEnd.getTime() - campaignStart.getTime()) / 86400000) + 1)
  const elapsedDays = Math.max(0, Math.min(periodDays, Math.floor((today.getTime() - campaignStart.getTime()) / 86400000) + 1))
  const daysRemaining = Math.max(0, periodDays - elapsedDays)
  const daysForRate = Math.max(1, elapsedDays)
  const applications = events.filter(item => (item.id.startsWith('demo-application-') || (!item.id.startsWith('demo-') && item.company && item.posting)) && item.start.slice(0, 10) >= period.start && item.start.slice(0, 10) <= period.end)
  const applicationCount = new Set(applications.map(item => `${item.company}|${item.posting}`)).size
  const goals = [
    { key: 'applications', label: tx('지원','Applications'), done: applicationCount, target: targets.applications, unit: tx('곳','companies'), color: '#5677d5' },
    { key: 'certificate', label: tx('자격증 진도','Certification progress'), done: targets.certificateDone, target: targets.certificateTarget, unit: tx('단원','units'), color: '#e3a456' },
    { key: 'development', label: tx('개발 마일스톤','Development milestones'), done: targets.developmentDone, target: targets.developmentTarget, unit: tx('개','milestones'), color: '#58a58e' },
  ]
  const overallPct = goals.length ? Math.round(goals.reduce((sum, goal) => sum + Math.min(100, goal.done / Math.max(1, goal.target) * 100), 0) / goals.length) : 0
  const weekCount = Math.min(8, Math.ceil(periodDays / 7))
  const recentWeeks = Array.from({ length: weekCount }, (_, index) => {
    const start = new Date(campaignStart.getTime() + index * Math.ceil(periodDays / weekCount) * 86400000)
    const end = new Date(index === weekCount - 1 ? campaignEnd.getTime() + 86400000 : campaignStart.getTime() + (index + 1) * Math.ceil(periodDays / weekCount) * 86400000)
    const count = applications.filter(event => { const date = new Date(`${event.start.slice(0, 10)}T12:00:00`); return date >= start && date < end }).length
    return { label: new Intl.DateTimeFormat(localeTag, { month: 'numeric', day: 'numeric' }).format(start), count }
  })
  const maxWeek = Math.max(1, ...recentWeeks.map(week => week.count))
  const currentRate = applicationCount / daysForRate
  const projected = Math.round(currentRate * periodDays)
  const neededDaily = daysRemaining ? Math.max(0, (targets.applications - applicationCount) / daysRemaining) : 0
  const funnel = [
    { label: tx('서류 제출','Submitted'), test: (stage: string) => /서류 제출|서류제출|제출/.test(stage) },
    { label: tx('인적성','Aptitude'), test: (stage: string) => /인적성/.test(stage) },
    { label: tx('1차 면접','First interview'), test: (stage: string) => /1차|면접/.test(stage) },
    { label: tx('최종 합격','Offers'), test: (stage: string) => /최종|합격/.test(stage) },
  ].map(item => ({ ...item, count: new Set(events.filter(event => event.company && event.start.slice(0, 10) >= period.start && event.start.slice(0, 10) <= period.end && item.test(event.stage || '')).map(event => event.company)).size }))
  const projectedCompletion = (done: number, target: number) => Math.min(999, Math.round((done / daysForRate * periodDays) / Math.max(1, target) * 100))

  return <main className="activity-page goals-page">
    <header className="activity-page-header goal-dashboard-header"><div><span className="eyebrow">{tx('목표 진행 현황','GOAL PACE')}</span><h1>{tx('목표와 진행 페이스','Goals & pace')}</h1></div><div className="goal-period-controls"><label><span>{tx('시작일','From')}</span><input aria-label={tx('시작일','Start date')} type="date" value={period.start} max={period.end} onChange={event => setPeriod(current => ({ ...current, start: event.target.value }))}/></label><span className="goal-period-separator">–</span><label><span>{tx('종료일','To')}</span><input aria-label={tx('종료일','End date')} type="date" value={period.end} min={period.start} onChange={event => setPeriod(current => ({ ...current, end: event.target.value }))}/></label></div></header>
    <section className="goal-overview">
      <article className="goal-overview-main"><div className="goal-overview-title"><div><span>{tx('전체 목표 달성률','Overall completion')}</span><strong>{overallPct}%</strong></div><span className="goal-elapsed">{elapsedDays} / {periodDays} {tx('일 경과','days elapsed')}</span></div><div className="goal-overview-track"><i style={{ width:`${overallPct}%` }}/></div><div className="goal-overview-foot"><span>{goals.length} {tx('개 목표 관리 중','goals tracked')}</span><span>{daysRemaining} {tx('일 남음','days left')}</span></div></article>
      <article className="goal-kpi"><span>{tx('지원 현재 속도','Application pace')}</span><strong>{currentRate.toFixed(1)}<small> / {tx('일','day')}</small></strong><em>{tx(`${periodDays}일 예상`,`${periodDays}-day projection`)} {projected} {tx('곳','')}</em></article>
      <article className="goal-kpi goal-kpi-highlight"><span>{tx('목표 달성 필요 페이스','Pace needed')}</span><strong>{neededDaily.toFixed(1)}<small> / {tx('일','day')}</small></strong><em>{daysRemaining ? `${Math.ceil(neededDaily * 7)} ${tx('곳 / 주','per week')}` : tx('기간 종료','Period ended')}</em></article>
    </section>
    <section className="goal-section"><div className="goal-section-heading"><div><span className="eyebrow">TARGETS</span><h2>{tx('분야별 목표 현황','Progress by goal')}</h2></div></div><div className="goal-cards">{goals.map(goal => {
      const pct = Math.min(100, Math.round(goal.done / Math.max(1, goal.target) * 100))
      const remaining = Math.max(0, goal.target - goal.done)
      const pace = goal.done / daysForRate
      const daily = daysRemaining ? remaining / daysRemaining : 0
      const ahead = pace >= daily
      return <article className="goal-card" key={goal.key} style={{ '--goal-color': goal.color } as CSSProperties}>
        <div className="goal-card-title"><h3>{goal.label}</h3><strong>{pct}%</strong></div><div className="goal-progress"><i style={{ width:`${pct}%` }}/></div>
        <div className="goal-card-count"><strong>{goal.done}<small> / {goal.target} {goal.unit}</small></strong><span>{remaining} {tx('남음','remaining')}</span></div>
        <div className="goal-metrics"><div><span>{tx('현재 속도','Current pace')}</span><strong>{pace.toFixed(1)} <small>{goal.unit} / {tx('일','day')}</small></strong></div><div><span>{tx('필요 속도','Needed pace')}</span><strong>{daily.toFixed(1)} <small>{goal.unit} / {tx('일','day')}</small></strong></div><div><span>{tx('100일 예상','100-day projection')}</span><strong>{projectedCompletion(goal.done, goal.target)}<small>%</small></strong></div></div>
        <div className={`goal-pace-status ${ahead ? 'on-track' : 'behind'}`}>{ahead ? tx('목표 페이스 이상','On pace') : tx('필요 페이스보다 느림','Below required pace')}<span>{tx('예상 달성률','Projected completion')} {projectedCompletion(goal.done, goal.target)}%</span></div>
      </article>
    })}</div></section>
    <div className="goal-analysis-grid"><section className="goal-panel"><div className="goal-section-heading"><div><span className="eyebrow">WEEKLY TREND</span><h2>{tx('주간 지원 추이','Weekly applications')}</h2></div><span>{tx('최근 8주','Last 8 weeks')}</span></div><div className="goal-week-chart">{recentWeeks.map((week,index)=><div className="goal-week-column" key={`${week.label}-${index}`}><strong>{week.count}</strong><div className="goal-week-bar"><i style={{ height:`${Math.max(4, week.count / maxWeek * 100)}%` }}/></div><span>{week.label}</span></div>)}</div><div className="goal-chart-legend"><i/> {tx('주간 지원 건수','Applications per week')}<span>{tx('주간 목표','Weekly target')} {Math.round(targets.applications / periodDays * 7)} {tx('곳','')}</span></div></section>
      <section className="goal-panel"><div className="goal-section-heading"><div><span className="eyebrow">PIPELINE</span><h2>{tx('전형 진행 현황','Hiring pipeline')}</h2></div></div><div className="goal-funnel">{funnel.map((item,index)=><div className="goal-funnel-row" key={item.label}><span className="goal-funnel-step">{index + 1}</span><span>{item.label}</span><div><i style={{ width:`${Math.min(100, item.count / Math.max(1, applicationCount) * 100)}%` }}/></div><strong>{item.count}</strong></div>)}</div><div className="goal-bottleneck"><strong>{tx('현재 확인할 구간','Pipeline checkpoint')}</strong><span>{funnel.slice(0,3).reduce((lowest,item) => item.count < lowest.count ? item : lowest, funnel[0])?.label} · {tx('단계별 전환 현황','Stage conversion counts')}</span></div></section></div>
  </main>
}
