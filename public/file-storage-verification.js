export const DEFAULT_MAX_DOCUMENT_BYTES = 20 * 1024 * 1024;
export const DEFAULT_ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
];

export function sanitizeDownloadFilename(filename) {
  const provided = String(filename || 'document');
  const basename = provided.split(/[\\/]/).pop() || 'document';
  const base = basename.replace(/[\u0000-\u001f<>:"|?*]/g, '_').trim();
  return base.slice(0, 180).replace(/[. ]+$/g, '') || 'document';
}

export function initiateDocumentUpload(documentType, metadata, tenantId, actorId, maxBytes = DEFAULT_MAX_DOCUMENT_BYTES) {
  if (!tenantId || !actorId) throw new Error('Authentication and tenant context are required.');
  if (!documentType) throw new Error('Document type is required.');
  const filename = sanitizeDownloadFilename(metadata.filename);
  const size = Number(metadata.size || 0);
  const declaredMime = String(metadata.mime || '').toLowerCase();
  const allowed = documentType.allowedMimeTypes?.length ? documentType.allowedMimeTypes : DEFAULT_ALLOWED_MIME_TYPES;
  if (!allowed.includes(declaredMime)) throw new Error(`File type ${declaredMime || 'unknown'} is not allowed for this document.`);
  if (size <= 0) throw new Error('The file is empty.');
  const limit = Math.min(Number(documentType.maxBytes || maxBytes), Number(maxBytes));
  if (size > limit) throw new Error(`File exceeds the ${Math.round(limit / 1024 / 1024)} MB limit.`);
  const opaqueObjectKey = `tenants/${tenantId}/documents/${crypto.randomUUID()}/${filename}`;
  return {
    id: `UP-${crypto.randomUUID()}`,
    tenantId,
    filename,
    declaredMime,
    size,
    opaqueObjectKey,
    status: 'PENDING',
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    uploadedBy: actorId,
    createdAt: new Date().toISOString()
  };
}

function bytesEqualPrefix(bytes, signature) {
  return signature.every((byte, index) => bytes[index] === byte);
}

export function validateActualFileSignature(bytes, declaredMime) {
  if (bytes.length < 4) throw new Error('File is too small to validate.');
  const signatures = {
    'application/pdf': [0x25, 0x50, 0x44, 0x46],
    'image/jpeg': [0xff, 0xd8, 0xff],
    'image/png': [0x89, 0x50, 0x4e, 0x47],
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [0x50, 0x4b, 0x03, 0x04]
  };
  const signature = signatures[declaredMime];
  if (!signature) throw new Error('Unsupported declared MIME type.');
  if (!bytesEqualPrefix(bytes, signature)) throw new Error('Disguised or invalid file content. Upload rejected.');
  return true;
}

export async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function finalizeDocumentVersion(upload, actualMime, size, sha256, existingVersions = []) {
  if (upload.status === 'COMPLETE') {
    return existingVersions.find(version => version.uploadId === upload.id) || null;
  }
  if (!upload.opaqueObjectKey || !upload.opaqueObjectKey.startsWith(`tenants/${upload.tenantId}/documents/`)) {
    throw new Error('Invalid or cross-tenant storage key.');
  }
  if (size !== upload.size) throw new Error('Uploaded size does not match the upload grant.');
  if (actualMime !== upload.declaredMime) throw new Error('Actual MIME type does not match the upload grant.');
  if (!/^[a-f0-9]{64}$/i.test(sha256)) throw new Error('Invalid SHA-256 checksum.');
  const duplicate = existingVersions.find(version => version.uploadId === upload.id);
  if (duplicate) return duplicate;
  const currentNo = existingVersions.reduce((max, version) =>
    Math.max(max, Number(version.versionNo || 0)), 0);
  return {
    id: `DV-${crypto.randomUUID()}`,
    uploadId: upload.id,
    tenantId: upload.tenantId,
    itemId: '',
    attachmentGroupId: '',
    versionNo: currentNo + 1,
    originalFilename: upload.filename,
    opaqueObjectKey: upload.opaqueObjectKey,
    sha256,
    actualMime,
    bytes: size,
    uploadedBy: upload.uploadedBy,
    source: 'UPLOAD',
    scanStatus: 'PENDING',
    storageStatus: 'AVAILABLE',
    supersedesId: existingVersions.filter(version => version.current === true).sort((a, b) =>
      Number(b.versionNo) - Number(a.versionNo))[0]?.id || null,
    current: false,
    createdAt: new Date().toISOString()
  };
}

export function applyScanResult(version, result) {
  if (!['CLEAN', 'INFECTED', 'ERROR'].includes(result)) throw new Error('Invalid scan result.');
  return { ...version, scanStatus: result, storageStatus: result === 'CLEAN' ? 'AVAILABLE' : 'QUARANTINED' };
}

export function reviewDocumentVersion(version, decision, reasonCode, comment, reviewerId, expectedVersionNo, prohibitSelfReview = true) {
  if (Number(version.versionNo) !== Number(expectedVersionNo)) throw new Error('Version changed concurrently. Refresh and retry.');
  if (!version.current) throw new Error('Only the current clean version can be reviewed.');
  if (version.scanStatus !== 'CLEAN') throw new Error('Only a clean scanned version can be reviewed.');
  if (prohibitSelfReview && reviewerId === version.uploadedBy) throw new Error('Separate upload and review actors are required.');
  if (!['APPROVE', 'REJECT'].includes(decision)) throw new Error('Invalid review decision.');
  if (decision === 'REJECT' && (!reasonCode || !String(comment || '').trim())) {
    throw new Error('Rejection reason and comment are required.');
  }
  if (!reviewerId) throw new Error('Reviewer identity is required.');
  return {
    id: `DR-${crypto.randomUUID()}`,
    tenantId: version.tenantId,
    versionId: version.id,
    decision,
    reasonCode: decision === 'REJECT' ? reasonCode : '',
    comment: String(comment || '').trim(),
    reviewerId,
    reviewedAt: new Date().toISOString()
  };
}

export function createExpiringDownload(version, actorId, expiresSeconds = 300) {
  if (!actorId || !version.tenantId) throw new Error('Authorized download context is required.');
  if (version.scanStatus !== 'CLEAN') throw new Error('Unscanned or quarantined files cannot be downloaded.');
  if (version.deletedAt) throw new Error('Deleted files cannot be downloaded.');
  const signed = BufferSafeRandom();
  return {
    url: `private://tenants/${version.tenantId}/objects/${encodeURIComponent(signed)}`,
    expiresAt: new Date(Date.now() + expiresSeconds * 1000).toISOString(),
    filename: sanitizeDownloadFilename(version.originalFilename),
    attachment: !['application/pdf', 'image/jpeg', 'image/png'].includes(version.actualMime)
  };
}

function BufferSafeRandom() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
