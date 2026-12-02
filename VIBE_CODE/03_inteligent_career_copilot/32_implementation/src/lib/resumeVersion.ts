import type { Job, JobResumeVersion, Resume } from './types';
import { nowIso, uid } from './utils';

/** Generates a clean default job-specific resume version name, e.g. Microsoft_Senior_QA_Engineer_Resume. */
export function suggestVersionName(company: string, role: string): string {
  const clean = (s: string) =>
    s
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  const parts = [clean(company), clean(role), 'Resume'].filter(Boolean);
  return parts.length > 1 ? parts.join('_') : 'Custom_Job_Resume';
}

export interface ResolvedJobResume {
  displayName: string;
  isCustomVersion: boolean;
  masterResume: Resume | undefined;
  version: JobResumeVersion | undefined;
  effectiveText: string;
}

/** Resolves the effective resume (job-specific version first, falling back to master resume). */
export function resolveJobResume(job: Pick<Job, 'resumeId' | 'resumeVersion'>, resumes: Resume[]): ResolvedJobResume {
  const version = job.resumeVersion;
  const masterId = version?.parentResumeId ?? job.resumeId;
  const masterResume = masterId ? resumes.find((r) => r.id === masterId) : undefined;
  if (version) {
    return {
      displayName: version.versionName,
      isCustomVersion: true,
      masterResume,
      version,
      effectiveText: version.text.trim() ? version.text : (masterResume?.text ?? ''),
    };
  }
  return {
    displayName: masterResume?.name ?? 'No resume',
    isCustomVersion: false,
    masterResume,
    version: undefined,
    effectiveText: masterResume?.text ?? '',
  };
}

/** Normalizes any partially-populated JobResumeVersion (e.g. from older backups). */
export function normalizeResumeVersion(v: Partial<JobResumeVersion> | undefined): JobResumeVersion | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const now = nowIso();
  return {
    id: typeof v.id === 'string' && v.id ? v.id : uid(),
    versionName: typeof v.versionName === 'string' && v.versionName.trim() ? v.versionName.trim() : 'Custom_Job_Resume',
    parentResumeId: typeof v.parentResumeId === 'string' ? v.parentResumeId : null,
    parentResumeName: typeof v.parentResumeName === 'string' ? v.parentResumeName : '',
    fileName: typeof v.fileName === 'string' ? v.fileName : null,
    fileType: typeof v.fileType === 'string' ? v.fileType : null,
    fileSize: typeof v.fileSize === 'number' ? v.fileSize : null,
    file: v.file instanceof Blob ? v.file : null,
    text: typeof v.text === 'string' ? v.text : '',
    emphasize: Array.isArray(v.emphasize) ? v.emphasize.filter((x): x is string => typeof x === 'string') : [],
    reduceEmphasis: Array.isArray(v.reduceEmphasis) ? v.reduceEmphasis.filter((x): x is string => typeof x === 'string') : [],
    notes: typeof v.notes === 'string' ? v.notes : '',
    createdAt: typeof v.createdAt === 'string' ? v.createdAt : now,
    updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : now,
    aiTailoring: v.aiTailoring && typeof v.aiTailoring === 'object' ? v.aiTailoring : undefined,
  };
}
