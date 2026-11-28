import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildConfiguredBom,
  calculateConfiguredTax,
  effectiveGstRate,
  resolveSolarPackagePrice
} from '../public/quotation-config.js';
import { createDemoSolarData } from '../public/demo-solar-data.js';

const expectedCases = [
  ['ONGRID-3KW', 'On-grid', 3.2, [76802, 108791, 127793, 141082, 145914]],
  ['ONGRID-5KW', 'On-grid', 5.12, [113067, 150794, 179788, 201050, 208781]],
  ['ONGRID-10KW', 'On-grid', 10.24, [227782, 286480, 342594, 379969, 391295]],
  ['OFFGRID-3KW', 'Off-grid', 3.2, [212042, 248426, 267755, 283057, 285876]],
  ['OFFGRID-5KW', 'Off-grid', 5.12, [256735, 291395, 321678, 342940, 349383]],
  ['OFFGRID-10KW', 'Off-grid', 10.24, [436024, 494634, 548514, 590373, 603058]],
  ['ONGRID-DCR-3KW', 'On-grid', 3, [107862, 140731, 157720, 170178, 174708]],
  ['ONGRID-DCR-4-8KW-1PH', 'On-grid', 4.8, [162763, 196261, 223443, 243376, 251027]],
  ['ONGRID-DCR-4-8KW-3PH', 'On-grid', 4.8, [186535, 230912, 256521, 276794, 286458]],
  ['ONGRID-DCR-5-4KW-1PH', 'On-grid', 5.4, [185671, 224157, 251137, 279300, 288134]],
  ['ONGRID-DCR-5-4KW-3PH', 'On-grid', 5.4, [203054, 248206, 278785, 304607, 311403]],
  ['ONGRID-DCR-9KW', 'On-grid', 9, [310527, 369225, 420191, 457565, 468891]],
  ['OFFGRID-DCR-3KW', 'Off-grid', 3, [243101, 279485, 297606, 310064, 314595]],
  ['OFFGRID-DCR-5-4KW-1PH', 'Off-grid', 5.4, [306431, 341091, 369480, 389413, 395454]],
  ['OFFGRID-DCR-5-4KW-3PH', 'Off-grid', 5.4, [378020, 423671, 449040, 468973, 475014]],
  ['OFFGRID-DCR-10KW', 'Off-grid', 10.2, [552060, 610670, 664580, 706938, 719773]],
  ['OFFGRID-DCR-15KW', 'Off-grid', 15, [807058, 877484, 956763, 1019054, 1037930]]
];

const scopeIds = [
  'SCOPE-KIT',
  'SCOPE-BOS',
  'STRUCTURE-MINI-RAIL',
  'STRUCTURE-STANDARD',
  'STRUCTURE-HIGH-RAISED'
];

const categoryIds = ['KIT-BUDGET', 'KIT-STANDARD', 'KIT-PREMIUM'];

test('seeds source-based material records and priced packages for every supplied price-list case', () => {
  const { solarKits, configurations } = createDemoSolarData('2026-11-16T00:00:00.000Z');
  const solarKitGst = configurations.gstProfiles.find(profile => profile.id === 'DEMO-GST-SOLAR-KIT');
  const projectGst = configurations.gstProfiles.find(profile => profile.id === 'DEMO-GST-COMPLETE-PROJECT');
  const structure = configurations.structureConfigurations.find(item => item.id === 'SCOPE-KIT');
  const materials = configurations.materialMaster;

  assert.equal(configurations.demoMaterialMasterVersion, 4);
  assert.ok(solarKitGst && projectGst);
  assert.equal(effectiveGstRate(solarKitGst), 5.52);
  assert.equal(effectiveGstRate(projectGst), 8.9);
  assert.equal(solarKits.length, expectedCases.length);
  assert.equal(configurations.systemConfigurations.length, expectedCases.length);
  assert.equal(configurations.bomTemplates.length, expectedCases.length * scopeIds.length * categoryIds.length);
  assert.equal(configurations.customerPriceBooks.length, 0);
  assert.equal(configurations.solarPackages.length, expectedCases.length * scopeIds.length * categoryIds.length);
  assert.ok(configurations.paymentTemplates.some(item => item.status === 'Active' && item.milestones.length > 0));
  assert.ok(materials.length > 0);
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-PV-640'
    && item.description === 'Solar PV Module'
    && item.make === 'EVVO Approval Brand'
    && item.capacity === '640+Wp'
    && item.capacityKwp === 0.64
    && item.pricingBasis === 'solar-capacity-kwp'
    && item.uom === 'Nos.'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-PV-600'
    && item.capacityKwp === 0.6
    && item.uom === 'Nos.'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-INV-ONGRID-10-3PH'
    && item.description === 'Solar On-Grid Tie Inverter'
    && item.make === 'EVVO'
    && item.capacity === '10kW 3phase inverter'
    && item.capacityKwh === 10
    && item.customerUnitPrice === 4500
    && item.pricingBasis === 'inverter-capacity-kwh'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-INV-ONGRID-3-1PH' && item.uom === 'Nos.'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-INV-HYBRID-3-1PH' && item.uom === 'Nos.'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-MONITORING'
    && item.make === ''
    && item.capacity === 'Included'
    && item.uom === ''));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-BATTERY-51V'
    && item.make === 'EVVO Max'
    && item.capacity === '51V/100ah'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-BATTERY-COMBINER'
    && item.make === 'SWIFT Europa'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-DCDB'
    && item.make === 'SWIFT Europa'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-DC-CABLE'
    && item.make === 'Polycab/Siechem'
    && item.pricingBasis === 'cable-length-m'
    && item.uom === 'm'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-AC-CABLE'
    && item.make === 'Polycab/Siechem'
    && item.uom === 'm'));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-EARTHING-KIT'
    && item.make === 'Gravin'
    && item.pricingBasis === 'earthing-node'));
  assert.ok(!materials.some(item => ['DEMO-MAT-PV-550', 'DEMO-MAT-PV-630',
    'DEMO-MAT-PV-500', 'DEMO-MAT-ONGRID-POWERONE', 'DEMO-MAT-ONGRID-DEYE',
    'DEMO-MAT-HYBRID-DEYE'].includes(item.id)));
  assert.ok(materials.some(item => item.id === 'DEMO-MAT-ACCESSORIES' && item.uom === 'Lot'));
  assert.ok(materials.every(item => item.customerUnitPrice > 0
    && item.pricingNote === 'Illustrative demo test selling rate; not a supplier quote.'));
  assert.ok(materials.filter(item => item.pricingBasis === 'inverter-capacity-kwh')
    .every(item => item.capacityKwh > 0));
  assert.ok(materials.every(item => item.id && item.materialCode && item.materialCategory && item.description));
  assert.ok(solarKits.every(kit => Array.isArray(kit.pricing) && kit.pricing.length === 0));

  for (const [caseId, systemType, capacityKw, scopePrices] of expectedCases) {
    const kit = solarKits.find(item => item.id === `DEMO-KIT-${caseId}`);
    const system = configurations.systemConfigurations.find(item => item.id === `DEMO-SYSTEM-${caseId}`);
    const panelWattage = caseId.includes('-DCR-') ? 600 : 640;
    const panelClassification = panelWattage === 600 ? 'DCR' : 'NDCR';

    assert.ok(kit && kit.items.length > 0);
    assert.ok(kit.items.every(item => item.description.trim()));
    assert.ok(kit.items.slice(0, 8).every(item => item.quantity.trim()));
    assert.equal(kit.materialsTemplateVersion, 1);
    assert.deepEqual(kit.items.slice(0, 9).map(item => item.description), [
      'Solar PV Module',
      'Solar On-Grid Tie Inverter',
      'Monitoring device',
      'Module mounting High Raised Structure',
      'Dc Combiner Box',
      'DC cables',
      'AC cables',
      'Earthing Kits',
      `Other accessories required to install ${system.inverterCapacityKw}kW Solar Power Plant`
    ]);
    assert.equal(kit.items[0].capacity, `${panelWattage}Wp`);
    assert.equal(kit.items[0].quantity, `${system.panelQuantity} nos.`);
    assert.equal(kit.items[1].capacity, `${system.inverterCapacityKw}kW inverter; phase as per design`);
    assert.deepEqual(kit.pricing, []);
    assert.equal(kit.systemType, systemType);
    assert.equal(system.panelClassification, panelClassification);
    assert.equal(system.panelWattageWp, panelWattage);
    assert.equal(system.panelWattageWp * system.panelQuantity / 1000, capacityKw);
    for (const categoryId of categoryIds) {
      const categorySuffix = categoryId === 'KIT-STANDARD' ? '' : `-${categoryId}`;
      for (const [index, structureId] of scopeIds.entries()) {
        const selectedStructure = configurations.structureConfigurations.find(item => item.id === structureId);
        const scopeSuffix = structureId === 'SCOPE-KIT' ? '' : `-${structureId}`;
        const template = configurations.bomTemplates.find(item =>
          item.id === `DEMO-BOM-${caseId}${categorySuffix}${scopeSuffix}`);
        const solarPackage = configurations.solarPackages.find(item =>
          item.id === `DEMO-PACKAGE-${caseId}${categorySuffix}${scopeSuffix}`);
        assert.ok(selectedStructure && template && solarPackage);
        assert.ok(template.items.length > 0);
        assert.ok(template.items.every(item => item.id && item.materialId && item.quantityMode));
        assert.equal(template.kitCategoryId, categoryId);
        assert.equal(solarPackage.kitCategoryId, categoryId);
        assert.equal(solarPackage.status, 'Active');
        assert.equal(solarPackage.customerSellingPrice, scopePrices[index]);
        assert.equal(solarPackage.gstProfileId, structureId === 'SCOPE-KIT'
          ? 'DEMO-GST-SOLAR-KIT'
          : 'DEMO-GST-COMPLETE-PROJECT');
        const gstProfile = structureId === 'SCOPE-KIT' ? solarKitGst : projectGst;
        const tax = calculateConfiguredTax(solarPackage.customerSellingPrice, gstProfile);
        assert.equal(tax.taxableValue, scopePrices[index]);
        assert.equal(tax.effectiveRate, structureId === 'SCOPE-KIT' ? 5.52 : 8.9);
        assert.equal(solarPackage.nominalCapacityKw, system.nominalCapacityKw);
        assert.equal(solarPackage.actualSolarCapacityKw, system.actualSolarCapacityKw);
        assert.ok(solarPackage.sourceReference && solarPackage.sourceRow && solarPackage.sourceScope);

        const selection = {
          kitCategoryId: categoryId,
          systemConfigurationId: system.id,
          systemType,
          nominalCapacityKw: system.nominalCapacityKw,
          actualSolarCapacityKw: system.actualSolarCapacityKw,
          panelClassification: system.panelClassification,
          phase: system.phase,
          batteryConfiguration: system.batteryQuantity
            ? `${system.batteryVoltage} V ${system.batteryCapacityAh} Ah × ${system.batteryQuantity}`
            : '',
          structureConfigurationId: selectedStructure.id,
          supplyScope: selectedStructure.supplyScope,
        };
        assert.equal(resolveSolarPackagePrice(solarPackage, selection, '2026-11-16').amount, scopePrices[index]);
        const bom = buildConfiguredBom(template, system, materials, selectedStructure);
        assert.ok(bom.length > 0);
        assert.ok(bom.some(item => item.materialId === 'DEMO-MAT-MONITORING'
          && item.quantity === 'As per Design'));
        if (structureId === 'SCOPE-KIT') {
          assert.ok(!bom.some(item => item.materialId.includes('CABLE')));
          assert.equal(bom.some(item => item.materialId === 'DEMO-MAT-DCDB'),
            system.systemType === 'On-grid' || system.phase === 'Single Phase');
        } else {
          assert.equal(bom.some(item => item.materialId === 'DEMO-MAT-DCDB'),
            system.systemType === 'On-grid' || system.phase === 'Single Phase');
          assert.equal(bom.find(item => item.materialId === 'DEMO-MAT-DC-CABLE')?.quantity, 50);
          assert.equal(bom.find(item => item.materialId === 'DEMO-MAT-AC-CABLE')?.quantity,
            system.phase === 'Single Phase' ? 70 : 40);
          assert.equal(bom.find(item => item.materialId.includes('AC-CABLE'))?.uom, 'm');
          assert.equal(bom.find(item => item.materialId === 'DEMO-MAT-EARTH-CABLE')?.quantity,
            80);
          assert.equal(bom.find(item => item.materialId === 'DEMO-MAT-EARTH-CABLE')?.uom, 'm');
          assert.equal(bom.find(item => item.materialId === 'DEMO-MAT-EARTHING-KIT')?.quantity, 3);
          assert.equal(bom.find(item => item.materialId === 'DEMO-MAT-LIGHTNING-ARRESTER')?.quantity, 1);
          assert.equal(bom.find(item => item.materialId === 'DEMO-MAT-ACCESSORIES')?.uom, 'Lot');
          assert.equal(Boolean(bom.find(item => item.materialId === 'DEMO-MAT-BATTERY-COMBINER')),
            system.batteryQuantity > 0);
        }
      }
    }
  }

  const offGridSystems = configurations.systemConfigurations.filter(item => item.systemType === 'Off-grid');
  assert.ok(offGridSystems.every(item => item.sourceSystemType === 'Hybrid'
    && item.batteryVoltage === 51 && item.batteryCapacityAh === 100 && item.batteryQuantity > 0));
  const standardStructure = configurations.structureConfigurations.find(item => item.id === 'STRUCTURE-STANDARD');
  const highStructure = configurations.structureConfigurations.find(item => item.id === 'STRUCTURE-HIGH-RAISED');
  assert.deepEqual([standardStructure.northHeight, standardStructure.southHeight, standardStructure.heightUnit], [4, 2.5, 'ft']);
  assert.deepEqual([highStructure.northHeight, highStructure.southHeight, highStructure.heightUnit], [8.5, 7, 'ft']);
});
