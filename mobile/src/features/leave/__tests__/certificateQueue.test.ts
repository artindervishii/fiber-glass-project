import Storage from 'expo-sqlite/kv-store';

import { ApiError } from '@/api';
import { useSessionStore } from '@/features/auth';

import {
  CertificateFileError,
  enqueueCertificate,
  entriesFor,
  linkToRequest,
  MAX_AUTO_ATTEMPTS,
  processQueue,
  pruneStaleDrafts,
  removeEntries,
  resetQueueMemoryForTests,
  retryEntry,
  unsentCount,
} from '../certificates/certificateQueue';
import type { PickedFile } from '../certificates/fileRules';
import { deletePrivateCopy, storePrivateCopy } from '../certificates/fileStore';
import { attachCertificate, uploadCertificate } from '../certificates/uploader';
import type { LeaveDocument, LeaveRequest } from '../types';

jest.mock('../certificates/fileStore', () => ({
  storePrivateCopy: jest.fn(
    async (userId: string, entryId: string) => `file:///doc/certificates/${userId}/${entryId}/c.jpg`,
  ),
  deletePrivateCopy: jest.fn(),
}));
jest.mock('../certificates/uploader', () => ({
  uploadCertificate: jest.fn(),
  attachCertificate: jest.fn(),
}));

const upload = jest.mocked(uploadCertificate);
const attach = jest.mocked(attachCertificate);
const store = jest.mocked(storePrivateCopy);
const remove = jest.mocked(deletePrivateCopy);

const photo: PickedFile = {
  uri: 'file:///cache/picked.jpg',
  name: 'certificate_30-11.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 1_800_000,
};

const doc = (id: string): LeaveDocument => ({
  id,
  category: 'MEDICAL_CERTIFICATE',
  contentType: 'image/jpeg',
  fileName: 'certificate_30-11.jpg',
  sizeBytes: 1_800_000,
  uploadedAt: '2026-11-30T17:41:00Z',
});

function signIn(id: string) {
  useSessionStore.setState({ status: 'signedIn', user: { id, displayName: id, language: 'en' } });
}

beforeEach(() => {
  jest.clearAllMocks();
  resetQueueMemoryForTests();
  (Storage as unknown as { clearSync: () => void }).clearSync();
  signIn('user-a');
});

describe('certificate queue', () => {
  it('rejects files the API would refuse before copying anything', async () => {
    await expect(enqueueCertificate('user-a', { ...photo, sizeBytes: 11 * 1024 * 1024 })).rejects.toEqual(
      new CertificateFileError('DOCUMENT_TOO_LARGE'),
    );
    await expect(enqueueCertificate('user-a', { ...photo, mimeType: 'image/gif' })).rejects.toBeInstanceOf(
      CertificateFileError,
    );
    expect(store).not.toHaveBeenCalled();
    expect(entriesFor('user-a')).toHaveLength(0);
  });

  it('uploads, attaches and then deletes the local copy', async () => {
    upload.mockResolvedValue(doc('doc-1'));
    attach.mockResolvedValue({ id: 'leave-1' } as LeaveRequest);
    const entry = await enqueueCertificate('user-a', photo, 'leave-1');
    expect(store).toHaveBeenCalledWith('user-a', entry.id, photo);
    expect(unsentCount('user-a')).toBe(1);

    const result = await processQueue('user-a');

    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({ uri: entry.uri, mimeType: 'image/jpeg' }),
      expect.anything(),
    );
    expect(attach).toHaveBeenCalledWith('leave-1', 'doc-1');
    expect(result.attachedTo).toEqual([{ id: 'leave-1' }]);
    expect(remove).toHaveBeenCalledWith('user-a', entry.id);
    expect(entriesFor('user-a')).toHaveLength(0);
  });

  it('keeps an unsent form’s upload until the request exists', async () => {
    upload.mockResolvedValue(doc('doc-2'));
    const entry = await enqueueCertificate('user-a', photo);
    await processQueue('user-a');
    expect(attach).not.toHaveBeenCalled();
    expect(entriesFor('user-a', { leaveRequestId: null })[0]).toMatchObject({
      status: 'uploaded',
      document: doc('doc-2'),
    });

    removeEntries('user-a', [entry.id]);
    expect(remove).toHaveBeenCalledWith('user-a', entry.id);
  });

  it('never shows or sends another user’s files after an account switch', async () => {
    await enqueueCertificate('user-a', photo, 'leave-a');
    signIn('user-b');
    resetQueueMemoryForTests(); // fresh app start for the new user: only storage remains

    expect(entriesFor('user-b')).toEqual([]);
    expect(unsentCount('user-b')).toBe(0);
    await processQueue('user-b');
    // Processing user A while user B is signed in sends nothing either.
    await processQueue('user-a');
    expect(upload).not.toHaveBeenCalled();
    expect(attach).not.toHaveBeenCalled();

    signIn('user-a');
    expect(entriesFor('user-a')).toHaveLength(1);
  });

  it('retries on its own after a dropped connection, then waits for the user', async () => {
    upload.mockRejectedValue(new ApiError({ kind: 'network' }));
    const entry = await enqueueCertificate('user-a', photo, 'leave-1');

    for (let i = 0; i < MAX_AUTO_ATTEMPTS + 2; i++) await processQueue('user-a');

    expect(upload).toHaveBeenCalledTimes(MAX_AUTO_ATTEMPTS);
    expect(entriesFor('user-a')[0]).toMatchObject({
      status: 'failed',
      attempts: MAX_AUTO_ATTEMPTS,
      errorCode: 'network',
    });
    expect(remove).not.toHaveBeenCalled(); // the photo stays on the device

    upload.mockResolvedValue(doc('doc-3'));
    attach.mockResolvedValue({ id: 'leave-1' } as LeaveRequest);
    retryEntry('user-a', entry.id);
    await processQueue('user-a');
    expect(entriesFor('user-a')).toHaveLength(0);
  });

  it('does not retry what the server refused for good', async () => {
    upload.mockRejectedValue(new ApiError({ kind: 'http', status: 413, code: 'DOCUMENT_TOO_LARGE' }));
    await enqueueCertificate('user-a', photo, 'leave-1');
    await processQueue('user-a');
    await processQueue('user-a');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(entriesFor('user-a')[0]).toMatchObject({ status: 'failed', errorCode: 'DOCUMENT_TOO_LARGE' });
  });

  it('retries only the attach when the upload already went through', async () => {
    upload.mockResolvedValue(doc('doc-4'));
    attach
      .mockRejectedValueOnce(new ApiError({ kind: 'timeout' }))
      .mockResolvedValue({ id: 'leave-1' } as LeaveRequest);
    await enqueueCertificate('user-a', photo, 'leave-1');
    await processQueue('user-a');
    expect(entriesFor('user-a')[0]).toMatchObject({ status: 'uploaded' });
    await processQueue('user-a');
    expect(upload).toHaveBeenCalledTimes(1);
    expect(attach).toHaveBeenCalledTimes(2);
    expect(entriesFor('user-a')).toHaveLength(0);
  });

  it('survives a restart: an interrupted upload is queued again', async () => {
    upload.mockImplementation(() => new Promise(() => undefined)); // never finishes
    await enqueueCertificate('user-a', photo, 'leave-1');
    void processQueue('user-a');
    await Promise.resolve();
    expect(entriesFor('user-a')[0]?.status).toBe('uploading');

    resetQueueMemoryForTests();
    expect(entriesFor('user-a')[0]?.status).toBe('queued');
  });

  it('drops files of a form that was never sent after a day', async () => {
    const draft = await enqueueCertificate('user-a', photo);
    const linked = await enqueueCertificate('user-a', photo, 'leave-1');
    pruneStaleDrafts('user-a', Date.now() + 2 * 24 * 60 * 60 * 1000);
    expect(entriesFor('user-a').map((e) => e.id)).toEqual([linked.id]);
    expect(remove).toHaveBeenCalledWith('user-a', draft.id);
  });

  it('moves the form’s files to the request when it is sent', async () => {
    const entry = await enqueueCertificate('user-a', photo);
    expect(unsentCount('user-a')).toBe(0);
    linkToRequest('user-a', [entry.id], 'leave-9');
    expect(entriesFor('user-a', { leaveRequestId: 'leave-9' })).toHaveLength(1);
    expect(unsentCount('user-a')).toBe(1);
  });
});
