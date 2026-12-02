import { buildAiPrompt, normalizeAiOutput, parseAiJson, type AiTaskKind } from './aiPrompts';
import { AiError, defaultAiPreferences, getProviderAdapter } from './providers';
import type { AiPreferences, AiProviderId } from './types';

export { AiError } from './providers';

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

export interface ProviderStatus {
  provider: AiProviderId;
  label: string;
  model: string;
  ready: boolean;
  detail: string;
  availableModels?: string[];
}

export function isFallbackSuggested(err: unknown): boolean {
  if (!(err instanceof AiError)) return false;
  return ['OLLAMA_UNAVAILABLE', 'MISSING_API_KEY', 'INVALID_API_KEY', 'NETWORK_ERROR', 'PROVIDER_NOT_IMPLEMENTED'].includes(err.code);
}

let prefsGetter: () => AiPreferences = defaultAiPreferences;

/** Registers live store getter so `ai.*` always respects the user's synced AI provider preferences without circular imports. */
export function bindAiPreferencesGetter(fn: () => AiPreferences) {
  prefsGetter = fn;
}

async function runWithActiveProvider<T>(task: AiTaskKind, payload: Record<string, unknown>, prefsOverride?: AiPreferences): Promise<{ result: T; model: string; provider: AiProviderId }> {
  const prefs = prefsOverride ?? prefsGetter();
  const adapter = getProviderAdapter(prefs.activeProvider);
  const built = buildAiPrompt(task, payload);
  if ('error' in built) {
    throw new AiError('INVALID_INPUT', built.error, adapter.id);
  }
  const model = prefs.selectedModels[adapter.id] || adapter.recommendedModels[0] || '';
  const raw = await adapter.completeJson(
    {
      system: built.system,
      user: built.user,
      model,
      temperature: prefs.temperature,
    },
    prefs,
  );
  const parsed = parseAiJson(raw.text);
  if (!parsed) {
    throw new AiError('AI_BAD_RESPONSE', `${adapter.label} returned non-JSON output. Try running again or switching models.`, adapter.id);
  }
  const normalized = normalizeAiOutput(task, parsed);
  if (!normalized) {
    throw new AiError('AI_BAD_RESPONSE', `${adapter.label} returned an incomplete response. Please try again.`, adapter.id);
  }
  return { result: normalized as T, model: raw.model, provider: adapter.id };
}

/** Multi-provider AI layer: defaults to local Ollama, supports Personal Gemini Key, and prepares Phase 2 interfaces. */
export const ai = {
  async status(prefsOverride?: AiPreferences): Promise<ProviderStatus> {
    const prefs = prefsOverride ?? prefsGetter();
    const adapter = getProviderAdapter(prefs.activeProvider);
    const model = prefs.selectedModels[adapter.id] || adapter.recommendedModels[0] || '';
    const check = await adapter.checkStatus(prefs);
    return {
      provider: adapter.id,
      label: adapter.label,
      model,
      ready: check.ready,
      detail: check.detail,
      availableModels: check.availableModels,
    };
  },
  resumeMatch: (p: { jobDescription: string; resumeText: string; role: string; company: string }, prefsOverride?: AiPreferences) =>
    runWithActiveProvider<ResumeMatchResult>('resume-match', p, prefsOverride),
  followUp: (p: { kind: 'recruiter' | 'thank-you' | 'interview'; company: string; role: string; contactName?: string; notes?: string; daysSince?: number }, prefsOverride?: AiPreferences) =>
    runWithActiveProvider<FollowUpResult>('follow-up', p, prefsOverride),
  interviewQuestions: (p: { role: string; company?: string; focus?: string; count: number; kind: 'technical' | 'behavioral' }, prefsOverride?: AiPreferences) =>
    runWithActiveProvider<{ questions: GeneratedQuestion[] }>('interview-questions', p, prefsOverride),
};
