# AI Career Copilot v2

**Offline-First + Cloud-Synced LinkedIn Job Search Management & Interview Preparation Platform**

AI Career Copilot is a privacy-respecting, offline-first SaaS workspace for managing your complete job search lifecycle — from saving LinkedIn job URLs and tailoring job-specific resume versions on a drag-and-drop Kanban board, to preparing inside job-specific interview workspaces and analyzing conversion funnels across **Laptop, Mobile, and Tablet**.

All data works immediately in **Guest Mode** using **IndexedDB**, with optional **Google Sign-In (Firebase Authentication)** to sync jobs, interview workspaces, resume metadata, and synced AI preferences in **Cloud Firestore** while storing uploaded PDF/DOCX resume binaries in **Firebase Cloud Storage**. AI Assist defaults to local **Ollama** (`http://localhost:11434`) with optional device-local **Personal Gemini Key** support (and Phase 2 interfaces for OpenAI, Groq, and DeepSeek) — never using any shared server API keys.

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
    Zustand --> IndexedDB[IndexedDB Cache]

    React --> FirebaseAuth[Firebase Auth · Google Sign-In]
    Zustand <--> SyncEngine[Offline Sync Outbox & Delta Pull]
    SyncEngine <--> Firestore[(Firestore Cloud Truth)]
    SyncEngine <--> CloudStorage[(Firebase Storage · PDF/DOCX)]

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

    React --> AISettings[Per-User AI Settings]
    AISettings --> Ollama[Ollama · Default Localhost]
    AISettings --> GeminiPersonal[Gemini · Device-Local Key]
    AISettings -.-> FutureAI[Phase 2: OpenAI / Groq / DeepSeek]
```

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS (dark mode default + light mode)
- **State:** Zustand with offline-first mutation outbox
- **Offline Cache:** IndexedDB (`idb`) isolated per workspace (`ai-career-copilot` Guest DB or `ai-career-copilot-u-<uid>`)
- **Cloud Sync & Storage:** Firebase Authentication (Google Sign-In), Cloud Firestore (metadata + workspaces), Firebase Cloud Storage (PDF/DOCX files)
- **Drag & Drop:** `@dnd-kit/core`
- **Charts:** Recharts
- **Icons:** Lucide React
- **AI Providers:** Ollama default (`http://localhost:11434`, recommended: `llama3.2`, `qwen3`, `deepseek-r1`, `mistral`), Personal Gemini Key (stored locally on device only), plus Phase 2 provider interfaces (`openai`, `groq`, `deepseek`)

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

### Environment Variables (Firebase & Ollama)

Copy `.env.example` to `.env` if deploying with Firebase sync enabled:

| Variable | Required | Purpose |
|---|---|---|
| `VITE_OLLAMA_BASE_URL` | optional | Default local Ollama endpoint (`http://localhost:11434`). |
| `VITE_FIREBASE_API_KEY` | optional | Firebase Web App API key (or configure at runtime in Settings). |
| `VITE_FIREBASE_AUTH_DOMAIN` | optional | Firebase Auth domain (`<project>.firebaseapp.com`). |
| `VITE_FIREBASE_PROJECT_ID` | optional | Firebase project ID. |
| `VITE_FIREBASE_STORAGE_BUCKET` | optional | Firebase Storage bucket for resume PDF/DOCX binaries. |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | optional | Firebase sender ID. |
| `VITE_FIREBASE_APP_ID` | optional | Firebase Web App ID. |

> **API Key Privacy:** Personal Gemini keys are stored **strictly on the local device** and are never synced to Firestore or committed to `.env`. No shared server `GEMINI_API_KEY` or `OPENAI_API_KEY` is ever used.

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
