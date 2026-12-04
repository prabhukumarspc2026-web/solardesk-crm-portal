const OPEN_AUTHORITY_STATUSES = new Set(['SUBMITTED', 'IN_REVIEW', 'ACTION_REQUIRED']);
const OPEN_SUBSIDY_STATUSES = new Set(['SUBMITTED', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'APPROVED', 'PARTIALLY_CREDITED']);
const PENDING_DOCUMENT_STATUSES = new Set(['PENDING', 'UPLOADED', 'UNDER_REVIEW', 'REJECTED']);

export function deriveDocumentationMetrics({
  projects = [],
  checklists = [],
  checklistItems = [],
  portalApplications = [],
  subsidyClaims = [],
  now = new Date()
} = {}) {
  const projectIds = new Set(projects.map(item => item.id));
  const checklistByProject = new Map(checklists.filter(item => projectIds.has(item.projectId)).map(item => [item.projectId, item]));
  const itemsByChecklist = new Map();
  for (const item of checklistItems) {
    if (!itemsByChecklist.has(item.checklistId)) itemsByChecklist.set(item.checklistId, []);
    itemsByChecklist.get(item.checklistId).push(item);
  }
  const active = new Set();
  const pendingRequired = new Set();
  const completed = new Set();
  for (const project of projects) {
    const checklist = checklistByProject.get(project.id);
    if (!checklist) continue;
    if (checklist.status === 'CLOSED') {
      completed.add(project.id);
      continue;
    }
    active.add(project.id);
    const requiredItems = (itemsByChecklist.get(checklist.id) || []).filter(item =>
      item.requirement === 'REQUIRED' && item.status !== 'NOT_APPLICABLE'
    );
    if (requiredItems.some(item => item.status !== 'VERIFIED'
      && !(item.status === 'WAIVED' && item.waivedBy && item.waiverReason))) {
      pendingRequired.add(project.id);
    }
  }
  const awaitingAuthority = new Set();
  for (const application of portalApplications) {
    if (projectIds.has(application.projectId) && application.applicabilityStatus === 'APPLICABLE'
      && OPEN_AUTHORITY_STATUSES.has(application.status)) awaitingAuthority.add(application.projectId);
  }
  const pendingClaims = subsidyClaims.filter(claim => projectIds.has(claim.projectId)
    && claim.applicabilityStatus !== 'NOT_APPLICABLE' && OPEN_SUBSIDY_STATUSES.has(claim.status));
  const staleApplications = portalApplications.filter(application => projectIds.has(application.projectId)
    && application.applicabilityStatus === 'APPLICABLE'
    && OPEN_AUTHORITY_STATUSES.has(application.status)
    && application.lastVerifiedAt
    && now.getTime() - new Date(application.lastVerifiedAt).getTime() > 14 * 86400000);
  return {
    activeDocumentedProjects: active.size,
    projectsWithPendingRequired: pendingRequired.size,
    projectsAwaitingAuthority: awaitingAuthority.size,
    closedDocumentationProjects: completed.size,
    pendingSubsidyClaims: pendingClaims.length,
    staleAuthorityApplications: staleApplications.length
  };
}

export function deriveDocumentationTasks({
  projects = [],
  checklists = [],
  checklistItems = [],
  portalApplications = [],
  subsidyClaims = [],
  existingTasks = [],
  now = new Date(),
  staleDays = 14
} = {}) {
  const projectById = new Map(projects.map(project => [project.id, project]));
  const checklistById = new Map(checklists.map(item => [item.id, item]));
  const existingByKey = new Map(existingTasks.map(task => [task.stableKey, task]));
  const desired = new Map();
  const add = (project, sourceType, source, taskKind, title, dueAt, priority, ownerId) => {
    const stableKey = `${project.id}:${sourceType}:${source.id}:${taskKind}`;
    const existing = existingByKey.get(stableKey);
    const activeStatus = existing?.status || 'OPEN';
    desired.set(stableKey, {
      id: existing?.id || `TASK-${stableKey}`,
      stableKey,
      tenantId: project.tenantId,
      projectId: project.id,
      sourceType,
      sourceId: source.id,
      taskKind,
      title,
      ownerId: existing?.ownerId || ownerId || '',
      assignedTo: existing?.ownerId || ownerId || '',
      status: activeStatus,
      dueAt: existing?.dueAt || dueAt || '',
      priority: existing?.priority || priority,
      resolvedAt: existing?.resolvedAt || '',
      createdAt: existing?.createdAt || now.toISOString(),
      updatedAt: existing?.updatedAt || now.toISOString()
    });
  };
  for (const item of checklistItems) {
    const checklist = checklistById.get(item.checklistId), project = checklist && projectById.get(checklist.projectId);
    if (!project || item.requirement !== 'REQUIRED' || !PENDING_DOCUMENT_STATUSES.has(item.status)) continue;
    add(project, 'CHECKLIST_ITEM', item, item.status === 'REJECTED' ? 'REVERIFY_DOCUMENT' : 'UPLOAD_DOCUMENT',
      `${item.status === 'REJECTED' ? 'Reverify' : 'Provide'} ${item.documentName || 'required document'}`,
      item.dueAt, item.status === 'REJECTED' ? 'HIGH' : 'NORMAL', item.ownerUserId || project.assignedTo);
  }
  for (const application of portalApplications) {
    const project = projectById.get(application.projectId);
    if (!project || application.applicabilityStatus !== 'APPLICABLE') continue;
    if (application.status === 'ACTION_REQUIRED') add(project, 'PORTAL_APPLICATION', application, 'PORTAL_ACTION',
      `${application.applicationKind} application needs action`, application.actionDueAt, 'HIGH', application.ownerId || project.assignedTo);
    if (application.status === 'SUBMITTED' || application.status === 'IN_REVIEW') {
      const observedAt = application.lastVerifiedAt ? new Date(application.lastVerifiedAt).getTime() : 0;
      if (observedAt && now.getTime() - observedAt > staleDays * 86400000) add(project, 'PORTAL_APPLICATION', application, 'STALE_PORTAL_UPDATE',
        `${application.applicationKind} status needs verification`, '', 'NORMAL', application.ownerId || project.assignedTo);
    }
  }
  for (const claim of subsidyClaims) {
    const project = projectById.get(claim.projectId);
    if (!project || claim.applicabilityStatus === 'NOT_APPLICABLE') continue;
    if (claim.status === 'ACTION_REQUIRED') add(project, 'SUBSIDY_CLAIM', claim, 'SUBSIDY_ACTION',
      `${claim.schemeCode} claim needs action`, claim.actionDueAt, 'HIGH', claim.assignedTo || project.assignedTo);
  }
  for (const task of existingTasks) {
    if (desired.has(task.stableKey)) continue;
    if (task.status !== 'RESOLVED') desired.set(task.stableKey, {
      ...task, status: 'RESOLVED', resolvedAt: task.resolvedAt || now.toISOString(), updatedAt: now.toISOString()
    });
  }
  return [...desired.values()];
}

export function updateDocumentationTask(task, action, { ownerId, dueAt, snoozedUntil, status, actorId, now = new Date() } = {}) {
  if (!actorId) throw new Error('Task update actor is required.');
  if (action === 'ASSIGN') {
    if (!ownerId) throw new Error('Choose a task owner.');
    return { ...task, ownerId, assignedTo: ownerId, updatedAt: now.toISOString(), updatedBy: actorId };
  }
  if (action === 'SET_DUE_DATE') {
    if (!dueAt) throw new Error('Choose a due date.');
    return { ...task, dueAt, updatedAt: now.toISOString(), updatedBy: actorId };
  }
  if (action === 'SNOOZE') {
    if (!snoozedUntil || new Date(snoozedUntil) <= now) throw new Error('Snooze time must be in the future.');
    return { ...task, status: 'SNOOZED', snoozedUntil, updatedAt: now.toISOString(), updatedBy: actorId };
  }
  if (action === 'RESOLVE') {
    return { ...task, status: 'RESOLVED', resolvedAt: now.toISOString(), updatedAt: now.toISOString(), updatedBy: actorId };
  }
  if (action === 'REOPEN') {
    return { ...task, status: 'OPEN', resolvedAt: '', snoozedUntil: '', updatedAt: now.toISOString(), updatedBy: actorId };
  }
  if (action === 'SET_STATUS') {
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(status)) throw new Error('Unsupported task status.');
    return {
      ...task,
      status,
      resolvedAt: status === 'RESOLVED' ? now.toISOString() : '',
      snoozedUntil: '',
      updatedAt: now.toISOString(),
      updatedBy: actorId
    };
  }
  throw new Error('Unsupported task action.');
}

export function buildReminderOutbox({ rules = [], tasks = [], existingOutbox = [], now = new Date(), tenantId }) {
  const existingKeys = new Set(existingOutbox.map(item => item.eventKey));
  const outbox = [];
  for (const rule of rules) {
    if (!rule.enabled || rule.channel !== 'IN_APP') continue;
    for (const task of tasks) {
      if (task.tenantId !== tenantId || ['RESOLVED'].includes(task.status)) continue;
      if (task.status === 'SNOOZED' && task.snoozedUntil && new Date(task.snoozedUntil) > now) continue;
      if (rule.triggerCode !== task.taskKind) continue;
      const due = task.dueAt ? new Date(task.dueAt) : null;
      const leadDays = Number(rule.leadDays) || 0;
      if (!due || due.getTime() - now.getTime() > leadDays * 86400000) continue;
      const daysPastDue = Math.max(0, Math.floor((now.getTime() - due.getTime()) / 86400000));
      const repeatDays = Math.max(1, Number(rule.repeatDays) || 3);
      const bucket = daysPastDue ? `OVERDUE-${Math.floor(daysPastDue / repeatDays)}` : due.toISOString().slice(0, 10);
      const recipient = rule.recipientRole === 'OWNER' ? task.ownerId : rule.recipientRole;
      if (!recipient) continue;
      const eventKey = `${rule.id}:${task.id}:${recipient}:${bucket}`;
      if (existingKeys.has(eventKey)) continue;
      existingKeys.add(eventKey);
      outbox.push({
        id: `OUTBOX-${eventKey}`,
        tenantId,
        eventKey,
        taskId: task.id,
        recipient,
        channel: 'IN_APP',
        scheduledAt: now.toISOString(),
        deliveryStatus: 'PENDING',
        attempts: 0
      });
    }
  }
  return outbox;
}

export function safeCsvCell(value) {
  let text = String(value ?? '');
  if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function serializeDocumentationCsv(rows, columns) {
  return [columns.map(column => safeCsvCell(column.label)).join(','), ...rows.map(row =>
    columns.map(column => safeCsvCell(row[column.key])).join(',')
  )].join('\r\n');
}
