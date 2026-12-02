import { AiError, type AiProviderAdapter } from './types';

function normalizeUrl(raw: string): string {
  return (raw || 'http://localhost:11434').trim().replace(/\/+$/, '');
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export const ollamaProvider: AiProviderAdapter = {
  id: 'ollama',
  label: 'Ollama (Local)',
  implemented: true,
  requiresApiKey: false,
  recommendedModels: ['llama3.2', 'qwen3', 'deepseek-r1', 'mistral'],

  async checkStatus(prefs) {
    const base = normalizeUrl(prefs.ollamaBaseUrl);
    try {
      const res = await fetchWithTimeout(`${base}/api/tags`, {}, 5000);
      if (!res.ok) {
        return { ready: false, detail: `Ollama responded with HTTP ${res.status} at ${base}.` };
      }
      const data = (await res.json()) as { models?: { name: string }[] };
      const availableModels = (data.models ?? []).map((m) => m.name);
      return {
        ready: true,
        detail: availableModels.length ? `Connected to Ollama (${availableModels.length} model${availableModels.length === 1 ? '' : 's'} installed)` : 'Connected to Ollama (no models pulled yet)',
        availableModels,
      };
    } catch {
      return {
        ready: false,
        detail: `Ollama is not reachable at ${base}. Start Ollama locally or configure another provider.`,
      };
    }
  },

  async completeJson(req, prefs) {
    const base = normalizeUrl(prefs.ollamaBaseUrl);
    const model = (req.model || prefs.selectedModels.ollama || 'llama3.2').trim();
    let res: Response;
    try {
      res = await fetchWithTimeout(
        `${base}/api/chat`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: req.system },
              { role: 'user', content: req.user },
            ],
            format: 'json',
            stream: false,
            options: {
              temperature: req.temperature,
              num_ctx: 16384,
            },
          }),
        },
        120_000,
      );
    } catch {
      throw new AiError(
        'OLLAMA_UNAVAILABLE',
        `Could not connect to local Ollama at ${base}. Start Ollama (e.g. "ollama serve" & "ollama pull ${model}") or switch to Personal Gemini in Settings.`,
        'ollama',
      );
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      if (res.status === 404) {
        throw new AiError(
          'OLLAMA_UNAVAILABLE',
          `Model "${model}" was not found in Ollama. Run "ollama pull ${model}" or choose another model.`,
          'ollama',
        );
      }
      throw new AiError('OLLAMA_UNAVAILABLE', `Ollama request failed (HTTP ${res.status}). ${errText.slice(0, 180)}`.trim(), 'ollama');
    }

    const data = (await res.json()) as { message?: { content?: string } };
    const text = (data.message?.content ?? '').trim();
    if (!text) {
      throw new AiError('AI_BAD_RESPONSE', 'Ollama returned an empty response. Try again or pick another model.', 'ollama');
    }
    return { text, model };
  },
};
