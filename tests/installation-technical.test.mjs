import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TECHNICAL_CHECKS,
  TECHNICAL_EQUIPMENT,
  TECHNICAL_PHOTOS,
  createTechnicalInstallation,
  reviewTechnicalInstallation,
  submitTechnicalInstallation,
  validateTechnicalStep
} from '../public/installation-technical.js';

const project = { id: 'project-1', leadId: 'lead-1', assignedTo: 'technician-1' };

function completeInstallation() {
  const record = createTechnicalInstallation(project, null, { tenantId: 'tenant-1', actorId: 'technician-1' });
  record.fields = {
    installationDate: '2026-12-01',
    siteReference: 'Customer-confirmed site',
    siteConfirmed: true,
    inverterMake: 'Approved make',
    inverterModel: 'Model X',
    inverterSerial: 'INV-001',
    phase: 'Single phase',
    monitoring: 'Configured',
    stringReference: 'String 1',
    voc: '300',
    current: '0',
    insulation: '2',
    earth: '1',
    acVoltage: '230',
    instrumentId: 'METER-001',
    engineerName: 'Qualified engineer',
    testResult: 'PASS',
    guidance: true,
    warrantyShared: true,
    installationAcknowledged: true,
    customerName: 'Customer',
    acknowledgementDate: '2026-12-01',
    accuracyDeclaration: true
  };
  record.panelSerials = ['PANEL-001'];
  record.equipmentChecks = Object.fromEntries(TECHNICAL_EQUIPMENT.map(item => [item, 'MATCHES_BOM']));
  record.qualityChecks = Object.fromEntries(TECHNICAL_CHECKS.map(item => [item, 'PASS']));
  record.photos = Object.fromEntries(TECHNICAL_PHOTOS.map((_, index) => [index, { storagePath: `photo-${index}` }]));
  record.signatureData = 'data:image/png;base64,test';
  record.completedSteps = [0, 1, 2, 3, 4, 5, 6];
  return record;
}

test('creates a project-bound draft with safe defaults and validates required site data', () => {
  const record = createTechnicalInstallation(project, null, { tenantId: 'tenant-1' });
  assert.equal(record.projectId, project.id);
  assert.equal(record.assignedTo, project.assignedTo);
  assert.deepEqual(record.panelSerials, []);
  assert.ok(validateTechnicalStep(0, record).includes('Enter the installation date.'));
});

test('panel serials are unique and must match the approved BOM quantity', () => {
  const record = completeInstallation();
  record.panelSerials = ['PANEL-001', ' panel-001 '];
  assert.ok(validateTechnicalStep(1, record, { expectedPanels: 2 }).some(error => error.includes('unique')));
  assert.ok(validateTechnicalStep(1, record, { expectedPanels: 3 }).some(error => error.includes('exactly 3')));
});

test('safety failures, missing photo evidence, and incomplete acknowledgement block progression', () => {
  const record = completeInstallation();
  record.qualityChecks[TECHNICAL_CHECKS[0]] = 'FAIL';
  assert.ok(validateTechnicalStep(3, record).some(error => error.includes('Resolve failed')));
  delete record.photos[3];
  assert.ok(validateTechnicalStep(5, record).some(error => error.includes('photographs')));
  record.fields.customerName = '';
  assert.ok(validateTechnicalStep(6, record).includes('Enter the customer or representative name.'));
  record.fields.customerName = 'Customer';
  record.fields.acknowledgementDate = '';
  assert.ok(validateTechnicalStep(6, record).includes('Enter the acknowledgement date.'));
  record.fields.acknowledgementDate = '2026-12-01';
  record.signatureData = '';
  assert.ok(validateTechnicalStep(6, record).includes('Capture the customer signature.'));
});

test('submission requires all completed sections and supervisor review has role and reason gates', () => {
  const record = completeInstallation();
  const submitted = submitTechnicalInstallation(record, 'technician-1', 'Technician', '2026-12-02T00:00:00.000Z');
  assert.equal(submitted.status, 'AWAITING_REVIEW');
  assert.throws(() => submitTechnicalInstallation(submitted, 'technician-1', 'Technician'), /cannot be resubmitted/);
  assert.throws(() => reviewTechnicalInstallation(submitted, { action: 'APPROVE' }, { id: 'tech', role: 'project_executive' }), /authorized manager/);
  assert.throws(() => reviewTechnicalInstallation(submitted, { action: 'REQUEST_CHANGES' }, { id: 'manager', role: 'project_manager' }), /reason/);
  const returned = reviewTechnicalInstallation(submitted, { action: 'REQUEST_CHANGES', reason: 'Correct the test instrument reference.' }, { id: 'manager', name: 'Manager', role: 'project_manager' });
  assert.equal(returned.status, 'CHANGES_REQUESTED');
  const approved = reviewTechnicalInstallation(submitted, { action: 'APPROVE' }, { id: 'manager', name: 'Manager', role: 'project_manager' });
  assert.equal(approved.status, 'APPROVED');
  assert.throws(() => submitTechnicalInstallation(approved, 'technician-1', 'Technician'), /cannot be resubmitted/);
});
