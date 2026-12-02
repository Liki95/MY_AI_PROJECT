import { AiError, type AiProviderAdapter } from './types';

function createFutureStub(
  id: 'openai' | 'groq' | 'deepseek',
  label: string,
  recommendedModels: readonly string[],
): AiProviderAdapter {
  return {
    id,
    label,
    implemented: false,
    requiresApiKey: true,
    recommendedModels,
    async checkStatus() {
      return {
        ready: false,
        detail: `${label} provider interface is prepared for Phase 2. Use Ollama or Personal Gemini for now.`,
        availableModels: [...recommendedModels],
      };
    },
    async completeJson() {
      throw new AiError(
        'PROVIDER_NOT_IMPLEMENTED',
        `${label} is scheduled for Phase 2. Configure Ollama (Default) or Personal Gemini Key in Settings.`,
        id,
      );
    },
  };
}

export const openaiProvider = createFutureStub('openai', 'OpenAI (Phase 2)', ['gpt-4o-mini', 'gpt-4.1-mini']);
export const groqProvider = createFutureStub('groq', 'Groq (Phase 2)', ['llama-3.3-70b-versatile', 'qwen-qwq-32b']);
export const deepseekProvider = createFutureStub('deepseek', 'DeepSeek (Phase 2)', ['deepseek-chat', 'deepseek-reasoner']);
