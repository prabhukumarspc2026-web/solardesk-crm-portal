import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyScanResult,
  createExpiringDownload,
  finalizeDocumentVersion,
  initiateDocumentUpload,
  reviewDocumentVersion,
  sanitizeDownloadFilename,
  validateActualFileSignature
} from '../public/file-storage-verification.js';

const documentType = {
  allowedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
  maxBytes: 20 * 1024 * 1024
};

test('upload grants reject disguised executables, oversized files and cross-tenant keys', () => {
  assert.throws(() => validateActualFileSignature(new Uint8Array([0x4d, 0x5a, 0x00, 0x00]), 'application/pdf'), /Disguised/);
  assert.throws(() => initiateDocumentUpload(documentType, { filename: 'large.pdf', size: 20 * 1024 * 1024 + 1, mime: 'application/pdf' }, 'tenant-a', 'owner-a'), /exceeds/);
  const grant = initiateDocumentUpload(documentType, { filename: 'proof.pdf', size: 100, mime: 'application/pdf' }, 'tenant-a', 'owner-a');
  assert.equal(grant.tenantId, 'tenant-a');
  assert.ok(grant.opaqueObjectKey.startsWith('tenants/tenant-a/documents/'));
  assert.throws(() => finalizeDocumentVersion({ ...grant, opaqueObjectKey: 'tenants/tenant-b/documents/foreign.pdf', status: 'PENDING' }, 'application/pdf', 100, 'a'.repeat(64)), /cross-tenant/);
});

test('clean upload can be reviewed, infected upload cannot, and rejection needs reason', () => {
  let version = finalizeDocumentVersion({
    id: 'UP-1', tenantId: 'tenant-a', filename: 'proof.pdf',
    declaredMime: 'application/pdf', size: 100, opaqueObjectKey: 'tenants/tenant-a/documents/object/proof.pdf',
    uploadedBy: 'uploader-a', status: 'PENDING'
  }, 'application/pdf', 100, 'b'.repeat(64), []);
  version = { ...version, id: 'DV-1', itemId: 'item-1', current: true };
  version = applyScanResult(version, 'INFECTED');
  assert.throws(() => reviewDocumentVersion(version, 'APPROVE', '', '', 'reviewer-a', 1), /clean scanned/);
  version = applyScanResult(version, 'CLEAN');
  assert.throws(() => reviewDocumentVersion(version, 'REJECT', '', '', 'reviewer-a', 1), /Rejection reason/);
  assert.throws(() => reviewDocumentVersion(version, 'APPROVE', '', '', 'uploader-a', 1), /Separate upload and review/);
  const review = reviewDocumentVersion(version, 'APPROVE', '', '', 'reviewer-a', 1);
  assert.equal(review.decision, 'APPROVE');
});

test('duplicate completion and concurrent version review are safe', () => {
  const grant = { id: 'UP-1', tenantId: 'tenant-a', filename: 'proof.pdf', declaredMime: 'application/pdf',
    size: 100, opaqueObjectKey: 'tenants/tenant-a/documents/object/proof.pdf', uploadedBy: 'uploader-a', status: 'PENDING' };
  const first = finalizeDocumentVersion(grant, 'application/pdf', 100, 'c'.repeat(64), []);
  first.id = 'DV-1';
  const duplicate = finalizeDocumentVersion(grant, 'application/pdf', 100, 'c'.repeat(64), [first]);
  assert.equal(duplicate, first);
  const version = { ...first, current: true, scanStatus: 'CLEAN', uploadedBy: 'uploader-a', versionNo: 1 };
  assert.throws(() => reviewDocumentVersion(version, 'APPROVE', '', '', 'reviewer-a', 2), /concurrently/);
});

test('download links expire and unsafe filenames are sanitized', () => {
  assert.equal(sanitizeDownloadFilename('../../bad:/proof.pdf'), 'proof.pdf');
  const version = {
    id: 'DV-1', tenantId: 'tenant-a', versionNo: 1, originalFilename: 'proof.pdf',
    actualMime: 'application/pdf', scanStatus: 'CLEAN'
  };
  const link = createExpiringDownload(version, 'reviewer-a', 300);
  assert.equal(link.attachment, false);
  assert.ok(Date.parse(link.expiresAt) > Date.now());
  assert.throws(() => createExpiringDownload({ ...version, scanStatus: 'INFECTED' }, 'reviewer-a'), /cannot be downloaded/);
});
