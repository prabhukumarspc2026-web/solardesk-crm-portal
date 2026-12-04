import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  evaluateRuleCondition,
  resolveWorkflowTemplate,
  validateDocumentType,
  validateWorkflowTemplate
} from '../public/documentation-workflows.js';

test('document codes are unique and valid for tenant configuration', () => {
  const type = {
    id: 'doc-1', code: 'customer_electricity_bill', name: 'Electricity bill',
    category: 'Customer', source: 'UPLOAD', sensitivity: 'NORMAL',
    allowedMimeTypes: ['application/pdf'], maxBytes: 10485760
  };
  assert.equal(validateDocumentType(type, []).code, 'CUSTOMER_ELECTRICITY_BILL');
  assert.throws(
    () => validateDocumentType(type, [{ id: 'doc-2', code: 'CUSTOMER_ELECTRICITY_BILL' }]),
    /already exists/
  );
});

test('TN 3 kW residential subsidy resolves and off-grid does not inherit it', () => {
  const subsidy = {
    id: 'subsidy', name: 'TN subsidy', lifecycle: 'PUBLISHED', state: 'Tamil Nadu',
    discomId: 'TANGEDCO', customerCategory: 'Residential', systemType: 'On-grid',
    schemeCode: 'PM_SURYA_GHAR', minCapacityKw: 1, maxCapacityKw: 10,
    priority: 100, effectiveFrom: '2026-01-01', effectiveTo: ''
  };
  const subsidyResolution = resolveWorkflowTemplate([subsidy], {
    state: 'Tamil Nadu', discomId: 'TANGEDCO', customerCategory: 'Residential',
    systemType: 'On-grid', schemeCode: 'PM_SURYA_GHAR', capacityKw: 3
  }, '2026-12-02');
  assert.equal(subsidyResolution.status, 'RESOLVED');
  assert.equal(subsidyResolution.template.id, 'subsidy');

  const offGridResolution = resolveWorkflowTemplate([subsidy], {
    state: 'Tamil Nadu', discomId: 'TANGEDCO', customerCategory: 'Residential',
    systemType: 'Off-grid', schemeCode: 'NONE', capacityKw: 3
  }, '2026-12-02');
  assert.equal(offGridResolution.status, 'NEEDS_CONFIGURATION');
});

test('unknown scheme blocks resolution and ambiguous equal-priority matches fail explicitly', () => {
  const templates = [
    { id: 'a', name: 'A', lifecycle: 'PUBLISHED', state: 'Tamil Nadu', discomId: 'TANGEDCO',
      customerCategory: 'Residential', systemType: 'On-grid', schemeCode: '',
      priority: 10, effectiveFrom: '2026-01-01' },
    { id: 'b', name: 'B', lifecycle: 'PUBLISHED', state: 'Tamil Nadu', discomId: 'TANGEDCO',
      customerCategory: 'Residential', systemType: 'On-grid', schemeCode: '',
      priority: 10, effectiveFrom: '2026-01-01' }
  ];
  const unknown = resolveWorkflowTemplate(templates, {
    discomId: 'TANGEDCO', customerCategory: 'Residential', systemType: 'On-grid',
    schemeCode: '', capacityKw: 3
  }, '2026-12-02');
  assert.equal(unknown.status, 'NEEDS_CONFIGURATION');
  assert.match(unknown.reason, /Ambiguous equal-priority|No template/);
});

test('unknown conditional values produce NEEDS_CONFIGURATION instead of silently opting out', () => {
  const evaluation = evaluateRuleCondition({
    condition: { field: 'schemeCode', operator: 'equals', value: 'PM_SURYA_GHAR' }
  }, { schemeCode: '' });
  assert.equal(evaluation.matches, null);
  assert.match(evaluation.reason, /unknown|needs configuration/i);
});

test('published template overlap and invalid capacity bounds are rejected', () => {
  const templates = [
    { id: 'one', lifecycle: 'PUBLISHED', discomId: 'TANGEDCO', customerCategory: 'Residential',
      systemType: 'On-grid', schemeCode: 'PM_SURYA_GHAR', minCapacityKw: 1, maxCapacityKw: 5 }
  ];
  assert.throws(() => validateWorkflowTemplate({
    id: 'two', name: 'Overlap', version: 1, priority: 10, lifecycle: 'PUBLISHED',
    discomId: 'TANGEDCO', customerCategory: 'Residential', systemType: 'On-grid',
    schemeCode: 'PM_SURYA_GHAR', minCapacityKw: 3, maxCapacityKw: 8,
    effectiveFrom: '2026-01-01', effectiveTo: ''
  }, templates), /overlaps/);
  assert.throws(() => validateWorkflowTemplate({
    name: 'Invalid', version: 1, priority: 1, lifecycle: 'DRAFT',
    minCapacityKw: 8, maxCapacityKw: 3
  }), /cannot exceed/);
});
