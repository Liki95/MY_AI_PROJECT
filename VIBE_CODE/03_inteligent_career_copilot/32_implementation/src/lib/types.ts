export const JOB_STATUSES = ['Wishlist', 'Applied', 'Follow-Up', 'Interview', 'Offer', 'Rejected'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const WORK_TYPES = ['Remote', 'Hybrid', 'On-site'] as const;
export type WorkType = (typeof WORK_TYPES)[number];

export type JobSource = 'LinkedIn' | 'Other';

export const TECH_CATEGORIES = [
  'Playwright', 'Selenium', 'Java', 'SQL', 'API Testing', 'Automation Frameworks', 'CI/CD', 'Git', 'Docker', 'Kubernetes', 'Cloud', 'Performance Testing', 'Security Testing',
] as const;
export const BEHAVIORAL_CATEGORIES = [
  'Agile', 'Scrum', 'Leadership', 'Mentoring', 'Defect Management', 'Stakeholder Handling', 'Communication', 'Conflict Resolution', 'Project Delivery',
] as const;
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;
export const CONFIDENCE = ['Low', 'Medium', 'High'] as const;
export type Confidence = (typeof CONFIDENCE)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];

export interface Question {
  id: string;
  kind: 'technical' | 'behavioral';
  category: string;
  question: string;
  answer: string;
  tags: string[];
  difficulty: Difficulty;
  lastReviewed: string | null;
  confidence: Confidence;
  notes: string;
  builtin: boolean;
}

export interface Project {
  id: string;
  name: string;
  domain: string;
  responsibilities: string;
  challenges: string;
  achievements: string;
  technologies: string;
  questionsAsked: string;
  lessonsLearned: string;
}

export interface CompanyResearch {
  researchNotes: string;
  focusAreas: string[];
  experiences: string;
  importantTopics: string;
}

/** Legacy global record shape kept for backward-compatible migration & JSON import. */
export interface CompanyPrep extends CompanyResearch {
  id: string;
  company: string;
  role: string;
}

export interface InterviewNote {
  id: string;
  company: string;
  role: string;
  round: string;
  questionsAsked: string;
  answersGiven: string;
  feedback: string;
  lessons: string;
  createdAt: string;
}

export interface MockSession {
  id: string;
  category: string;
  date: string;
  total: number;
  highConfidence: number;
  results: { questionId: string; confidence: Confidence }[];
}

export interface InterviewWorkspace {
  createdAt: string;
  updatedAt: string;
  technicalQuestions: Question[];
  behavioralQuestions: Question[];
  projects: Project[];
  companyResearch: CompanyResearch;
  mockSessions: MockSession[];
  interviewNotes: InterviewNote[];
  followUpNotes: string;
}

export interface FileRef {
  blobId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  storagePath: string | null; // Firebase Storage path: users/{uid}/resumes/{blobId}/{fileName}
  uploadedAt: string | null;
}

export const AI_PROVIDERS = ['ollama', 'gemini', 'openai', 'groq', 'deepseek'] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number];
export type GeminiMode = 'personal' | 'platform';

export interface AiPreferences {
  activeProvider: AiProviderId; // Default: 'ollama'
  selectedModels: Record<AiProviderId, string>;
  temperature: number; // Default: 0.2
  ollamaBaseUrl: string;
  geminiMode: GeminiMode; // Default: 'personal' ('platform' reserved for future)
  updatedAt: string;
}

export interface ResumeAiTailoring {
  matchScore?: number;
  matchingSkills?: string[];
  missingSkills?: string[];
  recommendedKeywords?: string[];
  experienceToHighlight?: string[];
  experienceToReduce?: string[];
  analyzedAt?: string;
}

export interface JobResumeVersion {
  id: string;
  versionName: string;
  parentResumeId: string | null;
  parentResumeName: string;
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
  file: Blob | null;
  fileRef?: FileRef | null;
  text: string;
  emphasize: string[];
  reduceEmphasis: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
  /** Architectural support for future AI Resume Match & Tailoring analysis */
  aiTailoring?: ResumeAiTailoring;
}

export interface Job {
  id: string;
  company: string;
  role: string;
  url: string;
  source: JobSource;
  location: string;
  workType: WorkType;
  salary: string;
  resumeId: string | null;
  resumeVersion?: JobResumeVersion;
  dateSaved: string; // ISO
  dateApplied: string | null; // ISO
  notes: string;
  jobDescription: string; // optional, used by AI Resume Match & workspace context
  status: JobStatus;
  statusHistory: { status: JobStatus; at: string }[];
  updatedAt: string;
  clientUpdatedAtMs?: number;
  deletedAt?: string | null;
  interviewWorkspace?: InterviewWorkspace;
}

export interface Resume {
  id: string;
  name: string;
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
  file: Blob | null;
  fileRef?: FileRef | null;
  text: string;
  archived: boolean;
  isDefault: boolean;
  createdAt: string;
  updatedAt?: string;
  clientUpdatedAtMs?: number;
  deletedAt?: string | null;
}

export const INTERVIEW_ROUNDS = ['HR', 'Technical 1', 'Technical 2', 'Managerial', 'Director', 'Offer Discussion'] as const;
export const INTERVIEW_MODES = ['Video', 'Phone', 'On-site'] as const;
export const INTERVIEW_STATUSES = ['Scheduled', 'Completed', 'Cancelled', 'Rescheduled'] as const;
export const INTERVIEW_OUTCOMES = ['Pending', 'Passed', 'Failed', 'Offer'] as const;

export interface Interview {
  id: string;
  jobId: string | null;
  company: string;
  role: string;
  round: (typeof INTERVIEW_ROUNDS)[number];
  date: string; // yyyy-mm-dd
  time: string; // HH:mm
  mode: (typeof INTERVIEW_MODES)[number];
  meetingLink: string;
  status: (typeof INTERVIEW_STATUSES)[number];
  outcome: (typeof INTERVIEW_OUTCOMES)[number];
  notes: string;
  updatedAt?: string;
  clientUpdatedAtMs?: number;
  deletedAt?: string | null;
}

export const TASK_TYPES = ['Follow-Up', 'Interview Task', 'Application Task', 'Recruiter Follow-Up', 'Preparation Task', 'Deadline'] as const;
export const PRIORITIES = ['Low', 'Medium', 'High'] as const;

export interface Task {
  id: string;
  title: string;
  description: string;
  type: (typeof TASK_TYPES)[number];
  priority: (typeof PRIORITIES)[number];
  dueDate: string; // yyyy-mm-dd
  status: 'Open' | 'Done';
  jobId: string | null;
  completedAt: string | null;
  updatedAt?: string;
  clientUpdatedAtMs?: number;
  deletedAt?: string | null;
}

export interface Activity {
  id: string;
  type: 'job' | 'status' | 'interview' | 'task' | 'resume' | 'prep' | 'data';
  message: string;
  at: string;
  jobId?: string | null;
  updatedAt?: string;
  clientUpdatedAtMs?: number;
  deletedAt?: string | null;
}

export interface Snapshot {
  jobs: Job[];
  resumes: Resume[];
  interviews: Interview[];
  tasks: Task[];
  activities: Activity[];
  aiPreferences?: AiPreferences;
  // Legacy global arrays retained optionally for non-destructive migration & older backup imports
  questions?: Question[];
  projects?: Project[];
  companies?: CompanyPrep[];
  notes?: InterviewNote[];
  mocks?: MockSession[];
}
