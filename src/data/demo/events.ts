export type DemoEvent = {
  id: string
  title: string
  start: string
  end: string
  category: string
  notes: string
  location: string
  industry?: string
  company?: string
  posting?: string
  role?: string
  stage?: string
  outcome?: 'pending' | 'passed' | 'rejected' | 'accepted'
}

const companyCatalog = [
  { industry: 'IT·플랫폼', companies: ['네이버', '카카오', '쿠팡'] },
  { industry: '핀테크·금융', companies: ['토스', '카카오페이', 'KB국민은행'] },
  { industry: '유통·커머스', companies: ['무신사', '컬리', '11번가'] },
  { industry: '게임·엔터테인먼트', companies: ['넥슨', '넷마블', '크래프톤'] },
  { industry: '반도체·전자', companies: ['삼성전자', 'SK하이닉스', 'LG전자'] },
  { industry: '자동차·모빌리티', companies: ['현대자동차', '기아', '쏘카'] },
  { industry: '통신·클라우드', companies: ['SK텔레콤', 'KT', 'LG유플러스'] },
  { industry: '바이오·제약', companies: ['셀트리온', '삼성바이오로직스', '유한양행'] },
  { industry: '의료·헬스케어', companies: ['루닛', '뷰노', 'GC녹십자'] },
  { industry: '교육·에듀테크', companies: ['뤼이드', '웅진씽크빅', '클래스101'] },
  { industry: '물류·운송', companies: ['CJ대한통운', '한진', '카카오모빌리티'] },
  { industry: '건설·부동산', companies: ['현대건설', '삼성물산', '직방'] },
  { industry: '에너지·환경', companies: ['한화솔루션', '두산에너빌리티', 'SK이노베이션'] },
  { industry: '제조·소재', companies: ['포스코', 'LG화학', '한솔제지'] },
  { industry: '미디어·콘텐츠', companies: ['CJ ENM', '하이브', '스튜디오드래곤'] },
  { industry: '식품·소비재', companies: ['CJ제일제당', '아모레퍼시픽', '오뚜기'] },
  { industry: '보안·방산·항공', companies: ['한화시스템', 'LIG넥스원', '한국항공우주'] },
  { industry: '컨설팅·전문서비스', companies: ['삼정KPMG', '딜로이트안진', '삼성SDS'] },
  { industry: '공공·연구기관', companies: ['한국전력공사', '한국전자통신연구원', '한국수자원공사'] },
  { industry: '보험·자산운용', companies: ['삼성화재', '미래에셋증권', '신한금융지주'] },
]

const roles = [
  '백엔드 개발자', '프런트엔드 개발자', '데이터 분석가', '데이터 엔지니어', 'AI·ML 엔지니어',
  '클라우드 엔지니어', '정보보안 담당자', '서비스 기획자', '프로덕트 매니저', 'UX·UI 디자이너',
  'QA 엔지니어', 'DevOps 엔지니어', '사업개발 담당자', '마케팅 매니저', '재무·회계 담당자',
  '인사 담당자', '공급망 기획자', '생산기술 엔지니어', '연구개발 연구원', '기술영업 담당자',
]

const postingTypes = ['2027 상반기 신입공채', '직무별 신입 수시채용', '주니어 공개채용', '2026 하반기 신입채용', '채용연계형 인턴']
const cohortRanges = [[0, 50], [50, 100], [100, 200], [200, 300]] as const

function pickEvenly(values: number[], count: number) {
  if (!count || values.length === 0) return []
  return Array.from({ length: count }, (_, index) => values[Math.min(values.length - 1, Math.floor((index + 0.5) * values.length / count))])
}

function choosePassesByCohort(candidates: number[], passesPerCohort: number[]) {
  const selected = new Set<number>()
  cohortRanges.forEach(([from, to], cohortIndex) => {
    const eligible = candidates.filter(index => index >= from && index < to)
    for (const index of pickEvenly(eligible, passesPerCohort[cohortIndex])) selected.add(index)
  })
  return selected
}

function dateAtOffset(offset: number) {
  return new Date(Date.UTC(2026, 8, 10 + offset)).toISOString().slice(0, 10)
}

function addDays(date: string, days: number) {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10)
}

function timedEvent(id: string, title: string, date: string, hour: number, category: string, notes: string, extras: Partial<DemoEvent> = {}): DemoEvent {
  const start = `${date}T${String(hour).padStart(2, '0')}:${id.length % 2 ? '00' : '30'}`
  const endHour = hour + 1
  const end = `${date}T${String(endHour).padStart(2, '0')}:${String(id.length % 2 ? '00' : '30')}`
  return { id, title, start, end, category, notes, location: '온라인', ...extras }
}

function buildApplicationEvents(): DemoEvent[] {
  const applications = Array.from({ length: 300 }, (_, index) => {
    const companyIndex = index % 60
    const companyGroup = companyCatalog[Math.floor(companyIndex / 3)]
    const company = companyGroup.companies[companyIndex % 3]
    const role = roles[(index * 7 + Math.floor(index / 60) * 3) % roles.length]
    const posting = `${postingTypes[Math.floor(index / 60)]} ${role}`
    const dayOffset = Math.floor(index * 82 / 300)
    const firstIndexOnDay = Math.ceil(dayOffset * 300 / 82)
    const applicationsOnDay = Math.ceil((dayOffset + 1) * 300 / 82) - firstIndexOnDay
    const slotOnDay = index - firstIndexOnDay
    const appliedHour = 9 + Math.floor(slotOnDay * 8 / applicationsOnDay)
    return { index, industry: companyGroup.industry, company, role, posting, appliedOn: dateAtOffset(dayOffset), appliedHour }
  })

  const documentPasses = choosePassesByCohort(applications.map(item => item.index), [5, 9, 26, 26])
  const documentPassers = applications.filter(item => documentPasses.has(item.index)).map(item => item.index)
  const aptitudePasses = choosePassesByCohort(documentPassers, [2, 6, 18, 18])
  const aptitudePassers = documentPassers.filter(index => aptitudePasses.has(index))
  const firstInterviewPasses = choosePassesByCohort(aptitudePassers, [0, 2, 8, 9])
  const firstInterviewPassers = aptitudePassers.filter(index => firstInterviewPasses.has(index))
  const secondInterviewPasses = choosePassesByCohort(firstInterviewPassers, [0, 0, 2, 3])

  const events: DemoEvent[] = []
  for (const application of applications) {
    const { index, industry, company, role, posting, appliedOn, appliedHour } = application
    const applicationId = `demo-application-${String(index + 1).padStart(3, '0')}`
    const shared = { industry, company, posting, role }
    events.push(timedEvent(applicationId, `${company} ${posting} 지원`, appliedOn, appliedHour, '지원', '입사지원서와 직무 맞춤 이력서를 제출했다.', { ...shared, stage: '지원', outcome: 'pending' }))

    const documentDate = addDays(appliedOn, 1 + index % 3)
    const documentPassed = documentPasses.has(index)
    events.push(timedEvent(`demo-document-${String(index + 1).padStart(3, '0')}`, `${company} ${role} 서류 전형 결과`, documentDate, 11, '지원', documentPassed ? '서류 전형 합격. 다음 전형을 준비한다.' : '서류 전형 결과를 확인하고 자기소개서 개선점을 기록했다.', { ...shared, stage: '서류 전형', outcome: documentPassed ? 'passed' : 'rejected' }))
    if (!documentPassed) continue

    const aptitudeDate = addDays(documentDate, 1 + index % 3)
    const aptitudePassed = aptitudePasses.has(index)
    events.push(timedEvent(`demo-aptitude-${String(index + 1).padStart(3, '0')}`, `${company} ${role} 인적성 검사`, aptitudeDate, 13, '지원', '온라인 인적성 및 직무 적성 검사를 응시했다.', { ...shared, stage: '인적성', outcome: aptitudePassed ? 'passed' : 'rejected' }))
    if (!aptitudePassed) continue

    const firstInterviewDate = addDays(aptitudeDate, 2 + index % 3)
    const firstInterviewPassed = firstInterviewPasses.has(index)
    events.push(timedEvent(`demo-interview-1-${String(index + 1).padStart(3, '0')}`, `${company} ${role} 1차 면접`, firstInterviewDate, 15, '지원', '직무 역량과 프로젝트 경험 중심으로 1차 면접을 진행했다.', { ...shared, stage: '1차 면접', outcome: firstInterviewPassed ? 'passed' : 'rejected' }))
    if (!firstInterviewPassed) continue

    const secondInterviewDate = addDays(firstInterviewDate, 3 + index % 4)
    const secondInterviewPassed = secondInterviewPasses.has(index)
    events.push(timedEvent(`demo-interview-2-${String(index + 1).padStart(3, '0')}`, `${company} ${role} 2차 면접`, secondInterviewDate, 16, '지원', '조직 적합도와 입사 후 목표를 중심으로 2차 면접을 진행했다.', { ...shared, stage: '2차 면접', outcome: secondInterviewPassed ? 'accepted' : 'rejected' }))
    if (secondInterviewPassed) {
      events.push(timedEvent(`demo-onboarding-${String(index + 1).padStart(3, '0')}`, `${company} 입사 준비 확인`, addDays(secondInterviewDate, 1), 10, '지원', '최종 합격 안내를 확인하고 제출 서류와 입사 일정을 정리했다.', { ...shared, stage: '입사 준비', outcome: 'accepted' }))
    }
  }
  return events
}

const additionalActivities = [
  { category: '자격증', title: '정보처리기사 기출 문제 풀이' },
  { category: '자격증', title: 'SQLD 데이터 모델링 복습' },
  { category: '자격증', title: '클라우드 자격증 학습' },
  { category: '공모전', title: '서비스 아이디어 공모전 기획' },
  { category: '공모전', title: '데이터 분석 경진대회 참여' },
  { category: '교육', title: '백엔드 시스템 설계 온라인 강의' },
  { category: '교육', title: '면접 답변 스터디' },
  { category: '교육', title: '포트폴리오 리뷰 세션' },
  { category: '봉사', title: '청년 취업 멘토링 봉사' },
  { category: '봉사', title: '지역 디지털 교육 봉사' },
  { category: '기타', title: '주간 지원 현황 회고' },
  { category: '기타', title: '다음 주 커리어 목표 설정' },
]

function buildAdditionalActivities(): DemoEvent[] {
  return Array.from({ length: 30 }, (_, index) => {
    const item = additionalActivities[index % additionalActivities.length]
    const date = dateAtOffset(Math.floor(index * 99 / 29))
    return timedEvent(`demo-activity-${String(index + 1).padStart(2, '0')}`, item.title, date, 18 + (index % 3), item.category, '100일 취업 준비 과정에서 학습 및 커리어 관리를 위해 기록했다.', { location: index % 2 ? '집' : '온라인' })
  })
}

// 100-day demo period, 300 applications, and the complete resulting stage history.
export const demoEvents: DemoEvent[] = [...buildApplicationEvents(), ...buildAdditionalActivities()].sort((a, b) => a.start.localeCompare(b.start))
