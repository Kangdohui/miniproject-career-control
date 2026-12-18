export type DemoUsageCategory = {
  key: string
  label: string
  webRequests: number
  apiRequests: number
  inputTokens: number
  outputTokens: number
  totalTokens: number
  share: number
  estimatedCostWon: number
  examples: string[]
}

// Illustrative 100-day heavy-user scenario. These are fictional estimates, not account telemetry.
export const demoUsageCategories: DemoUsageCategory[] = [
  { key: 'development', label: '개발 및 코딩', webRequests: 1600, apiRequests: 10000, inputTokens: 51000000, outputTokens: 17000000, totalTokens: 68000000, share: 59, estimatedCostWon: 885000, examples: ['에이전트 풀스택 구현', '대규모 코드베이스 분석', '리팩토링 및 테스트 생성'] },
  { key: 'career', label: '취업 준비 (300개 지원)', webRequests: 1200, apiRequests: 0, inputTokens: 21000000, outputTokens: 7000000, totalTokens: 28000000, share: 24, estimatedCostWon: 360000, examples: ['기업·직무 리서치', '자소서 맞춤 작성과 반복 첨삭', '음성 모의 면접'] },
  { key: 'contest', label: '공모전 참여', webRequests: 450, apiRequests: 0, inputTokens: 8300000, outputTokens: 2700000, totalTokens: 11000000, share: 10, estimatedCostWon: 150000, examples: ['논문·시장조사 요약', '심사위원 관점 검증', '발표 대본 및 Q&A 작성'] },
  { key: 'study', label: '자격증 및 공부', webRequests: 350, apiRequests: 0, inputTokens: 3800000, outputTokens: 1200000, totalTokens: 5000000, share: 4, estimatedCostWon: 65000, examples: ['교재 및 강의록 압축', '오답 원인 분석', '변형 문제 생성'] },
  { key: 'planning', label: '일정 및 생산성 관리', webRequests: 250, apiRequests: 0, inputTokens: 2400000, outputTokens: 600000, totalTokens: 3000000, share: 3, estimatedCostWon: 40000, examples: ['주간 회고', '지원률·개발 진척 분석'] },
]

export const demoUsageTotals = demoUsageCategories.reduce((totals, item) => ({
  webRequests: totals.webRequests + item.webRequests,
  apiRequests: totals.apiRequests + item.apiRequests,
  inputTokens: totals.inputTokens + item.inputTokens,
  outputTokens: totals.outputTokens + item.outputTokens,
  totalTokens: totals.totalTokens + item.totalTokens,
  estimatedCostWon: totals.estimatedCostWon + item.estimatedCostWon,
}), { webRequests: 0, apiRequests: 0, inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCostWon: 0 })

const rawDailyUsage = Array.from({ length: 100 }, (_, index) => {
  const wave = 0.68 + ((index * 17) % 31) / 100 + (index % 7 === 2 ? 0.3 : 0)
  return { day: index + 1, weight: wave }
})

const totalWeight = rawDailyUsage.reduce((sum, item) => sum + item.weight, 0)
const totalRequests = demoUsageTotals.webRequests + demoUsageTotals.apiRequests
export const demoDailyUsage = rawDailyUsage.map(item => ({
  day: item.day,
  tokens: Math.round(demoUsageTotals.totalTokens * item.weight / totalWeight),
  requests: Math.round(totalRequests * item.weight / totalWeight),
})).map((item, index, values) => index === values.length - 1 ? {
  ...item,
  tokens: item.tokens + demoUsageTotals.totalTokens - values.reduce((sum, daily) => sum + daily.tokens, 0),
  requests: item.requests + totalRequests - values.reduce((sum, daily) => sum + daily.requests, 0),
} : item)
