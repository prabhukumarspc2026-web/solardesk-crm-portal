export const TECHNICAL_STEPS = Object.freeze([
  { title: 'Site verification', description: 'Confirm the assigned project and installation site.' },
  { title: 'Panel QR scanning', description: 'Register each module against the approved project BOM.' },
  { title: 'Equipment verification', description: 'Capture inverter details and verify installed accessories.' },
  { title: 'Quality checklist', description: 'Record installation quality and safety observations.' },
  { title: 'Electrical testing', description: 'Record measurements from qualified personnel.' },
  { title: 'Site photographs', description: 'Attach evidence required for project handover.' },
  { title: 'Customer acknowledgement', description: 'Record customer acknowledgement of the installation.' },
  { title: 'Review & submission', description: 'Review the record and submit it for technical approval.' }
]);

export const TECHNICAL_CHECKS = Object.freeze([
  'Mounting structure and fasteners',
  'Module clamps and layout',
  'DC cable routing and connectors',
  'AC cable routing and protection',
  'ACDB / DCDB as per design',
  'Surge protection device',
  'MCB / isolator as per design',
  'Equipment earthing and bonding',
  'Lightning protection as applicable',
  'Safety labels and cable identification'
]);

export const TECHNICAL_EQUIPMENT = Object.freeze([
  'ACDB',
  'DCDB',
  'Lightning protection',
  'Earthing arrangement',
  'AC / DC cables'
]);

export const TECHNICAL_PHOTOS = Object.freeze([
  'Before installation',
  'Completed rooftop array',
  'Panel serial label',
  'Inverter nameplate',
  'ACDB / DCDB',
  'Earthing and protection',
  'Cable routing',
  'Site overview / customer'
]);

export const TECHNICAL_STATUSES = Object.freeze([
  'DRAFT',
  'CHANGES_REQUESTED',
  'AWAITING_REVIEW',
  'APPROVED'
]);

const objectValue = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const clean = value => String(value ?? '').trim();

export function createTechnicalInstallation(project, existing, { tenantId = '', actorId = '' } = {}) {
  if (!project?.id) throw new Error('A project is required to start a technical installation.');
  const record = existing || {};
  return {
    ...record,
    id: project.id,
    projectId: project.id,
    tenantId: tenantId || record.tenantId || project.tenantId || '',
    leadId: project.leadId,
    assignedTo: project.assignedTo || '',
    status: TECHNICAL_STATUSES.includes(record.status) ? record.status : 'DRAFT',
    fields: objectValue(record.fields),
    panelSerials: Array.isArray(record.panelSerials) ? record.panelSerials : [],
    equipmentChecks: objectValue(record.equipmentChecks),
    qualityChecks: objectValue(record.qualityChecks),
    photos: objectValue(record.photos),
    completedSteps: Array.isArray(record.completedSteps) ? record.completedSteps : [],
    signatureData: record.signatureData || '',
    auditTrail: Array.isArray(record.auditTrail) ? record.auditTrail : [],
    version: Number.isInteger(record.version) && record.version > 0 ? record.version : 0,
    createdBy: record.createdBy || actorId,
    createdAt: record.createdAt || '',
    updatedAt: record.updatedAt || ''
  };
}

export function validateTechnicalStep(step, record, { expectedPanels = null, includeBattery = false } = {}) {
  const errors = [];
  const fields = objectValue(record?.fields);
  const add = message => errors.push(message);

  if (step === 0) {
    if (!clean(fields.installationDate)) add('Enter the installation date.');
    if (!clean(fields.siteReference)) add('Enter a site location or GPS reference.');
    if (fields.siteConfirmed !== true) add('Confirm the customer and installation site.');
  } else if (step === 1) {
    const serials = Array.isArray(record?.panelSerials) ? record.panelSerials : [];
    const normalized = serials.map(serial => clean(serial).toUpperCase());
    if (normalized.some(serial => !serial)) add('Panel serial numbers cannot be blank.');
    if (new Set(normalized).size !== normalized.length) add('Panel serial numbers must be unique.');
    if (serials.length === 0) add('Register at least one panel serial number.');
    if (Number.isInteger(expectedPanels) && expectedPanels > 0 && serials.length !== expectedPanels) {
      add(`Register exactly ${expectedPanels} panel serial numbers to match the approved BOM.`);
    }
    if (Number.isInteger(expectedPanels) && expectedPanels > 0 && serials.length > expectedPanels) {
      add('The registered panel quantity exceeds the approved BOM.');
    }
  } else if (step === 2) {
    for (const key of ['inverterMake', 'inverterModel', 'inverterSerial', 'phase', 'monitoring']) {
      if (!clean(fields[key])) add('Complete the inverter and monitoring details.');
    }
    const equipment = [...TECHNICAL_EQUIPMENT, ...(includeBattery ? ['Battery / BMS'] : [])];
    for (const item of equipment) {
      const result = record?.equipmentChecks?.[item];
      if (!['MATCHES_BOM', 'NOT_APPLICABLE'].includes(result)) {
        add(`Resolve the BOM verification for ${item}.`);
        break;
      }
    }
    if (equipment.some(item => record?.equipmentChecks?.[item] === 'NOT_APPLICABLE') && !clean(fields.equipmentNotes)) {
      add('Add a justification for equipment marked not applicable.');
    }
  } else if (step === 3) {
    const checks = objectValue(record?.qualityChecks);
    if (TECHNICAL_CHECKS.some(item => !['PASS', 'NOT_APPLICABLE'].includes(checks[item]))) {
      add('Complete every quality and safety checklist item.');
    }
    if (TECHNICAL_CHECKS.some(item => checks[item] === 'NOT_APPLICABLE') && !clean(fields.qualityNotes)) {
      add('Explain each checklist item marked not applicable.');
    }
    if (Object.values(checks).includes('FAIL')) add('Resolve failed safety or quality checks before continuing.');
  } else if (step === 4) {
    const readings = ['voc', 'current', 'insulation', 'earth', 'acVoltage'];
    if (!clean(fields.stringReference)) add('Enter the string or MPPT reference.');
    if (readings.some(key => clean(fields[key]) === '' || !Number.isFinite(Number(fields[key])) || Number(fields[key]) < 0)) {
      add('Enter valid non-negative electrical test readings.');
    }
    if (!clean(fields.instrumentId) || !clean(fields.engineerName)) add('Enter the test instrument and qualified engineer reference.');
    if (fields.testResult !== 'PASS') add('Record a passing engineer result before continuing.');
  } else if (step === 5) {
    if (TECHNICAL_PHOTOS.some((_, index) => !record?.photos?.[index]?.storagePath && !record?.photos?.[index]?.demoData)) {
      add('Attach all required installation photographs.');
    }
  } else if (step === 6) {
    if (fields.guidance !== true || fields.warrantyShared !== true || fields.installationAcknowledged !== true) {
      add('Confirm all customer guidance and acknowledgement items.');
    }
    if (!clean(fields.customerName)) add('Enter the customer or representative name.');
    if (!clean(fields.acknowledgementDate)) add('Enter the acknowledgement date.');
    if (!record?.signatureData) add('Capture the customer signature.');
  } else if (step === 7) {
    if (fields.accuracyDeclaration !== true) add('Confirm the accuracy declaration.');
    for (let index = 0; index < 7; index += 1) {
      if (!record?.completedSteps?.includes(index)) add('Complete all seven installation sections before submission.');
    }
  } else {
    add('Unknown installation section.');
  }
  return errors;
}

export function validateTechnicalInstallation(record, options = {}) {
  return TECHNICAL_STEPS.flatMap((step, index) => validateTechnicalStep(index, record, options));
}

export function submitTechnicalInstallation(record, actorId, actorName, now = new Date().toISOString(), options = {}) {
  if (record.status === 'APPROVED' || record.status === 'AWAITING_REVIEW') {
    throw new Error('Submitted or approved installation records cannot be resubmitted.');
  }
  const errors = validateTechnicalInstallation(record, options);
  if (errors.length) throw new Error(errors[0]);
  return {
    ...record,
    status: 'AWAITING_REVIEW',
    submittedAt: now,
    submittedBy: actorId,
    changeRequest: '',
    auditTrail: [...(record.auditTrail || []), { action: 'SUBMITTED', actorId, actorName, at: now }]
  };
}

export function reviewTechnicalInstallation(record, decision, actor, now = new Date().toISOString()) {
  if (!['business_owner', 'admin', 'sales_manager', 'project_manager', 'super_admin'].includes(actor?.role)) {
    throw new Error('Only an authorized manager can review a technical installation.');
  }
  if (record.status !== 'AWAITING_REVIEW') throw new Error('Only submitted installations can be reviewed.');
  if (decision?.action === 'APPROVE') {
    return {
      ...record,
      status: 'APPROVED',
      approvedAt: now,
      approvedBy: actor.id,
      changeRequest: '',
      auditTrail: [...(record.auditTrail || []), { action: 'APPROVED', actorId: actor.id, actorName: actor.name, at: now }]
    };
  }
  if (decision?.action === 'REQUEST_CHANGES' && clean(decision.reason)) {
    return {
      ...record,
      status: 'CHANGES_REQUESTED',
      changeRequest: clean(decision.reason),
      reviewedAt: now,
      reviewedBy: actor.id,
      auditTrail: [...(record.auditTrail || []), {
        action: 'CHANGES_REQUESTED', actorId: actor.id, actorName: actor.name, at: now, reason: clean(decision.reason)
      }]
    };
  }
  throw new Error('Provide a review decision and a reason when requesting changes.');
}
