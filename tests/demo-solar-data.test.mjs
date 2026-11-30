import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDemoSolarData } from '../public/demo-solar-data.js';

test('starts with an empty inventory-backed BOM setup', () => {
  const { configurations, solarKits } = createDemoSolarData('2026-11-16T00:00:00.000Z');

  assert.equal(configurations.demoMaterialMasterVersion, 8);
  assert.deepEqual(configurations.materialMaster, []);
  assert.deepEqual(configurations.bomTemplates, []);
  assert.deepEqual(configurations.solarPackages, []);
  assert.deepEqual(configurations.customerPriceBooks, []);
  assert.ok(configurations.systemConfigurations.length > 0);
  assert.ok(solarKits.length > 0);
});
