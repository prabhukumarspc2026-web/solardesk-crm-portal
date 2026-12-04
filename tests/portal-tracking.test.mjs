import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPortalStatusEvent,
  portalApplicability,
  portalReadinessWarnings,
  validatePortalApplication
} from '../public/portal-tracking.js';

const now = new Date('2026-03-01T10:00:00.000Z');

test('national and state applications remain independent and off-grid net metering is not applicable', () => {
  const common = { schemeCode: 'PM_SURYA_GHAR', systemType: 'On-grid' };
  assert.equal(portalApplicability({ ...common, applicationKind: 'NATIONAL' }).status, 'APPLICABLE');
  assert.equal(portalApplicability({ ...common, applicationKind: 'STATE' }).status, 'UNKNOWN');
  assert.equal(portalApplicability({ schemeCode: 'NONE', systemType: 'Off-grid', applicationKind: 'NATIONAL' }).status, 'NOT_APPLICABLE');
  assert.equal(portalApplicability({ schemeCode: 'NONE', systemType: 'Off-grid', applicationKind: 'NET_METER' }).status, 'NOT_APPLICABLE');
});

test('manual submission requires dates or an explicit pending-reference reason; approval requires same-project evidence', () => {
  const app = {
    id: 'app-1', tenantId: 'tenant-1', projectId: 'project-1',
    applicationKind: 'NATIONAL', providerCode: 'PORTAL', status: 'SUBMITTED',
    source: 'MANUAL'
  };
  assert.throws(() => validatePortalApplication(app, { now }), /submission date or explain/);
  assert.throws(() => validatePortalApplication({
    ...app, status: 'APPROVED', lastVerifiedAt: '2026-03-01T09:00:00.000Z'
  }, { now }), /requires evidence/);
  const valid = validatePortalApplication({
    ...app, status: 'APPROVED', lastVerifiedAt: '2026-03-01T09:00:00.000Z', evidenceVersionId: 'v1'
  }, { now, evidenceBelongsToProject: () => true });
  assert.equal(valid.status, 'APPROVED');
});

test('status changes append events and pre-handover commissioning produces a warning', () => {
  const app = { id: 'app-1', tenantId: 'tenant-1', projectId: 'project-1', status: 'REJECTED' };
  const event = createPortalStatusEvent(app, 'SUBMITTED', {
    actorId: 'user-1', observedAt: '2026-02-28T10:00:00.000Z',
    recordedAt: '2026-03-01T10:00:00.000Z', reason: 'New attempt'
  });
  assert.equal(event.fromStatus, 'REJECTED');
  assert.equal(event.source, 'MANUAL');
  assert.match(portalReadinessWarnings({ applicationKind: 'COMMISSIONING' }, { status: 'Testing & Commissioning' })[0], /before project handover/);
});
