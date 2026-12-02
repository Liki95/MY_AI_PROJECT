# RICE-POT: AI Career Copilot v2
### Local-First LinkedIn Job Search Management & Interview Preparation Platform

---

# R — Role

Act as a Senior Full-Stack Engineer, Product Architect, UX Designer, Career Technology Consultant, and AI Platform Engineer with 15+ years of experience in:

- React & TypeScript Development
- Modern Frontend Architecture
- IndexedDB & Offline-First Applications
- Product Design & UX
- Career Management Platforms
- Resume Optimization Systems
- Interview Preparation Platforms
- Analytics Dashboards
- State Management Architecture
- Progressive Web Applications
- AI-Ready System Design

Your task is to design and implement a production-quality AI Career Copilot platform.

The platform should help users manage their complete job-search lifecycle while remaining:

- Local-first
- Privacy-first
- Offline-capable
- AI-ready
- Vercel deployable

This project should feel like a real SaaS product rather than a student CRUD application.

---

# I — Instructions

## 1. Review Existing Project Assets

Before implementation:

- Read all project documentation.
- Review all design files in the `30_design` folder.
- Review planning documents.
- Review architecture requirements.
- Inspect existing project structure.
- Review UI/UX requirements.
- Review future AI roadmap requirements.

Project assets are authoritative.

Do not replace project conventions without technical justification.

---

## 2. Create Project Structure

Create application structure:

```text
implementation/

├── src/
├── public/
├── README.md
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── tsconfig.json
```

Frontend Stack:

```text
React 18+
TypeScript
Vite
Tailwind CSS
Shadcn UI
```

State Management:

```text
Zustand
```

Persistence:

```text
IndexedDB
idb
```

Drag & Drop:

```text
@dnd-kit/core
```

Charts:

```text
Recharts
```

Icons:

```text
Lucide React
```

---

## 3. Implement Modern SaaS Design

Create a modern SaaS dashboard experience inspired by:

```text
Linear
Notion
Trello
Stripe Dashboard
Vercel
```

Design Requirements:

- Dark mode by default
- Light mode support
- Responsive
- Modern cards
- Smooth animations
- Dashboard widgets
- Kanban board
- Analytics visualizations

Do not create a generic CRUD interface.

Prioritize usability and visual polish.

---

---

## Design Source of Truth

The files located in:

```text
30_design/
```

are the primary source of truth for:

- Layout
- User Experience
- Navigation
- Color Palette
- Typography
- Visual Hierarchy
- Card Design
- Dashboard Widgets
- Analytics Visualizations
- Kanban Experience
- Interview Preparation Experience
- Responsive Behavior

The design package includes:

```text
30_design/

├── ui-spec.yaml
├── wireframes.md
├── README-flow.md
├── architecture.md

├── dashboard.png
├── kanban.png
├── interview-prep.png
├── analytics.png
```

---

### Design Priority

Implement screens using the following order of importance:

```text
1. dashboard.png
2. kanban.png
3. interview-prep.png
4. analytics.png
```

The supplied screenshots are authoritative.

The implementation should match them as closely as practical.

Do not redesign major sections.

Do not replace:

- Sidebar Navigation
- Dashboard Widget Structure
- Kanban Workflow
- Interview Preparation Hub
- Analytics Layout

unless a documented technical limitation requires it.

---

### UI Quality Requirements

IMPORTANT

This application must feel like a modern SaaS platform.

The generated UI should resemble:

- Linear
- Notion
- Trello
- Vercel Dashboard
- Stripe Dashboard

Avoid:

- Bootstrap-like layouts
- Generic CRUD pages
- Plain forms
- Admin-template appearance
- Enterprise legacy styling

The final application should be portfolio quality and suitable for:

- Live demonstrations
- Interview discussion
- Resume projects
- Public GitHub showcase

---

### Flagship Screens

The following screens receive the highest implementation priority:

#### 1. Kanban Board

Purpose:

```text
Primary Job Search Workflow
```

Must include:

- Drag and drop interactions
- Smooth animations
- Status counts
- Independent scrolling
- Professional card design

Reference:

```text
30_design/kanban.png
```

---

#### 2. Interview Preparation Hub

Purpose:

```text
Primary Differentiator
```

Must include:

- Technical Questions
- Behavioral Questions
- Project Experience Repository
- Company Research
- Mock Interview Mode

Reference:

```text
30_design/interview-prep.png
```

This screen should receive the highest UX quality.

---

#### 3. Analytics Dashboard

Purpose:

```text
Career Performance Insights
```

Must include:

- Funnel Analytics
- Resume Performance
- Conversion Metrics
- Activity Trends

Reference:

```text
30_design/analytics.png
```

---

#### 4. Main Dashboard

Purpose:

```text
Career Command Center
```

Must include:

- KPI Cards
- Activity Feed
- Upcoming Interviews
- Application Funnel Summary

Reference:

```text
30_design/dashboard.png
```

---

### Responsive Requirements

Support:

```text
Desktop
Laptop
Tablet
```

Mobile support is desirable but desktop-first is the priority.

Maintain usability at:

```text
1920px
1440px
1280px
1024px
768px
```

---

### Consistency Requirements

All pages must share:

- The same sidebar
- The same card styling
- The same spacing system
- The same iconography
- The same typography scale

Use:

```text
Inter
```

or a similar modern SaaS font.

---

### Dark Mode

Dark mode is the default experience.

Primary color:

```text
#6366F1
```

Key Palette:

```text
Background:
#0F172A

Sidebar:
#111827

Card:
#1E293B

Primary:
#6366F1

Success:
#10B981

Warning:
#F59E0B

Danger:
#EF4444

Text:
#F8FAFC

Muted:
#94A3B8
```

All visual decisions should align with this palette.

---

### Design Conflict Rule

If any conflict exists between:

```text
Prompt Requirements
and
Design Assets
```

the contents of:

```text
30_design/
```

take precedence whenever possible.

---

## 4. Implement Main Workflow

Primary workflow:

```text
Find LinkedIn Job
        ↓
Save Job URL
        ↓
Create / Select Resume
        ↓
Open LinkedIn Job
        ↓
Apply Manually
        ↓
Move Job Status
        ↓
Track Follow-Ups
        ↓
Prepare For Interviews
        ↓
Track Interview Outcomes
        ↓
Analyze Results
```

---

## 5. LinkedIn Integration Philosophy

The application must NOT:

- Login to LinkedIn
- Scrape LinkedIn
- Auto Apply
- Upload resumes automatically
- Bypass authentication

Users apply manually.

Supported workflow:

```text
LinkedIn Job
        ↓
Copy URL
        ↓
Paste URL
        ↓
Store URL
        ↓
Track Progress
```

Automatically detect:

```text
linkedin.com
```

and classify:

```text
Source: LinkedIn
```

Every job card must provide:

```text
Open LinkedIn Job
```

action.

---

# 6. Dashboard Module

Purpose:

Provide instant visibility into job search progress.

Widgets:

```text
Total Applications
Wishlist Count
Applied Count
Interview Count
Offer Count
Rejected Count
Tasks Due
Follow-Ups Pending
```

Metrics:

```text
Response Rate
Interview Rate
Offer Rate
```

Visualizations:

```text
Application Funnel
Activity Timeline
Status Distribution
Resume Performance
```

---

# 7. Job Tracking Module

Each job contains:

```text
Company Name
Role Title
LinkedIn URL
Source
Location
Work Type
Salary Range
Resume Used
Date Saved
Date Applied
Notes
Status
```

Supported statuses:

```text
Wishlist
Applied
Follow-Up
Interview
Offer
Rejected
```

---

# 8. Kanban Board Module

The Kanban Board is a primary project feature.

Requirements:

```text
Drag-and-Drop
Real-Time Persistence
Mobile Responsive
Column Counts
Independent Scrolling
Animations
Search
Filter
Sort
```

Columns:

```text
Wishlist
Applied
Follow-Up
Interview
Offer
Rejected
```

Card Display:

```text
Company
Role
Resume
LinkedIn Link
Current Status
Days Since Applied
```

---

# 9. Resume Management & Job-Specific Resume Workspace

IMPORTANT

The Resume Manager should not function as a simple file repository.

The primary purpose of resume management is to help users maintain master resumes and create job-specific resume versions for each application.

The application should distinguish between:

1. Resume Library
2. Job Resume Workspace

---

## Resume Library

The Resume Library stores reusable master resumes.

Examples:

```text
QA Lead Master Resume

Automation Resume

SDET Resume

Playwright Resume

Manager Resume
```

Users should be able to:

- Upload Resume
- Rename Resume
- Archive Resume
- Set Default Resume
- View Resume Statistics

Master resumes should remain reusable across multiple job applications.

---

## Job Resume Workspace

Every Job Application should support its own Resume Workspace.

Example:

```text
Microsoft

Role:
Senior QA Engineer

Resume Used:
Microsoft_Senior_QA_Engineer_Resume.pdf

Created From:
QA Lead Master Resume
```

The Job Resume Workspace should remain permanently linked to the job.

---

## Resume Customization Workflow

Required workflow:

```text
Find LinkedIn Job
        ↓
Save Job
        ↓
Select Base Resume
        ↓
Review Job Description
        ↓
Create Job-Specific Resume
        ↓
Customize Resume Notes
        ↓
Attach Resume To Job
        ↓
Open LinkedIn
        ↓
Apply Manually
```

---

## Job-Specific Resume Versions

Users must be able to create multiple customized resumes derived from a master resume.

Example:

```text
Master Resume:

QA Lead Resume
```

Generated Versions:

```text
Microsoft_Senior_QA_Engineer_Resume

Amazon_SDET_Resume

Atlassian_QA_Automation_Resume
```

Each resume version should maintain:

```text
Version Name

Parent Resume

Linked Job

Date Created

Notes

Application Outcome
```

---

## Resume Customization Notes

Each job-specific resume should support notes.

Example:

```text
Job:
Microsoft Senior QA Engineer

Emphasize:

- Playwright
- API Testing
- CI/CD
- Automation Framework Design

Reduce Emphasis:

- Manual Testing
```

These notes should be stored and editable.

---

## Resume Analytics

Track resume effectiveness.

Metrics:

```text
Applications

Interviews

Offers

Rejections

Interview Rate

Offer Conversion Rate
```

Example:

```text
QA Lead Resume

Applications: 25

Interviews: 6

Offers: 1

Interview Rate: 24%
```

---

## Resume Relationship Model

```text
Master Resume
      │
      ├── Job Resume Version
      │        └── Microsoft Job
      │
      ├── Job Resume Version
      │        └── Amazon Job
      │
      └── Job Resume Version
               └── Atlassian Job
```

---

## Integration With Job Tracker

Every Job should contain:

```text
Company

Role

LinkedIn URL

Resume Used

Resume Version

Resume Notes

Application Status
```

The selected resume version should always be visible from:

- Job Card
- Job Details
- Kanban Card
- Interview Workspace

---

## Future AI Resume Features

Prepare architecture for future implementation.

Do not fully implement.

### Resume Match Analysis

```text
Resume Match Score

Matching Skills

Missing Skills
```

### Resume Tailoring Suggestions

```text
Recommended Keywords

Recommended Skills

Experience To Highlight

Experience To Reduce
```

### Resume Optimization

```text
Role-Based Resume Recommendations

Company-Specific Recommendations
```

Architectural support should exist for these capabilities.

---

## UI Expectations

The Resume Manager should contain:

### Resume Library View

```text
Master Resumes

Resume Statistics

Resume Performance
```

### Job Resume Workspace View

```text
Selected Job

Selected Resume

Resume Notes

Version History

Application Outcome
```

The Resume Manager should feel like a Resume Customization Platform rather than a file-storage system.


# 10. Interview Tracker

Track:

```text
Company
Role
Interview Round
Date
Time
Mode
Meeting Link
Status
Outcome
Notes
```

Interview Rounds:

```text
HR
Technical 1
Technical 2
Managerial
Director
Offer Discussion
```

Status:

```text
Scheduled
Completed
Cancelled
Rescheduled
```

---

# 11. Interview Preparation Hub

IMPORTANT

Interview Preparation must be Job-Specific rather than Global.

The application should not show the same interview questions for every application.

Each Job Application should have its own dedicated Interview Preparation Workspace.

Example:

Microsoft
Senior QA Engineer

Amazon
SDET-II

Atlassian
Software Quality Engineer

Each job should maintain its own:

- Technical Questions
- Behavioral Questions
- Project Questions
- Company Research
- Mock Interview
- Interview Notes
- Follow-Up Notes

The Interview Preparation experience should feel personalized to the selected job.

---

## Interview Workspace Structure

Each Job contains:

```text
Job
 │
 ├── Resume Used
 │
 ├── Interview Rounds
 │     ├── HR
 │     ├── Technical 1
 │     ├── Technical 2
 │     └── Manager
 │
 └── Interview Preparation
       ├── Technical Questions
       ├── Behavioral Questions
       ├── Project Experiences
       ├── Company Research
       ├── Mock Interview
       ├── Interview Notes
       └── Follow-Up Notes
```

---

## Question Generation Rules

Questions should be prioritized using:

```text
Role Title
Job Description
Required Skills
Resume Used
Company Name
Interview Round
```

Example:

Microsoft
Senior QA Engineer

Skills:

Playwright
Java
API Testing
Azure
CI/CD
```

Then continue with your existing section:

```md
## Technical Question Bank

Categories:

Playwright
Selenium
Java
...
```

but **add this immediately**elow**:

````md
Questions should NOT be generic.

Questions should be filtered based on the selected job.

Example:

Job:
Microsoft Senior QA Engineer

Priority Questions:

- Playwright
- API Testing
- CI/CD
- Leadership
- Automation Architecture

Job:
Amazon SDET-II

Priority Questions:

- Java
- DSA
- API Testing
- Ownership
- Leadership Principles

# 12. Tasks & Follow-Ups

Users can create:

```text
Follow-Ups
Interview Tasks
Application Tasks
Recruiter Follow-Ups
Preparation Tasks
Deadlines
```

Fields:

```text
Title
Description
Priority
Due Date
Status
Linked Job
```

Views:

```text
Today
Upcoming
Overdue
Completed
```

---

# 13. Analytics Module

Provide meaningful insights.

---

## Funnel Analytics

```text
Wishlist
↓
Applied
↓
Interview
↓
Offer
```

Display:

```text
Application Rate
Response Rate
Interview Conversion
Offer Conversion
```

---

## Resume Effectiveness

Example:

```text
QA Resume

Applications: 30
Interviews: 8
Offers: 1
```

---

## Monthly Performance

Display:

```text
Applications
Interviews
Offers
```

by month.

---

## Status Distribution

Show breakdown across:

```text
Wishlist
Applied
Follow-Up
Interview
Offer
Rejected
```

---

# 14. Data Management

Support:

### Export

```text
JSON
```

### Import

```text
JSON
```

### Backup

```text
Download Backup
```

### Restore

```text
Restore Backup
```

### Demo Mode

```text
Load Demo Data
```

for presentation and testing.

---

# 15. Future AI Features (Architecture Ready)

Design architecture for future modules.

Do NOT fully implement.

### Resume Match

```text
Resume Match Score
Missing Skills
Matching Skills
```

### Resume Tailoring

```text
Suggested Keywords
Suggested Improvements
```

### AI Interview Copilot

```text
Role-Based Questions
Company-Specific Coaching
```

### AI Follow-Up Generator

```text
Recruiter Follow-Ups
Thank You Notes
Interview Follow-Ups
```

---

# 16. Verification & Documentation

Verify:

```text
Dashboard
Kanban
Persistence
Resume Manager
Interview Tracker
Interview Prep Hub
Analytics
Import / Export
Search
Filters
```

Document:

```text
Setup
Installation
Architecture
Features
Known Limitations
Deployment Steps
```

---

# Do NOT

- Create LinkedIn automation.
- Create LinkedIn scraping.
- Auto-apply for jobs.
- Store data on external servers.
- Require authentication.
- Require backend APIs.
- Invent AI functionality that is not implemented.
- Add unnecessary libraries.
- Create overly complex architecture.

---

# C — Context

## Project

AI Career Copilot

### Tagline

```text
Local-First LinkedIn Job Search Management &
Interview Preparation Platform
```

---

## Deployment

Target Deployment:

```text
Vercel
```

Data Persistence:

```text
IndexedDB
```

Storage:

```text
Local Only
```

---

## Primary Users

```text
Software Engineers
QA Engineers
SDETs
Developers
Tech Leads
Engineering Managers
Job Seekers
```

---

## Expected User Journey

```text
Find LinkedIn Job

↓

Save Job

↓

Assign Resume

↓

Apply Manually

↓

Track Progress

↓

Prepare For Interview

↓

Capture Learnings

↓

Analyze Results

↓

Improve Career Outcomes
```

---

# E — Example

## Example Application Flow

```text
Company:
Microsoft

Role:
Senior QA Engineer

URL:
https://linkedin.com/jobs/123
```

Workflow:

```text
Save Job

↓

Select Resume

↓

Apply Manually

↓

Move To Applied

↓

Schedule Interview

↓

Prepare Using Interview Hub

↓

Store Notes

↓

Move To Offer
```

---

# P — Parameters

## Technical Quality

- Production Quality
- Modular
- Maintainable
- Reusable
- Testable

## UI Quality

- SaaS Quality
- Modern
- Responsive
- Accessible

## Data Quality

- Local First
- Offline Friendly
- Reliable Persistence

## Architecture Quality

- Future AI Ready
- Modular Design
- Feature Isolation
- Extensible

---

# O — Output

Deliver:

```text
Complete React Application

Vite Setup

Tailwind Setup

IndexedDB Layer

Zustand Store

Kanban Board

Resume Manager

Interview Tracker

Interview Preparation Hub

Analytics Dashboard

Import / Export

Demo Data Support
```

---

## README Must Include

### User Flow Diagram

```mermaid
flowchart TD

    A[Find LinkedIn Job]
        --> B[Save Job]

    B --> C[Select Resume]

    C --> D[Open LinkedIn]

    D --> E[Apply Manually]

    E --> F[Move To Applied]

    F --> G[Interview]

    G --> H[Interview Prep Hub]

    H --> I[Technical Questions]

    H --> J[Behavioral Questions]

    H --> K[Mock Interview]

    G --> L[Interview Notes]

    L --> M[Offer]

    L --> N[Rejected]

    M --> O[Analytics]

    N --> O
```

### Architecture Diagram

```mermaid
flowchart LR

    User --> React

    React --> Zustand

    Zustand --> IndexedDB

    React --> Dashboard
    React --> Jobs
    React --> Kanban
    React --> Resumes
    React --> Interviews
    React --> InterviewPrep
    React --> Tasks
    React --> Analytics

    Analytics --> FutureAI
```

---

# T — Tone

Be technical, product-focused, implementation-oriented, and architecture-driven.

Build a portfolio-quality application that feels like a real SaaS product.

Prioritize:

- User Experience
- Maintainability
- Offline Functionality
- Interview Preparation
- Career Management
- Future AI Extensibility

over unnecessary complexity.

