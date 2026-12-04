import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assertGrantActive,
  consumeUpload,
  createUploadGrant,
  createUploadGrantEvent,
  exchangeUploadGrant,
  finalizeCustomerConsent,
  sha256Text,
  verifyGrantOtp
} from '../public/customer-upload.js';

test('grant stores only token hash and is scoped to tenant, project and items', async () => {
  const created = await createUploadGrant({
    tenantId: 'tenant-a', projectId: 'P-1', allowedItemIds: ['item-1', 'item-1'],
    createdBy: 'owner-a', expiresInHours: 48, maxUploads: 3
  });
  assert.equal(created.grant.tenantHash, undefined);
  assert.equal(created.grant.tokenHash, await sha256Text(created.token));
  assert.ok(!Object.hasOwn(created.grant, 'token'));
  assert.deepEqual(created.grant.allowedItemIds, ['item-1']);
  const exchanged = await exchangeUploadGrant(created.grant, created.token);
  assert.equal(exchanged.projectId, 'P-1');
  assert.deepEqual(exchanged.allowedItemIds, ['item-1']);
});

test('expired and revoked grants cannot exchange or upload; guessed items are denied', async () => {
  const created = await createUploadGrant({
    tenantId: 'tenant-a', projectId: 'P-1', allowedItemIds: ['item-1'], createdBy: 'owner-a'
  });
  const expired = { ...created.grant, expiresAt: '2020-01-01T00:00:00.000Z' };
  await assert.rejects(exchangeUploadGrant(expired, created.token), /expired/i);
  await assert.rejects(exchangeUploadGrant({ ...created.grant, revokedAt: '2026-12-02T00:00:00.000Z' }, created.token), /revoked/i);
  assert.throws(() => consumeUpload(created.grant, 'item-2'), /not granted/);
});

test('wrong OTP throttles and correct OTP creates verified session', async () => {
  const created = await createUploadGrant({
    tenantId: 'tenant-a', projectId: 'P-1', allowedItemIds: ['item-1'], createdBy: 'owner-a'
  });
  const wrong = await verifyGrantOtp(created.grant, '000000', new Date());
  assert.equal(wrong.verified, false);
  assert.equal(wrong.otpAttempts, 1);
  const verified = await verifyGrantOtp(created.grant, '246810', new Date());
  assert.equal(verified.verified, true);
  assert.ok(verified.verifiedSessionExpiry);
});

test('restricted documents require explicit authorization', async () => {
  await assert.rejects(createUploadGrant({
    tenantId: 'tenant-a', projectId: 'P-1', allowedItemIds: ['identity-1'],
    restrictedItemIds: ['identity-1'], createdBy: 'owner-a'
  }), /explicit authorization/i);
});

test('usage limit is atomic and duplicate completion does not increment', async () => {
  const grant = {
    id: 'UG-1', tenantId: 'tenant-a', projectId: 'P-1', allowedItemIds: ['item-1'],
    expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null, usageCount: 0, maxUploads: 1
  };
  const first = consumeUpload(grant, 'item-1');
  assert.equal(first.duplicate, false);
  assert.equal(first.grant.usageCount, 1);
  assert.throws(() => consumeUpload(first.grant, 'item-1'), /limit/i);
  const duplicate = consumeUpload(grant, 'item-1', 'upload-1');
  assert.equal(duplicate.duplicate, true);
});

test('consent and delivery events contain grant metadata only', () => {
  const consent = finalizeCustomerConsent('UG-1');
  assert.equal(consent.grantId, 'UG-1');
  assert.ok(consent.noticeVersion);
  const event = createUploadGrantEvent('UG-1', 'DELIVERED', { channel: 'COPY_LINK' });
  assert.equal(event.grantId, 'UG-1');
  assert.equal(event.metadata.channel, 'COPY_LINK');
  assert.doesNotThrow(() => assertGrantActive({
    expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null, usageCount: 0, maxUploads: 1
  }));
});
