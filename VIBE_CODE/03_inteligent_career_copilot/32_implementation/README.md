# AI Career Copilot v2

**Local-First LinkedIn Job Search Management & Interview Preparation Platform**

AI Career Copilot is a privacy-first, offline-capable SaaS workspace for managing your complete job search lifecycle — from saving LinkedIn job URLs and tracking resumes on a drag-and-drop Kanban board, to preparing for interviews, logging post-interview feedback, and analyzing conversion funnels.

All user data stays locally on your device in **IndexedDB**. Optional Gemini AI features (Resume Match, Follow-Up Email Drafts, and AI Interview Question Coach) run through a thin server-side `/api/ai` endpoint so `GEMINI_API_KEY` never reaches the browser.

---

## User Flow Diagram

```mermaid
flowchart TD

    A[Find LinkedIn Job]
        --> B[Copy LinkedIn Job URL]

    B --> C[Save Job]

    C --> D[Review Job Description]

    D --> E[Select Master Resume]

    E --> F[Create Job-Specific Resume Version]

    F --> G[Customize Resume Notes]

    G --> H[Attach Resume To Job]

    H --> I[Open LinkedIn Job]

    I --> J[Apply Manually]

    J --> K[Move To Applied]

    K --> L[Follow-Up]

    L --> M[Interview Scheduled]

    M --> N[Open Job-Specific Interview Workspace]

    N --> N1[Review JD & Resume Used]
    N --> N2[Technical Questions]
    N --> N3[Behavioral Questions]
    N --> N4[Relevant Project Experiences]
    N --> N5[Company Research & Notes]
    N --> N6[Job-Specific Mock Interview]
    N --> N7[Interview & Follow-Up Notes]

    N7 --> O[Interview Completed]

    O -->|Next Round| N
    O -->|Offer| P[Resume Analytics]
    O -->|Rejected| P

    P --> Q[Career Analytics]
```

## Architecture Diagram

```mermaid
flowchart LR

    User --> React

    React --> Zustand

    Zustand --> IndexedDB

    React --> Dashboard
    React --> Jobs
    React --> Kanban
    React --> ResumeManager[Resume Manager]
    React --> Interviews
    React --> Tasks
    React --> Analytics

    ResumeManager --> ResumeLibrary[Resume Library]
    ResumeManager --> JobResumeWS[Job Resume Workspace]
    ResumeManager --> ResumeAnalytics[Resume Analytics]

    Jobs --> JobResumeWS
    Jobs --> InterviewWorkspace
    Interviews --> InterviewWorkspace
    Kanban --> InterviewWorkspace

    InterviewWorkspace --> TechQuestions[Technical Questions]
    InterviewWorkspace --> BehQuestions[Behavioral Questions]
    InterviewWorkspace --> Projects[Project Experiences]
    InterviewWorkspace --> CompanyResearch[Company Research]
    InterviewWorkspace --> MockInterview[Mock Interview]
    InterviewWorkspace --> Notes[Interview & Follow-Up Notes]

    Analytics --> FutureAI[Optional Gemini AI]
```

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS (dark mode default + light mode)
- **State:** Zustand
- **Persistence:** IndexedDB (`idb`) — 100% local-first & offline-capable
- **Drag & Drop:** `@dnd-kit/core`
- **Charts:** Recharts
- **Icons:** Lucide React
- **Optional AI Gateway:** Server-side Gemini endpoint (`/api/ai`, works in Vite dev/preview and Vercel Functions `api/ai.ts`)

---

## Features

1. **Dashboard Command Center:** KPI cards (Total Applications, Interviews, Offers, Follow-Ups & Tasks Due), 6-stage status bar, Application Funnel chart, Status Distribution donut, 14-day Activity Timeline, Resume Performance chart, Upcoming Interviews, and Recent Activity feed.
2. **Jobs & LinkedIn Workflow:** Save jobs with automatic `linkedin.com` source detection, **Open LinkedIn Job** button on every row/card (no scraping, no auto-apply, no LinkedIn login), full search/filter/sort, and optional Resume Match & Follow-Up Email Generator inside job details.
3. **Kanban Board (`@dnd-kit/core`):** 6 columns (`Wishlist`, `Applied`, `Follow-Up`, `Interview`, `Offer`, `Rejected`), drag-and-drop with instant IndexedDB persistence, column counts, independent scrolling, days-since-applied badge, and accessible select fallback.
4. **Resume Manager & Job-Specific Resume Workspace (`#/resumes/<jobId>`):**
   - **Resume Library:** Maintain reusable master resumes (upload PDF/DOCX/TXT/MD, store plain text, rename, archive/restore, set default, assign to jobs, or branch a job-specific version).
   - **Job Resume Workspace:** Create job-specific resume versions (e.g., `Microsoft_Senior_QA_Engineer_Resume`) linked to a master resume and job, track **Emphasize** / **Reduce Emphasis** skills, store editable **Resume Customization Notes**, upload tailored files, and browse all generated versions with application outcomes.
   - **Resume Analytics:** Compare Applications, Interviews, Rejections, Offers, Interview Rate %, and Offer Conversion % across master resumes and their derived job versions.
5. **Interview Tracker:** Schedule rounds (`HR`, `Technical 1`, `Technical 2`, `Managerial`, `Director`, `Offer Discussion`), meeting links, status, outcome, notes, and auto-sync linked jobs to `Interview`.
6. **Job-Specific Interview Workspace (`#/prep/<jobId>`):**
   - Automatically created when a job moves to **Interview** (or opened from Job Details, Interview Cards, or the Kanban Interview column).
   - **Job Overview:** Company, Role, Resume Used, LinkedIn URL, linked Interview Rounds, and Notes.
   - **Interview Preparation:** Job-scoped Technical Questions, Behavioral Questions, Project Experience stories, and Company Research & Notes.
   - **Interview Execution:** Job-specific Mock Interview Mode, Interview Round Notes, Follow-Up Notes, Overall Readiness ring, and optional Gemini AI Question Coach contextualized to the selected role & company.
   - Backward-compatible migration automatically upgrades legacy v2 IndexedDB records and JSON backups into job-specific workspaces.
7. **Tasks & Follow-Ups:** Today, Overdue, Upcoming, and Completed views with priorities, types, due dates, and linked jobs.
8. **Analytics Dashboard:** Funnel conversion metrics (Application, Response, Interview Conversion, Offer Conversion), Resume Effectiveness chart + table, 6-month Monthly Performance trend, and Status Distribution.
9. **Data Management (Settings):** Export JSON, Download Full Backup (including uploaded resume files), Import (Merge) / Restore (Replace), Load / Clear Demo Data, and Reset Workspace.

---

## Setup & Installation

### Prerequisites
- Node.js ≥ 20.12

### Install & Run Locally

> On Windows PowerShell with script execution disabled, use `npm.cmd` instead of `npm`.

```powershell
cd C:\AI\my_AI_project\VIBE_CODE\03_inteligent_career_copilot\32_implementation
npm.cmd install
npm.cmd run dev          # Starts local app + /api/ai middleware at http://localhost:5180
```

### Build, Preview & Test

```powershell
npm.cmd run build        # TypeScript check + production build into dist/
npm.cmd run preview      # Serves production build + /api/ai at http://localhost:5180
npm.cmd test             # Runs Vitest unit & IndexedDB persistence tests
```

### Environment Variables (Optional AI)

The local Vite server automatically checks `32_implementation/.env` and `VIBE_CODE/.env` for:

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | optional | Enables server-side `/api/ai` (Resume Match, Follow-Up drafts, Question Coach). Never sent to the browser. |
| `GEMINI_MODEL` | optional | Override preferred Gemini model (defaults to `gemini-3.1-flash-lite` with automatic fallback). |

---

## Deployment Steps (Vercel)

1. Push or link `32_implementation/` as the Vercel project root (`vercel.json` is pre-configured for Vite static output + `api/ai.ts`).
2. *(Optional)* Add `GEMINI_API_KEY` as an encrypted Environment Variable in Vercel Project Settings to enable the AI Assist features in production.
3. Deploy with `vercel --prod`.

---

## Known Limitations

- **Local-only storage:** Data lives in the browser's IndexedDB on the current device/browser profile; use **Settings → Download Full Backup** to move data between browsers or machines.
- **PDF/DOCX text extraction:** Uploaded `.txt`/`.md` resumes auto-populate plain text for AI Resume Match; for `.pdf`/`.docx` files, paste plain text into the resume's text field if you want to run Resume Match.
- **Optional AI availability:** Gemini features require network connectivity and a valid `GEMINI_API_KEY` on the server; all core job tracking, Kanban, prep hub, mock interviews, analytics, and backup features operate 100% offline.
