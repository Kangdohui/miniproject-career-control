# Demo data

This folder contains fictional sample activity shown when the app has no saved calendar or memo data. Every record shipped in this folder is demo data.

## Included

- `events.ts` generates 300 unique job applications across 20 industries, 60 companies, 20 roles, and 300 company-specific openings using 100 distinct posting titles during the 100-day period from 2026-09-10 through 2026-12-18. With each reached-stage result and 30 study, certification, contest, volunteering, and planning activities, this produces 764 calendar records.
- The stage pass counts follow the supplied cumulative funnel. At application milestones 50, 100, 200, and 300, document passes are 5, 14, 40, and 66. Aptitude passes are 2, 8, 26, and 44. First-interview passes are 0, 2, 10, and 19. Second-interview passes are 0, 0, 2, and 5.
- The calendar, list, print view, industry/company/posting/role filters, and activity summaries use this same generated history. The company activity view includes a responsive cumulative funnel table for the 50, 100, 200, and 300 application milestones.
- `memos.ts` contains 10 dated notes for application preparation, interview retrospectives, study, and onboarding. They appear in the notes feature and mini calendar.
- `usage.ts` models a fictional top-0.01% ChatGPT Pro user across 100 days. It includes 115 million estimated tokens, 3,850 web requests, 10,000 development API calls, and an illustrative ₩1.5 million combined plan, refill, and API cost estimate, distributed across coding, job applications, contests, study, and planning. The activity dashboard labels these values as demo estimates. They do not represent real account telemetry, plan limits, or billing.

## Storage behavior

The app copies these records into browser local storage only when the corresponding data is absent. If the earlier sample events are the only saved events, they are replaced by this set. If locally entered events are also saved, only the old demo records are removed. Those entries are local runtime data and are not part of the sample dataset in this repository. Locally entered memos are preserved unless they consist only of the earlier demo notes, which are then replaced by the current demo notes. A version marker prevents cleared user data from being reseeded on later visits.

Google Docs, Google Sheets, ChatGPT, accounts, and preferences are not pre-connected or populated with fake credentials or external URLs. Those features require someone to configure a provider or connect an account locally. The existing temporary sign-in examples remain separate from this sample data.

All entries are fictional and intended for local product demonstration.
