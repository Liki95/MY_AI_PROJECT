import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Activity, CompanyPrep, Interview, InterviewNote, Job, MockSession, Project, Question, Resume, Snapshot, Task,
} from './types';

export const STORES = ['jobs', 'resumes', 'interviews', 'tasks', 'questions', 'projects', 'companies', 'notes', 'mocks', 'activities'] as const;
export type StoreName = (typeof STORES)[number];

interface Schema extends DBSchema {
  jobs: { key: string; value: Job };
  resumes: { key: string; value: Resume };
  interviews: { key: string; value: Interview };
  tasks: { key: string; value: Task };
  questions: { key: string; value: Question };
  projects: { key: string; value: Project };
  companies: { key: string; value: CompanyPrep };
  notes: { key: string; value: InterviewNote };
  mocks: { key: string; value: MockSession };
  activities: { key: string; value: Activity };
  meta: { key: string; value: unknown };
}

const DB_NAME = 'ai-career-copilot';
const DB_VERSION = 1;
let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

export function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<Schema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        for (const s of STORES) db.createObjectStore(s, { keyPath: 'id' });
        db.createObjectStore('meta');
      },
    });
  }
  return dbPromise;
}

type Item<S extends StoreName> = Schema[S]['value'];

export async function loadAll(): Promise<Snapshot> {
  const db = await getDb();
  const [jobs, resumes, interviews, tasks, questions, projects, companies, notes, mocks, activities] = await Promise.all(STORES.map((s) => db.getAll(s)));
  return { jobs, resumes, interviews, tasks, questions, projects, companies, notes, mocks, activities } as Snapshot;
}

export async function putItem<S extends StoreName>(store: S, value: Item<S>) {
  const db = await getDb();
  await db.put(store, value as never);
}

export async function putMany<S extends StoreName>(store: S, values: Item<S>[]) {
  const db = await getDb();
  const tx = db.transaction(store, 'readwrite');
  await Promise.all([...values.map((v) => tx.store.put(v as never)), tx.done]);
}

export async function deleteItem(store: StoreName, id: string) {
  const db = await getDb();
  await db.delete(store, id);
}

export async function clearStores(stores: readonly StoreName[] = STORES) {
  const db = await getDb();
  const tx = db.transaction([...stores], 'readwrite');
  await Promise.all([...stores.map((s) => tx.objectStore(s).clear()), tx.done]);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDb();
  return (await db.get('meta', key)) as T | undefined;
}

export async function setMeta(key: string, value: unknown) {
  const db = await getDb();
  await db.put('meta', value, key);
}
