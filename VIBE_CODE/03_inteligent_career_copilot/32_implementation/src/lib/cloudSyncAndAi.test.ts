import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { ai, isFallbackSuggested } from './ai';
import {
  clearGuestStores, getActiveDbName, loadGuestSnapshot, putItem, setActiveWorkspaceDb, stripBlobsForFirestore,
  userDbName,
} from './db';
import { clearLocalApiKey, getLocalApiKey, hasLocalApiKey, setLocalApiKey } from './localSecrets';
import { mergeJob } from './merge';
import { AiError, defaultAiPreferences } from './providers';
import type { Job, Resume } from './types';
import { useStore } from '@/store/useStore';

beforeEach(() => {
  clearLocalApiKey('gemini');
  clearLocalApiKey('openai');
});

describe('cloud sync architecture & multi-provider AI', () => {
  it('isolates IndexedDB databases per user UID vs Guest workspace', async () => {
    setActiveWorkspaceDb(null);
    expect(getActiveDbName()).toBe('ai-career-copilot');
    await clearGuestStores(['jobs', 'resumes', 'interviews', 'tasks', 'activities']);
    await putItem('jobs', {
      id: 'guest-j1', company: 'GuestCorp', role: 'QA', url: '', source: 'Other', location: '', workType: 'Remote',
      salary: '', resumeId: null, dateSaved: '2026-03-01T00:00:00Z', dateApplied: null, notes: '', jobDescription: '',
      status: 'Wishlist', statusHistory: [], updatedAt: '2026-03-01T00:00:00Z',
    });

    setActiveWorkspaceDb('user-abc');
    expect(getActiveDbName()).toBe(userDbName('user-abc'));
    await putItem('jobs', {
      id: 'u1-j1', company: 'UserACorp', role: 'SDET', url: '', source: 'Other', location: '', workType: 'Remote',
      salary: '', resumeId: null, dateSaved: '2026-03-01T00:00:00Z', dateApplied: null, notes: '', jobDescription: '',
      status: 'Applied', statusHistory: [], updatedAt: '2026-03-01T00:00:00Z',
    });

    setActiveWorkspaceDb('user-xyz');
    expect(getActiveDbName()).toBe(userDbName('user-xyz'));
    const guestSnap = await loadGuestSnapshot();
    expect(guestSnap.jobs.map((j) => j.id)).toEqual(['guest-j1']);

    setActiveWorkspaceDb(null);
  });

  it('strips binary Blobs from Firestore documents while retaining FileRef metadata', () => {
    const fakeBlob = new Blob(['%PDF-1.4 demo'], { type: 'application/pdf' });
    const resume: Resume = {
      id: 'r1',
      name: 'QA Lead Master',
      fileName: 'QA_Lead.pdf',
      fileType: 'application/pdf',
      fileSize: fakeBlob.size,
      file: fakeBlob,
      fileRef: {
        blobId: 'sha-123',
        fileName: 'QA_Lead.pdf',
        fileType: 'application/pdf',
        fileSize: fakeBlob.size,
        storagePath: 'users/u1/resumes/sha-123/QA_Lead.pdf',
        uploadedAt: '2026-03-01T00:00:00Z',
      },
      text: 'Playwright automation lead',
      archived: false,
      isDefault: true,
      createdAt: '2026-03-01T00:00:00Z',
    };

    const clean = stripBlobsForFirestore(resume);
    expect(clean.file).toBeNull();
    expect(clean.fileRef?.storagePath).toBe('users/u1/resumes/sha-123/QA_Lead.pdf');
    expect(clean.text).toBe('Playwright automation lead');
  });

  it('merges concurrent offline Job + Interview Workspace edits across devices without losing prep progress', () => {
    const localJob: Job = {
      id: 'j-sync-1', company: 'Microsoft', role: 'Senior QA Engineer', url: '', source: 'LinkedIn',
      location: 'Hyderabad', workType: 'Hybrid', salary: '50 LPA', resumeId: 'r1',
      dateSaved: '2026-03-01T00:00:00Z', dateApplied: '2026-03-02T00:00:00Z', notes: 'Updated on laptop',
      jobDescription: 'Playwright', status: 'Interview',
      statusHistory: [{ status: 'Wishlist', at: '2026-03-01T00:00:00Z' }, { status: 'Applied', at: '2026-03-02T00:00:00Z' }],
      updatedAt: '2026-03-05T10:00:00Z', clientUpdatedAtMs: 2000,
      interviewWorkspace: {
        createdAt: '2026-03-02T00:00:00Z', updatedAt: '2026-03-05T09:00:00Z',
        technicalQuestions: [
          { id: 'q1', kind: 'technical', category: 'Playwright', question: 'Auto-waiting?', answer: 'Built-in', tags: [], difficulty: 'Easy', lastReviewed: null, confidence: 'Low', notes: '', builtin: true },
          { id: 'q-laptop', kind: 'technical', category: 'CI/CD', question: 'Shard Playwright?', answer: 'Use --shard', tags: [], difficulty: 'Medium', lastReviewed: null, confidence: 'Low', notes: '', builtin: false },
        ],
        behavioralQuestions: [], projects: [],
        companyResearch: { researchNotes: 'Laptop notes', focusAreas: ['Playwright'], experiences: '', importantTopics: '' },
        mockSessions: [], interviewNotes: [], followUpNotes: '',
      },
    };

    const remoteJob: Job = {
      ...localJob,
      notes: 'Older note',
      statusHistory: [{ status: 'Wishlist', at: '2026-03-01T00:00:00Z' }, { status: 'Interview', at: '2026-03-04T00:00:00Z' }],
      updatedAt: '2026-03-05T08:00:00Z', clientUpdatedAtMs: 1000,
      interviewWorkspace: {
        createdAt: '2026-03-02T00:00:00Z', updatedAt: '2026-03-05T08:30:00Z',
        technicalQuestions: [
          { id: 'q1', kind: 'technical', category: 'Playwright', question: 'Auto-waiting?', answer: 'Built-in', tags: [], difficulty: 'Easy', lastReviewed: '2026-03-05T08:30:00Z', confidence: 'High', notes: 'Practiced on mobile', builtin: true },
        ],
        behavioralQuestions: [], projects: [],
        companyResearch: { researchNotes: '', focusAreas: [], experiences: '', importantTopics: '' },
        mockSessions: [{ id: 'm-mobile', category: 'Technical', date: '2026-03-05T08:30:00Z', total: 5, highConfidence: 4, results: [] }],
        interviewNotes: [], followUpNotes: '',
      },
    };

    const merged = mergeJob(localJob, remoteJob);
    expect(merged.notes).toBe('Updated on laptop');
    expect(merged.statusHistory).toHaveLength(3);
    expect(merged.interviewWorkspace!.technicalQuestions).toHaveLength(2);
    expect(merged.interviewWorkspace!.technicalQuestions.find((q) => q.id === 'q1')!.confidence).toBe('High');
    expect(merged.interviewWorkspace!.mockSessions.map((m) => m.id)).toContain('m-mobile');
  });

  it('defaults AI provider to Ollama, keeps Personal Gemini API keys device-local, and never exports secrets', async () => {
    const prefs = defaultAiPreferences();
    expect(prefs.activeProvider).toBe('ollama');
    expect(prefs.ollamaBaseUrl).toBe('http://localhost:11434');
    expect(prefs.selectedModels.ollama).toBe('llama3.2');

    setLocalApiKey('gemini', 'AIza-test-secret-key-999');
    expect(hasLocalApiKey('gemini')).toBe(true);
    expect(getLocalApiKey('gemini')).toBe('AIza-test-secret-key-999');

    await useStore.getState().updateAiPreferences({ activeProvider: 'gemini', geminiMode: 'personal', temperature: 0.4 });
    const exported = await useStore.getState().exportData({ includeFiles: false });
    const jsonText = await exported.text();
    expect(jsonText).not.toContain('AIza-test-secret-key-999');
    expect(JSON.parse(jsonText).data.aiPreferences.activeProvider).toBe('gemini');
    expect(JSON.parse(jsonText).data.aiPreferences.temperature).toBe(0.4);
  });

  it('raises actionable fallback errors for missing Personal Gemini keys and Phase 2 provider stubs', async () => {
    const prefs = defaultAiPreferences();
    prefs.activeProvider = 'gemini';
    prefs.geminiMode = 'personal';
    await expect(
      ai.followUp({ kind: 'recruiter', company: 'Stripe', role: 'SDET' }, prefs),
    ).rejects.toSatisfy((e: AiError) => e.code === 'MISSING_API_KEY' && isFallbackSuggested(e));

    prefs.activeProvider = 'openai';
    await expect(
      ai.followUp({ kind: 'recruiter', company: 'Stripe', role: 'SDET' }, prefs),
    ).rejects.toSatisfy((e: AiError) => e.code === 'PROVIDER_NOT_IMPLEMENTED' && isFallbackSuggested(e));
  });
});
