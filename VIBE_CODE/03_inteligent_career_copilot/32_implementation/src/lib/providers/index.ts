import type { AiProviderId } from '../types';
import { geminiProvider } from './gemini';
import { deepseekProvider, groqProvider, openaiProvider } from './futureProviders';
import { ollamaProvider } from './ollama';
import type { AiProviderAdapter } from './types';

export const PROVIDER_REGISTRY: Record<AiProviderId, AiProviderAdapter> = {
  ollama: ollamaProvider,
  gemini: geminiProvider,
  openai: openaiProvider,
  groq: groqProvider,
  deepseek: deepseekProvider,
};

export function getProviderAdapter(id: AiProviderId): AiProviderAdapter {
  return PROVIDER_REGISTRY[id] ?? ollamaProvider;
}

export * from './types';
