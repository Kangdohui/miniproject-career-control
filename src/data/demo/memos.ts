export type DemoMemo = {
  id: string
  title: string
  content: string
  scheduledAt: string
  updatedAt: string
}

export const demoMemos: DemoMemo[] = [
  { id: 'demo-memo-01', title: '하반기 취업 목표', content: '백엔드 신입 공고를 중심으로 주 2회 이상 지원한다. 지원 현황과 준비 일정을 캘린더에 남긴다.', scheduledAt: '2026-09-10T10:30', updatedAt: '2026-09-10T10:30' },
  { id: 'demo-memo-02', title: '이력서 수정 메모', content: '프로젝트마다 맡은 역할, 사용 기술, 개선 결과를 분리해서 적는다. 수치로 설명할 수 있는 항목을 추가한다.', scheduledAt: '2026-09-18T20:00', updatedAt: '2026-09-18T20:00' },
  { id: 'demo-memo-03', title: '네이버 지원 회고', content: '공고의 필수 역량을 자기소개서에 구체적으로 연결할 것. 다음에는 제출 전 오탈자와 링크를 다시 확인한다.', scheduledAt: '2026-09-30T12:00', updatedAt: '2026-09-30T12:00' },
  { id: 'demo-memo-04', title: '코딩 테스트 오답 노트', content: '해시 문제에서 자료구조 선택 근거를 먼저 정리한다. 풀이 후에는 시간 복잡도와 예외 입력을 확인한다.', scheduledAt: '2026-10-14T18:00', updatedAt: '2026-10-14T18:00' },
  { id: 'demo-memo-05', title: '카카오페이 면접 회고', content: '프로젝트의 트레이드오프를 더 명확히 설명하기. 질문을 들은 뒤 핵심부터 답하고 근거를 덧붙인다.', scheduledAt: '2026-10-27T17:00', updatedAt: '2026-10-27T17:00' },
  { id: 'demo-memo-06', title: '당근 기업 조사', content: '서비스 구조와 사용자 문제를 조사했다. 면접에서 지원 동기와 입사 후 기여를 연결해 이야기한다.', scheduledAt: '2026-11-02T17:00', updatedAt: '2026-11-02T17:00' },
  { id: 'demo-memo-07', title: '당근 1차 면접 복기', content: '장애 대응 사례를 STAR 방식으로 다시 정리한다. 모르는 질문에는 확인 과정과 학습 접근을 설명한다.', scheduledAt: '2026-11-18T13:00', updatedAt: '2026-11-18T13:00' },
  { id: 'demo-memo-08', title: '최종 면접 질문', content: '팀의 코드 리뷰 방식, 온보딩 계획, 신입 엔지니어의 첫 3개월 목표를 질문할 것.', scheduledAt: '2026-11-24T16:30', updatedAt: '2026-11-24T16:30' },
  { id: 'demo-memo-09', title: '입사 서류 체크리스트', content: '신분 확인 서류, 계좌 정보, 증명서 제출 여부를 확인한다. 개인 정보가 들어간 서류는 안전한 채널로 전달한다.', scheduledAt: '2026-12-01T11:00', updatedAt: '2026-12-01T11:00' },
  { id: 'demo-memo-10', title: '100일 활동 회고', content: '지원 결과만 보지 않고 학습과 피드백 기록도 함께 돌아본다. 다음 달에는 업무 도메인 학습과 휴식 시간을 균형 있게 배치한다.', scheduledAt: '2026-12-18T15:00', updatedAt: '2026-12-18T15:00' },
]
