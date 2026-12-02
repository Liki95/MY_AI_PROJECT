export interface ResumeMatchResult {
  score: number;
  summary: string;
  matchingSkills: string[];
  missingSkills: string[];
  suggestedKeywords: string[];
  suggestedImprovements: string[];
}
export interface FollowUpResult {
  subject: string;
  body: string;
}
export interface GeneratedQuestion {
  question: string;
  answer: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  category: string;
  tags: string[];
}

export class AiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

async function call<T>(task: string, payload: unknown): Promise<{ result: T; model: string }> {
  let res: Response;
  try {
    res = await fetch('/api/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ task, payload }) });
  } catch {
    throw new AiError('NETWORK_ERROR', 'Could not reach the AI service. Core features keep working offline.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new AiError(body?.error?.code || 'AI_ERROR', body?.error?.message || `AI request failed (HTTP ${res.status}).`);
  return body as { result: T; model: string };
}

/** Optional AI layer. Gemini is called only from the server; the key never reaches the browser. */
export const ai = {
  async status(): Promise<{ configured: boolean }> {
    try {
      const res = await fetch('/api/ai');
      if (!res.ok) return { configured: false };
      return (await res.json()) as { configured: boolean };
    } catch {
      return { configured: false };
    }
  },
  resumeMatch: (p: { jobDescription: string; resumeText: string; role: string; company: string }) => call<ResumeMatchResult>('resume-match', p),
  followUp: (p: { kind: 'recruiter' | 'thank-you' | 'interview'; company: string; role: string; contactName?: string; notes?: string; daysSince?: number }) => call<FollowUpResult>('follow-up', p),
  interviewQuestions: (p: { role: string; company?: string; focus?: string; count: number; kind: 'technical' | 'behavioral' }) =>
    call<{ questions: GeneratedQuestion[] }>('interview-questions', p),
};
