import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReminderOutbox,
  deriveDocumentationMetrics,
  deriveDocumentationTasks,
  serializeDocumentationCsv,
  updateDocumentationTask
} from '../public/documentation-queue.js';

test('documentation metrics count distinct projects and exclude optional or unknown authority work', () => {
  const metrics = deriveDocumentationMetrics({
    projects: [{ id: 'p1' }, { id: 'p2' }],
    checklists: [{ id: 'c1', projectId: 'p1', status: 'OPEN' }, { id: 'c2', projectId: 'p2', status: 'CLOSED' }],
    checklistItems: [
      { id: 'i1', checklistId: 'c1', requirement: 'REQUIRED', status: 'PENDING' },
      { id: 'i2', checklistId: 'c1', requirement: 'OPTIONAL', status: 'PENDING' }
    ],
    portalApplications: [
      { projectId: 'p1', applicabilityStatus: 'APPLICABLE', status: 'IN_REVIEW' },
      { projectId: 'p1', applicabilityStatus: 'UNKNOWN', status: 'ACTION_REQUIRED' }
    ],
    subsidyClaims: [{ projectId: 'p1', applicabilityStatus: 'APPLICABLE', status: 'SUBMITTED' }]
  });
  assert.equal(metrics.activeDocumentedProjects, 1);
  assert.equal(metrics.projectsWithPendingRequired, 1);
  assert.equal(metrics.projectsAwaitingAuthority, 1);
  assert.equal(metrics.closedDocumentationProjects, 1);
  assert.equal(metrics.pendingSubsidyClaims, 1);
});

test('task synchronization is unique and snoozing preserves the actual deadline', () => {
  const input = {
    projects: [{ id: 'p1', tenantId: 't1', assignedTo: 'u1' }],
    checklists: [{ id: 'c1', projectId: 'p1' }],
    checklistItems: [{ id: 'i1', checklistId: 'c1', requirement: 'REQUIRED', status: 'REJECTED', documentName: 'Bill', dueAt: '2026-03-05' }]
  };
  const tasks = deriveDocumentationTasks(input);
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].taskKind, 'REVERIFY_DOCUMENT');
  assert.equal(deriveDocumentationTasks({ ...input, existingTasks: tasks }).length, 1);
  const snoozed = updateDocumentationTask(tasks[0], 'SNOOZE', {
    actorId: 'u1', snoozedUntil: '2026-03-04T10:00:00.000Z',
    now: new Date('2026-03-01T10:00:00.000Z')
  });
  assert.equal(snoozed.dueAt, tasks[0].dueAt);
  assert.equal(snoozed.status, 'SNOOZED');
  const resolved = updateDocumentationTask(tasks[0], 'SET_STATUS', {
    actorId: 'u1', status: 'RESOLVED', now: new Date('2026-03-02T10:00:00.000Z')
  });
  assert.equal(resolved.status, 'RESOLVED');
  assert.equal(deriveDocumentationTasks({ ...input, existingTasks: [resolved] })[0].status, 'RESOLVED');
  assert.throws(() => updateDocumentationTask(tasks[0], 'SET_STATUS', { actorId: 'u1', status: 'INVALID' }), /Unsupported task status/);
});

test('in-app reminders are idempotent and snooze delays them without sending external notifications', () => {
  const task = { id: 'task-1', tenantId: 't1', taskKind: 'UPLOAD_DOCUMENT', status: 'OPEN', ownerId: 'u1', dueAt: '2026-03-01T00:00:00.000Z' };
  const rules = [{ id: 'rule-1', enabled: true, channel: 'IN_APP', triggerCode: 'UPLOAD_DOCUMENT', recipientRole: 'OWNER', repeatDays: 3 }];
  const now = new Date('2026-03-02T00:00:00.000Z');
  const first = buildReminderOutbox({ rules, tasks: [task], tenantId: 't1', now });
  assert.equal(first.length, 1);
  assert.equal(buildReminderOutbox({ rules, tasks: [task], existingOutbox: first, tenantId: 't1', now }).length, 0);
  assert.equal(buildReminderOutbox({ rules, tasks: [{ ...task, status: 'SNOOZED', snoozedUntil: '2026-03-04T00:00:00.000Z' }], tenantId: 't1', now }).length, 0);
  assert.equal(first[0].channel, 'IN_APP');
});

test('CSV export neutralizes formulas and task derivation handles large tenant sets', () => {
  const csv = serializeDocumentationCsv([{ customer: '=1+1', note: 'a,"b"' }], [
    { key: 'customer', label: 'Customer' }, { key: 'note', label: 'Note' }
  ]);
  assert.match(csv, /"'=1\+1"/);
  assert.match(csv, /"a,""b"""/);
  const projects = Array.from({ length: 10000 }, (_, index) => ({ id: `p${index}`, tenantId: 't1' }));
  const tasks = deriveDocumentationTasks({ projects, checklists: [], checklistItems: [] });
  assert.equal(tasks.length, 0);
});
