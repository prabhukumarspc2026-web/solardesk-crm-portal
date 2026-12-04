export const PORTAL_APPLICATION_KINDS = Object.freeze([
  'NATIONAL', 'STATE', 'FEASIBILITY', 'NET_METER', 'INSPECTION', 'COMMISSIONING'
]);

export const PORTAL_STATUSES = Object.freeze([
  'NOT_STARTED', 'SUBMITTED', 'IN_REVIEW', 'ACTION_REQUIRED', 'APPROVED',
  'REJECTED', 'CANCELLED', 'NOT_APPLICABLE', 'UNKNOWN', 'INSTALLED', 'COMPLETED'
]);

const EVIDENCE_REQUIRED = new Set(['APPROVED', 'INSTALLED', 'COMPLETED']);

export function portalApplicability({ schemeCode, systemType, applicationKind }) {
  if (!schemeCode || !systemType || !PORTAL_APPLICATION_KINDS.includes(applicationKind)) {
    return { status: 'UNKNOWN', reason: 'Scheme, system type and application kind are required.' };
  }
  if (applicationKind === 'NATIONAL' && schemeCode === 'NONE') {
    return { status: 'NOT_APPLICABLE', reason: 'The project is not configured for a subsidy scheme.' };
  }
  if (applicationKind === 'NET_METER' && systemType === 'Off-grid') {
    return { status: 'NOT_APPLICABLE', reason: 'Off-grid systems do not use the configured net-meter workflow.' };
  }
  if (schemeCode === 'PM_SURYA_GHAR' && applicationKind === 'NATIONAL' && systemType === 'On-grid') {
    return { status: 'APPLICABLE', reason: 'National application is configured for this scheme and system.' };
  }
  return { status: 'UNKNOWN', reason: 'Applicability needs explicit workflow configuration.' };
}

export function validatePortalApplication(application, {
  existingApplications = [],
  evidenceBelongsToProject = () => false,
  now = new Date()
} = {}) {
  if (!application.projectId || !application.tenantId) throw new Error('Project and tenant are required.');
  if (!PORTAL_APPLICATION_KINDS.includes(application.applicationKind)) throw new Error('Choose a supported application kind.');
  if (!PORTAL_STATUSES.includes(application.status)) throw new Error('Choose a supported portal status.');
  if (application.source !== 'MANUAL' && application.source !== 'AUTHORIZED_API') throw new Error('Status source must be MANUAL or AUTHORIZED_API.');
  if (application.source === 'AUTHORIZED_API') throw new Error('Authorized API updates are not enabled in the MVP.');
  if (application.status === 'SUBMITTED' && !application.submittedAt && !application.referencePendingReason?.trim()) {
    throw new Error('Enter the submission date or explain why the reference is pending.');
  }
  if (EVIDENCE_REQUIRED.has(application.status) && !application.evidenceVersionId) {
    throw new Error(`${application.status} requires evidence.`);
  }
  if (application.evidenceVersionId && !evidenceBelongsToProject(application.evidenceVersionId, application.projectId, application.tenantId)) {
    throw new Error('Evidence must belong to this tenant and project.');
  }
  const observed = application.lastVerifiedAt ? new Date(application.lastVerifiedAt) : null;
  if (observed && (!Number.isFinite(observed.getTime()) || observed > now)) throw new Error('Observation date cannot be in the future.');
  const submitted = application.submittedAt ? new Date(application.submittedAt) : null;
  if (submitted && (!Number.isFinite(submitted.getTime()) || submitted > now)) throw new Error('Submission date cannot be in the future.');
  if (submitted && observed && observed < submitted) throw new Error('Observation cannot predate submission.');
  const duplicateReference = existingApplications.find(row =>
    row.id !== application.id && row.tenantId === application.tenantId
    && row.providerCode === application.providerCode
    && row.applicationKind === application.applicationKind
    && application.reference && row.reference === application.reference
  );
  if (duplicateReference) throw new Error('This reference is already used for this tenant, provider and application kind.');
  const active = existingApplications.find(row =>
    row.id !== application.id && row.projectId === application.projectId
    && row.applicationKind === application.applicationKind
    && !['REJECTED', 'CANCELLED', 'NOT_APPLICABLE'].includes(row.status)
  );
  if (active) throw new Error('Only one active attempt per application kind is allowed; resubmit from a rejected or cancelled attempt.');
  return { ...application, revision: Math.max(1, Number(application.revision) || 1) };
}

export function createPortalStatusEvent(application, nextStatus, {
  actorId,
  observedAt,
  recordedAt = new Date().toISOString(),
  reason = '',
  evidenceVersionId = ''
} = {}) {
  if (!actorId) throw new Error('Status event actor is required.');
  if (!PORTAL_STATUSES.includes(nextStatus)) throw new Error('Choose a supported portal status.');
  if (application.status === nextStatus && !reason.trim()) throw new Error('A status correction requires a reason.');
  if (!observedAt || new Date(observedAt) > new Date(recordedAt)) throw new Error('Provide a valid observation date that is not in the future.');
  return {
    id: `PSE-${crypto.randomUUID()}`,
    tenantId: application.tenantId,
    projectId: application.projectId,
    applicationId: application.id,
    fromStatus: application.status || 'NOT_STARTED',
    toStatus: nextStatus,
    externalRawStatus: '',
    observedAt,
    recordedAt,
    actorId,
    evidenceVersionId,
    reason: reason.trim(),
    source: 'MANUAL'
  };
}

export function portalReadinessWarnings(application, project) {
  const warnings = [];
  if (application.applicationKind === 'COMMISSIONING' && project?.status !== 'Handover') {
    warnings.push('Commissioning is recorded before project handover; verify prerequisites.');
  }
  if (application.applicationKind === 'NET_METER' && application.status === 'INSTALLED'
    && !application.evidenceVersionId) warnings.push('Net-meter installation is missing evidence.');
  return warnings;
}
