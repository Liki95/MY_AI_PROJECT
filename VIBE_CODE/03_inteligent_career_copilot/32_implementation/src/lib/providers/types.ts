import type { AiPreferences, AiProviderId } from '../types';

export type AiErrorCode =
  | 'OLLAMA_UNAVAILABLE'
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
  | 'NETWORK_ERROR'
  | 'PROVIDER_NOT_IMPLEMENTED'
  | 'INVALID_INPUT'
  | 'AI_BAD_RESPONSE'
  | 'AI_ERROR';

export class AiError extends Error {
  code: AiErrorCode;
  provider?: AiProviderId;
  constructor(code: AiErrorCode, message: string, provider?: AiProviderId) {
    super(message);
    this.code = code;
    this.provider = provider;
  }
}

export function defaultAiPreferences(): AiPreferences {
  const ollamaUrl =
    (typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_OLLAMA_BASE_URL) ||
    'http://localhost:11434';
  return {
    activeProvider: 'ollama',
    selectedModels: {
      ollama: 'llama3.2',
      gemini: 'gemini-3.1-flash-lite',
      openai: 'gpt-4o-mini',
      groq: 'llama-3.3-70b-versatile',
      deepseek: 'deepseek-chat',
    },
    temperature: 0.2,
    ollamaBaseUrl: ollamaUrl,
    geminiMode: 'personal',
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeAiPreferences(raw: Partial<AiPreferences> | undefined): AiPreferences {
  const d = defaultAiPreferences();
  if (!raw || typeof raw !== 'object') return d;
  return {
    activeProvider: ['ollama', 'gemini', 'openai', 'groq', 'deepseek'].includes(raw.activeProvider as string)
      ? (raw.activeProvider as AiProviderId)
      : d.activeProvider,
    selectedModels: { ...d.selectedModels, ...(raw.selectedModels ?? {}) },
    temperature: typeof raw.temperature === 'number' && raw.temperature >= 0 && raw.temperature <= 1 ? raw.temperature : d.temperature,
    ollamaBaseUrl: typeof raw.ollamaBaseUrl === 'string' && raw.ollamaBaseUrl.trim() ? raw.ollamaBaseUrl.trim().replace(/\/+$/, '') : d.ollamaBaseUrl,
    geminiMode: raw.geminiMode === 'platform' ? 'platform' : 'personal',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : d.updatedAt,
  };
}

export interface AiProviderRequest {
  system: string;
  user: string;
  model: string;
  temperature: number;
}

export interface AiProviderAdapter {
  readonly id: AiProviderId;
  readonly label: string;
  readonly implemented: boolean;
  readonly requiresApiKey: boolean;
  readonly recommendedModels: readonly string[];
  checkStatus(prefs: AiPreferences): Promise<{ ready: boolean; detail: string; availableModels?: string[] }>;
  completeJson(req: AiProviderRequest, prefs: AiPreferences): Promise<{ text: string; model: string }>;
}
