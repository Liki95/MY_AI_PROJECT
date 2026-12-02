import type { InterviewWorkspace, Job, Question } from './types';

function tsMs(item: { clientUpdatedAtMs?: number; updatedAt?: string } | undefined): number {
  if (!item) return 0;
  if (typeof item.clientUpdatedAtMs === 'number' && Number.isFinite(item.clientUpdatedAtMs)) {
    return item.clientUpdatedAtMs;
  }
  if (item.updatedAt) {
    const parsed = Date.parse(item.updatedAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

/** Generic Last-Write-Wins merge for flat entities (Resume, Interview, Task, Activity). */
export function mergeSimple<T extends { updatedAt?: string; clientUpdatedAtMs?: number; deletedAt?: string | null }>(
  local: T,
  remote: T,
): T {
  const localMs = tsMs(local);
  const remoteMs = tsMs(remote);
  if (remoteMs > localMs) return remote;
  if (localMs > remoteMs) return local;
  return (remote.updatedAt ?? '') >= (local.updatedAt ?? '') ? remote : local;
}

function mergeById<T extends { id: string }>(
  localList: T[],
  remoteList: T[],
  pick: (a: T, b: T) => T,
): T[] {
  const map = new Map<string, T>();
  for (const item of remoteList) map.set(item.id, item);
  for (const item of localList) {
    const existing = map.get(item.id);
    map.set(item.id, existing ? pick(item, existing) : item);
  }
  return Array.from(map.values());
}

function pickQuestion(local: Question, remote: Question): Question {
  const lRev = local.lastReviewed ? Date.parse(local.lastReviewed) : 0;
  const rRev = remote.lastReviewed ? Date.parse(remote.lastReviewed) : 0;
  if (rRev > lRev) return remote;
  if (lRev > rRev) return local;
  return remote.confidence !== 'Low' && local.confidence === 'Low' ? remote : local;
}

function mergeWorkspace(localWs: InterviewWorkspace | undefined, remoteWs: InterviewWorkspace | undefined): InterviewWorkspace | undefined {
  if (!localWs) return remoteWs;
  if (!remoteWs) return localWs;
  const remoteNewer = (remoteWs.updatedAt || '') >= (localWs.updatedAt || '');
  return {
    createdAt: localWs.createdAt <= remoteWs.createdAt ? localWs.createdAt : remoteWs.createdAt,
    updatedAt: remoteNewer ? remoteWs.updatedAt : localWs.updatedAt,
    technicalQuestions: mergeById(localWs.technicalQuestions, remoteWs.technicalQuestions, pickQuestion),
    behavioralQuestions: mergeById(localWs.behavioralQuestions, remoteWs.behavioralQuestions, pickQuestion),
    projects: mergeById(localWs.projects, remoteWs.projects, (a) => a),
    companyResearch: remoteNewer ? remoteWs.companyResearch : localWs.companyResearch,
    mockSessions: mergeById(localWs.mockSessions, remoteWs.mockSessions, (a) => a).sort((a, b) => b.date.localeCompare(a.date)),
    interviewNotes: mergeById(localWs.interviewNotes, remoteWs.interviewNotes, (a, b) => (b.createdAt > a.createdAt ? b : a)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    followUpNotes: remoteNewer ? remoteWs.followUpNotes : localWs.followUpNotes,
  };
}

/**
 * Granular conflict resolution for Job documents edited offline on multiple devices.
 * Preserves concurrent edits across scalar fields, status history, JobResumeVersion, and InterviewWorkspace.
 */
export function mergeJob(local: Job, remote: Job): Job {
  const localMs = tsMs(local);
  const remoteMs = tsMs(remote);
  const base = remoteMs >= localMs ? remote : local;
  const other = remoteMs >= localMs ? local : remote;

  // Union statusHistory entries deduplicated by status + timestamp
  const seen = new Set<string>();
  const statusHistory = [...local.statusHistory, ...remote.statusHistory]
    .filter((h) => {
      const k = `${h.status}@${h.at}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .sort((a, b) => a.at.localeCompare(b.at));

  // Merge resumeVersion by its own updatedAt while preserving any locally cached Blob
  let resumeVersion = base.resumeVersion;
  if (local.resumeVersion && remote.resumeVersion) {
    const picked = (remote.resumeVersion.updatedAt || '') >= (local.resumeVersion.updatedAt || '')
      ? remote.resumeVersion
      : local.resumeVersion;
    const localBlob = local.resumeVersion.fileRef?.blobId === picked.fileRef?.blobId ? local.resumeVersion.file : null;
    resumeVersion = { ...picked, file: picked.file ?? localBlob ?? null };
  } else {
    resumeVersion = base.resumeVersion ?? other.resumeVersion;
  }

  return {
    ...base,
    statusHistory,
    resumeVersion,
    interviewWorkspace: mergeWorkspace(local.interviewWorkspace, remote.interviewWorkspace),
    updatedAt: (remote.updatedAt || '') >= (local.updatedAt || '') ? remote.updatedAt : local.updatedAt,
    clientUpdatedAtMs: Math.max(localMs, remoteMs),
  };
}
