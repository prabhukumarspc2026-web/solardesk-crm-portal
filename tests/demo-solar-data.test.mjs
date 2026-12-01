import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDemoSolarData } from '../public/demo-solar-data.js';

test('seeds inventory-backed BOM templates for 3 and 5 kW DCR and NDCR systems', () => {
  const { configurations, solarKits } = createDemoSolarData('2026-11-16T00:00:00.000Z');

  assert.equal(configurations.demoMaterialMasterVersion, 9);
  assert.deepEqual(configurations.materialMaster, []);
  assert.deepEqual(configurations.bomTemplates.map(template => ({
    capacity: template.nominalCapacityKw,
    panel: template.panelClassification,
    status: template.status
  })), [
    { capacity: 3, panel: 'DCR', status: 'Active' },
    { capacity: 3, panel: 'NDCR', status: 'Active' },
    { capacity: 5, panel: 'DCR', status: 'Active' },
    { capacity: 5, panel: 'NDCR', status: 'Active' }
  ]);
  for (const template of configurations.bomTemplates) {
    assert.ok(template.items.length > 0);
    assert.ok(template.items.every(item => item.productId && item.id));
    assert.ok(template.items.some(item => item.formula === 'Panel Quantity'));
    assert.ok(template.items.some(item => item.formula === 'Inverter Quantity'));
  }
  assert.deepEqual(configurations.solarPackages, []);
  assert.deepEqual(configurations.customerPriceBooks, []);
  assert.ok(configurations.systemConfigurations.length > 0);
  assert.ok(solarKits.length > 0);
});
