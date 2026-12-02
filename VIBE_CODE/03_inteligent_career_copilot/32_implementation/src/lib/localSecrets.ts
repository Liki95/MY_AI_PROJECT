import type { AiProviderId } from './types';

const STORAGE_KEY = 'acc-device-ai-secrets-v1';

type SecretMap = Partial<Record<AiProviderId, string>>;

// In-memory fallback for non-browser/test environments where localStorage is unavailable
let memorySecrets: SecretMap = {};

function readSecrets(): SecretMap {
  try {
    if (typeof localStorage === 'undefined') return memorySecrets;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SecretMap) : {};
  } catch {
    return memorySecrets;
  }
}

function writeSecrets(next: SecretMap): void {
  memorySecrets = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    /* ignore storage quota/privacy mode errors */
  }
}

/** Reads a provider's personal API key from device-local storage only. Never synced to cloud. */
export function getLocalApiKey(provider: AiProviderId): string {
  const val = readSecrets()[provider];
  return typeof val === 'string' ? val.trim() : '';
}

/** Saves a provider's personal API key strictly on this device. */
export function setLocalApiKey(provider: AiProviderId, key: string): void {
  const trimmed = key.trim();
  const next = { ...readSecrets() };
  if (trimmed) next[provider] = trimmed;
  else delete next[provider];
  writeSecrets(next);
}

/** Clears a provider's personal API key from this device. */
export function clearLocalApiKey(provider: AiProviderId): void {
  const next = { ...readSecrets() };
  delete next[provider];
  writeSecrets(next);
}

/** Returns true if a non-empty personal API key is saved locally for the given provider. */
export function hasLocalApiKey(provider: AiProviderId): boolean {
  return getLocalApiKey(provider).length > 0;
}
