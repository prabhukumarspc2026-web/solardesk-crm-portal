import { evaluateRuleCondition, resolveWorkflowTemplate } from './documentation-workflows.js';

export const CHECKLIST_ITEM_STATES = [
  'PENDING', 'UPLOADED', 'UNDER_REVIEW', 'VERIFIED', 'REJECTED', 'WAIVED', 'NOT_APPLICABLE'
];

export function projectDocumentationAttributes(project, lead = {}, survey = {}, quotation = {}) {
  return {
    state: project.state || lead.state || 'Tamil Nadu',
    discomId: project.discomId || survey.discom || '',
    customerCategory: project.customerCategory || lead.category || '',
    systemType: project.systemType || quotation.systemType || '',
    schemeCode: project.schemeCode || quotation.schemeCode || '',
    capacityKw: project.capacityKw ?? lead.capacityKw ?? ''
  };
}

export function addOffsetDate(anchor, offsetDays) {
  if (!anchor) return null;
  const date = new Date(`${anchor}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  date.setDate(date.getDate() + Number(offsetDays || 0));
  return date.toISOString().slice(0, 10);
}

export function resolveProjectChecklist(project, lead, survey, quotation, templates, rules, documentTypes, now = new Date()) {
  const attributes = projectDocumentationAttributes(project, lead, survey, quotation);
  const missing = ['state', 'discomId', 'schemeCode'].filter(field =>
    attributes[field] == null || attributes[field] === ''
  );
  const resolution = resolveWorkflowTemplate(templates, attributes, now.toISOString().slice(0, 10));
  if (missing.length) {
    return {
      status: 'NEEDS_CONFIGURATION',
      resolutionStatus: 'NEEDS_CONFIGURATION',
      workflowVersionId: null,
      snapshotAttributes: attributes,
      items: [],
      reason: `Missing project attributes: ${missing.join(', ')}.`
    };
  }
  if (resolution.status !== 'RESOLVED') {
    return {
      status: resolution.status,
      resolutionStatus: resolution.status,
      workflowVersionId: null,
      snapshotAttributes: attributes,
      items: [],
      reason: resolution.reason
    };
  }
  const templateRules = rules
    .filter(rule => rule.templateVersionId === resolution.template.id)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
  const items = templateRules.map(rule => {
    const evaluation = evaluateRuleCondition(rule, attributes);
    const documentType = documentTypes.find(type => type.id === rule.documentTypeId);
    let status = 'PENDING';
    let unresolved = false;
    if (evaluation.matches === null) {
      status = 'PENDING';
      unresolved = true;
    } else if (evaluation.matches === false) {
      status = 'NOT_APPLICABLE';
    }
    const anchor = rule.anchorEvent === 'PROJECT_CREATED'
      ? (project.createdAt || '').slice(0, 10)
      : rule.anchorEvent === 'APPLICATION_SUBMITTED'
        ? (project.applicationSubmittedAt || '')
        : '';
    return {
      id: `${project.id}:${rule.id}`,
      checklistId: `CL-${project.id}`,
      stableKey: `${resolution.template.id}:${rule.id}`,
      ruleSnapshot: { ...rule },
      documentTypeId: rule.documentTypeId,
      documentName: documentType?.name || rule.documentTypeId,
      stage: rule.stageCode,
      requirement: rule.requirement,
      status,
      unresolved,
      ownerRole: rule.assignedRole,
      ownerUserId: null,
      dueAt: unresolved ? null : addOffsetDate(anchor, rule.dueOffsetDays),
      anchorEventId: anchor ? `${rule.anchorEvent}:${anchor}` : null,
      waiverReason: '',
      waiverApprovedBy: null,
      version: 1
    };
  });
  return {
    status: 'RESOLVED',
    resolutionStatus: 'RESOLVED',
    workflowVersionId: resolution.template.id,
    snapshotAttributes: attributes,
    items,
    reason: resolution.reason
  };
}

export function calculateChecklistReadiness(items) {
  const unresolved = items.filter(item => item.unresolved);
  if (unresolved.length) {
    return { status: 'NEEDS_CONFIGURATION', percent: null, applicableRequired: 0, completeRequired: 0 };
  }
  const required = items.filter(item => item.requirement === 'REQUIRED' && item.status !== 'NOT_APPLICABLE');
  if (!required.length) return { status: 'N/A', percent: null, applicableRequired: 0, completeRequired: 0 };
  const complete = required.filter(item => item.status === 'VERIFIED' || item.status === 'WAIVED').length;
  return {
    status: 'READY',
    percent: Math.round(complete / required.length * 100),
    applicableRequired: required.length,
    completeRequired: complete
  };
}

export function reconcileChecklistItems(existingItems, resolvedItems) {
  const existing = new Map(existingItems.map(item => [item.stableKey, item]));
  const additions = [];
  const removals = [];
  const changes = [];
  for (const resolved of resolvedItems) {
    const current = existing.get(resolved.stableKey);
    if (!current) additions.push(resolved);
    else if (JSON.stringify(current.ruleSnapshot) !== JSON.stringify(resolved.ruleSnapshot)) changes.push({ existing: current, resolved });
  }
  for (const current of existingItems) {
    if (!resolvedItems.some(item => item.stableKey === current.stableKey)) removals.push({ ...current, status: 'NOT_APPLICABLE' });
  }
  return { additions, removals, changes };
}

export function transitionChecklistItem(item, action, options = {}) {
  const currentVersion = Number(item.version || 1);
  if (options.expectedVersion != null && Number(options.expectedVersion) !== currentVersion) {
    throw new Error('Checklist item changed concurrently. Refresh and retry.');
  }
  let status = item.status;
  if (action === 'UPLOAD') status = 'UPLOADED';
  if (action === 'REJECTED') status = 'REJECTED';
  if (action === 'VERIFY') status = 'VERIFIED';
  if (action === 'REPLACE') status = 'UPLOADED';
  if (action === 'WAIVE') {
    if (!item.ruleSnapshot?.allowWaiver) throw new Error('Waiver is not allowed for this requirement.');
    if (!String(options.reason || '').trim()) throw new Error('An approved waiver reason is required.');
    if (!options.approver) throw new Error('A Business Owner approver is required.');
    status = 'WAIVED';
  }
  if (action === 'REOPEN') status = 'PENDING';
  return {
    ...item,
    status,
    waiverReason: action === 'WAIVE' ? String(options.reason).trim() : item.waiverReason,
    waiverApprovedBy: action === 'WAIVE' ? options.approver : item.waiverApprovedBy,
    version: currentVersion + 1
  };
}
