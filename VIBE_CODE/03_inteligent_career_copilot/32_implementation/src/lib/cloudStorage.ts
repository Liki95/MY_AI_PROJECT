import { deleteObject, getBlob, ref, uploadBytes } from 'firebase/storage';
import { getFirebaseClients } from './firebase';
import type { FileRef } from './types';
import { nowIso } from './utils';

const sanitizeFileName = (name: string) => name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 120) || 'resume.pdf';

/** Uploads a resume file Blob to Firebase Cloud Storage under users/{uid}/resumes/{blobId}/{fileName}. */
export async function uploadResumeBlob(uid: string, fileRef: FileRef, blob: Blob): Promise<FileRef> {
  const clients = getFirebaseClients();
  if (!clients) throw new Error('Firebase Storage is not configured.');
  const safeName = sanitizeFileName(fileRef.fileName);
  const storagePath = `users/${uid}/resumes/${fileRef.blobId}/${safeName}`;
  const storageRef = ref(clients.storage, storagePath);
  await uploadBytes(storageRef, blob, {
    contentType: fileRef.fileType || blob.type || 'application/octet-stream',
    customMetadata: {
      blobId: fileRef.blobId,
      originalName: fileRef.fileName,
    },
  });
  return {
    ...fileRef,
    storagePath,
    uploadedAt: nowIso(),
  };
}

/** Downloads a resume Blob from Firebase Cloud Storage using its stored path. */
export async function downloadResumeBlob(storagePath: string): Promise<Blob> {
  const clients = getFirebaseClients();
  if (!clients) throw new Error('Firebase Storage is not configured.');
  const storageRef = ref(clients.storage, storagePath);
  return getBlob(storageRef);
}

/** Deletes a resume Blob from Firebase Cloud Storage (no-op if already absent). */
export async function deleteResumeBlob(storagePath: string): Promise<void> {
  const clients = getFirebaseClients();
  if (!clients || !storagePath) return;
  try {
    await deleteObject(ref(clients.storage, storagePath));
  } catch (e) {
    const code = (e as { code?: string })?.code ?? '';
    if (code !== 'storage/object-not-found') throw e;
  }
}
