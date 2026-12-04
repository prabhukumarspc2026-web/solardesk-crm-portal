import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateChecklistReadiness,
  reconcileChecklistItems,
  resolveProjectChecklist,
  transitionChecklistItem
} from '../public/project-documentation.js';

const documentTypes = [
  { id: 'electricity', name: 'Electricity bill' },
  { id: 'portal', name: 'Portal acknowledgement' }
];
const templates = [{
  id: 'tn-sub', name: 'TN Subsidy', lifecycle: 'PUBLISHED',
  discomId: 'TANGEDCO', customerCategory: 'Residential',
  systemType: 'On-grid', schemeCode: 'PM_SURYA_GHAR',
  minCapacityKw: 1, maxCapacityKw: 10, priority: 100,
  effectiveFrom: '2026-01-01'
}];
const rules = [
  { id: 'required', templateVersionId: 'tn-sub', documentTypeId: 'electricity',
    stageCode: 'Site Survey Scheduled', requirement: 'REQUIRED',
    condition: null, assignedRole: 'documentation_executive', reviewRequired: true,
    dueOffsetDays: 2, anchorEvent: 'PROJECT_CREATED', sortOrder: 10,
    allowWaiver: false, allowMultiple: false },
  { id: 'conditional', templateVersionId: 'tn-sub', documentTypeId: 'portal',
    stageCode: 'Subsidy Disbursement', requirement: 'CONDITIONAL',
    condition: { field: 'schemeCode', operator: 'equals', value: 'PM_SURYA_GHAR' },
    assignedRole: 'documentation_executive', reviewRequired: true,
    dueOffsetDays: 30, anchorEvent: 'APPLICATION_SUBMITTED', sortOrder: 20,
    allowWaiver: true, allowMultiple: false }
];

test('project-created resolution creates stable one-checklist items and unique retry keys', () => {
  const project = { id: 'P-1', leadId: 'L-1', capacityKw: 3, systemType: 'On-grid',
    schemeCode: 'PM_SURYA_GHAR', state: 'Tamil Nadu', discomId: 'TANGEDCO',
    createdAt: '2026-12-02T10:00:00.000Z' };
  const first = resolveProjectChecklist(project, { category: 'Residential' }, { discom: 'TANGEDCO' }, {},
    templates, rules, documentTypes, new Date('2026-12-02T12:00:00.000Z'));
  const retry = resolveProjectChecklist(project, { category: 'Residential' }, { discom: 'TANGEDCO' }, {},
    templates, rules, documentTypes, new Date('2026-12-02T12:00:00.000Z'));
  assert.equal(first.status, 'RESOLVED');
  assert.deepEqual(first.items.map(item => item.id), retry.items.map(item => item.id));
  assert.equal(new Set(first.items.map(item => item.id)).size, first.items.length);
});

test('conditional false is excluded and unknown condition blocks readiness', () => {
  const project = { id: 'P-2', capacityKw: 3, systemType: 'On-grid',
    schemeCode: 'NONE', state: 'Tamil Nadu', discomId: 'TANGEDCO',
    createdAt: '2026-12-02T10:00:00.000Z' };
  const resolved = resolveProjectChecklist(project, { category: 'Residential' }, { discom: 'TANGEDCO' }, {},
    templates, rules, documentTypes, new Date('2026-12-02T12:00:00.000Z'));
  assert.equal(resolved.status, 'NEEDS_CONFIGURATION');
  assert.equal(resolved.items.length, 0);

  const unknownProject = { ...project, schemeCode: '' };
  const unknown = resolveProjectChecklist(unknownProject, { category: 'Residential' }, { discom: 'TANGEDCO' }, {},
    templates, rules, documentTypes, new Date('2026-12-02T12:00:00.000Z'));
  assert.equal(unknown.status, 'NEEDS_CONFIGURATION');
});

test('optional items do not affect required readiness and approved waiver counts', () => {
  const items = [
    { status: 'VERIFIED', requirement: 'REQUIRED', unresolved: false },
    { status: 'PENDING', requirement: 'OPTIONAL', unresolved: false },
    { status: 'WAIVED', requirement: 'REQUIRED', unresolved: false, ruleSnapshot: { allowWaiver: true } }
  ];
  assert.deepEqual(calculateChecklistReadiness(items), {
    status: 'READY', percent: 100, applicableRequired: 2, completeRequired: 2
  });
  const waiver = transitionChecklistItem({
    id: 'item', status: 'PENDING', requirement: 'REQUIRED', version: 1,
    ruleSnapshot: { allowWaiver: true }
  }, 'WAIVE', { expectedVersion: 1, reason: 'Approved by policy', approver: 'owner-1' });
  assert.equal(waiver.status, 'WAIVED');
  assert.equal(waiver.waiverApprovedBy, 'owner-1');
});

test('reconcile previews additions, removals and changes without deleting existing files', () => {
  const existing = [
    { id: 'old', stableKey: 'tn-sub:required', ruleSnapshot: { dueOffsetDays: 2 }, status: 'VERIFIED' }
  ];
  const resolved = [
    { id: 'changed', stableKey: 'tn-sub:required', ruleSnapshot: { dueOffsetDays: 5 } },
    { id: 'new', stableKey: 'tn-sub:new', ruleSnapshot: { dueOffsetDays: 1 } }
  ];
  const preview = reconcileChecklistItems(existing, resolved);
  assert.equal(preview.changes.length, 1);
  assert.equal(preview.additions.length, 1);
  assert.equal(preview.removals.length, 0);
});

test('concurrent item edits conflict and replacement resets verification', () => {
  const item = { id: 'item', status: 'VERIFIED', version: 3, ruleSnapshot: { allowWaiver: true } };
  assert.throws(() => transitionChecklistItem(item, 'VERIFY', { expectedVersion: 2 }), /Refresh and retry/);
  const replacement = transitionChecklistItem(item, 'REPLACE', { expectedVersion: 3 });
  assert.equal(replacement.status, 'UPLOADED');
  assert.equal(replacement.version, 4);
});
