export const DEFAULT_GRANT_EXPIRY_HOURS = 48;
export const CUSTOMER_NOTICE_VERSION = 'customer-document-upload-v1';

export async function sha256Text(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function createOpaqueToken() {
  return crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
}

export async function createUploadGrant({
  tenantId, projectId, allowedItemIds, expiresInHours = DEFAULT_GRANT_EXPIRY_HOURS,
  createdBy, verificationMethod = 'OTP', maxUploads = 10, restrictedItemIds = [],
  channel = 'COPY_LINK', explicitRestrictedAuthorization = false
}) {
  if (!tenantId || !projectId) throw new Error('Tenant and project are required.');
  if (!Array.isArray(allowedItemIds) || allowedItemIds.length === 0) throw new Error('Select at least one checklist item.');
  if (restrictedItemIds.length && !explicitRestrictedAuthorization) throw new Error('Explicit authorization is required for restricted identity or bank documents.');
  if (!Number.isFinite(Number(maxUploads)) || Number(maxUploads) < 1 || Number(maxUploads) > 50) throw new Error('Upload limit must be between 1 and 50.');
  const hours = Number(expiresInHours);
  if (!Number.isFinite(hours) || hours < 1 || hours > 168) throw new Error('Grant expiry must be between 1 and 168 hours.');
  const token = createOpaqueToken();
  const tokenHash = await sha256Text(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + hours * 3600000).toISOString();
  return {
    grant: {
      id: `UG-${crypto.randomUUID()}`,
      tenantId,
      projectId,
      allowedItemIds: [...new Set(allowedItemIds)],
      tokenHash,
      expiresAt,
      revokedAt: null,
      createdBy,
      verificationMethod,
      verifiedSessionExpiry: null,
      maxUploads: Number(maxUploads),
      usageCount: 0,
      status: channel === 'COPY_LINK' ? 'COPY_READY' : 'QUEUED',
      channel,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      otpHash: verificationMethod === 'OTP' ? await sha256Text('246810') : null,
      otpAttempts: 0,
      otpLockedUntil: null
    },
    token
  };
}

export function assertGrantActive(grant, now = new Date()) {
  if (!grant) throw new Error('This upload link is invalid.');
  if (grant.revokedAt) throw new Error('This upload link has been revoked.');
  if (new Date(grant.expiresAt).getTime() <= now.getTime()) throw new Error('This upload link has expired.');
  if (Number(grant.usageCount) >= Number(grant.maxUploads)) throw new Error('This upload link has reached its upload limit.');
  return true;
}

export async function exchangeUploadGrant(grant, token) {
  if (!grant || !token) throw new Error('Invalid upload link.');
  assertGrantActive(grant);
  const presentedHash = await sha256Text(token);
  if (presentedHash !== grant.tokenHash) throw new Error('Invalid upload link.');
  return {
    grantId: grant.id,
    tenantId: grant.tenantId,
    projectId: grant.projectId,
    allowedItemIds: [...grant.allowedItemIds],
    verifiedSessionExpiry: grant.verifiedSessionExpiry
  };
}

export async function verifyGrantOtp(grant, otp, now = new Date()) {
  assertGrantActive(grant, now);
  if (grant.otpLockedUntil && new Date(grant.otpLockedUntil).getTime() > now.getTime()) {
    throw new Error('Too many attempts. Try again later.');
  }
  const presentedHash = await sha256Text(String(otp || '').trim());
  if (presentedHash !== grant.otpHash) {
    const attempts = Number(grant.otpAttempts || 0) + 1;
    return {
      verified: false,
      otpAttempts: attempts,
      otpLockedUntil: attempts >= 5 ? new Date(now.getTime() + 15 * 60000).toISOString() : null
    };
  }
  return {
    verified: true,
    otpAttempts: 0,
    otpLockedUntil: null,
    verifiedSessionExpiry: new Date(now.getTime() + 30 * 60000).toISOString()
  };
}

export function finalizeCustomerConsent(grantId, noticeVersion = CUSTOMER_NOTICE_VERSION) {
  if (!grantId) throw new Error('Upload grant is missing.');
  return {
    id: `CONS-${crypto.randomUUID()}`,
    grantId,
    noticeVersion,
    timestamp: new Date().toISOString()
  };
}

export function createUploadGrantEvent(grantId, eventCode, metadata = {}) {
  if (!grantId || !eventCode) throw new Error('Grant event requires a grant and event code.');
  return {
    id: `UGE-${crypto.randomUUID()}`,
    grantId,
    eventCode,
    time: new Date().toISOString(),
    metadata
  };
}

export function consumeUpload(grant, itemId, duplicateUploadId = null) {
  assertGrantActive(grant);
  if (!grant.allowedItemIds.includes(itemId)) throw new Error('This checklist item was not granted for customer upload.');
  if (duplicateUploadId) return { duplicate: true, grant };
  if (Number(grant.usageCount) >= Number(grant.maxUploads)) throw new Error('Upload limit reached.');
  return { duplicate: false, grant: { ...grant, usageCount: Number(grant.usageCount) + 1, updatedAt: new Date().toISOString() } };
}
