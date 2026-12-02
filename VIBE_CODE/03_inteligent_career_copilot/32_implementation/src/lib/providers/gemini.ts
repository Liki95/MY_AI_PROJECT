import { getLocalApiKey } from '../localSecrets';
import { AiError, type AiProviderAdapter } from './types';

const GEMINI_DIRECT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export const geminiProvider: AiProviderAdapter = {
  id: 'gemini',
  label: 'Google Gemini (Personal Key)',
  implemented: true,
  requiresApiKey: true,
  recommendedModels: ['gemini-3.1-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro'],

  async checkStatus(prefs) {
    if (prefs.geminiMode === 'platform') {
      return {
        ready: false,
        detail: 'Platform Gemini is reserved for a future release. Select Personal Gemini Key or Ollama.',
      };
    }
    const key = getLocalApiKey('gemini');
    if (!key) {
      return {
        ready: false,
        detail: 'No personal Gemini API key saved on this device.',
      };
    }
    return {
      ready: true,
      detail: 'Personal Gemini API key saved locally on this device (never synced).',
      availableModels: [...this.recommendedModels],
    };
  },

  async completeJson(req, prefs) {
    if (prefs.geminiMode === 'platform') {
      throw new AiError(
        'PROVIDER_NOT_IMPLEMENTED',
        'Platform Gemini mode is reserved for a future update. Switch to Personal Gemini Key or Ollama.',
        'gemini',
      );
    }
    const apiKey = getLocalApiKey('gemini');
    if (!apiKey) {
      throw new AiError(
        'MISSING_API_KEY',
        'Personal Gemini API key is missing on this device. Add your key in Settings or switch back to Ollama.',
        'gemini',
      );
    }

    const model = (req.model || prefs.selectedModels.gemini || 'gemini-3.1-flash-lite').trim();
    let res: Response;
    try {
      res = await fetch(`${GEMINI_DIRECT_BASE}/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: {
          'x-goog-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: [{ role: 'user', parts: [{ text: req.user }] }],
          generationConfig: {
            temperature: req.temperature,
            maxOutputTokens: 6000,
            responseMimeType: 'application/json',
          },
        }),
      });
    } catch {
      throw new AiError(
        'NETWORK_ERROR',
        'Could not reach Google Gemini API. Check your internet connection or switch back to local Ollama.',
        'gemini',
      );
    }

    if (res.status === 401 || res.status === 403 || res.status === 400) {
      const errBody = await res.json().catch(() => null) as { error?: { message?: string } } | null;
      const msg = errBody?.error?.message ?? '';
      if (res.status === 401 || res.status === 403 || /api key/i.test(msg)) {
        throw new AiError('INVALID_API_KEY', 'Your personal Gemini API key was rejected. Check the key in Settings or switch back to Ollama.', 'gemini');
      }
      throw new AiError('AI_ERROR', msg || `Gemini rejected the request (HTTP ${res.status}).`, 'gemini');
    }
    if (res.status === 429) {
      throw new AiError('RATE_LIMITED', 'Gemini quota / rate limit reached for your personal key.', 'gemini');
    }
    if (!res.ok) {
      throw new AiError('NETWORK_ERROR', `Gemini returned HTTP ${res.status}. Try again or switch to Ollama.`, 'gemini');
    }

    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
    if (!text) {
      throw new AiError('AI_BAD_RESPONSE', 'Gemini returned an empty response. Please try again.', 'gemini');
    }
    return { text, model };
  },
};
