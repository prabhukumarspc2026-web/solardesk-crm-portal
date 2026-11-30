import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildConfiguredBom,
  buildInventoryBom,
  calculateBomSellingPrice,
  calculateQuotationPricing,
  calculateConfiguredSubsidy,
  calculateConfiguredTax,
  createDefaultQuotationConfigurations,
  defaultMaterialPricingBasis,
  effectiveGstRate,
  resolveCustomerPrice,
  resolveMaterialQuotationUnitPrice,
  resolveMaterialUnitPrice,
  resolveSolarPackagePrice,
  validateBomQuantity,
  validateMilestones
} from '../public/quotation-config.js';

test('seeds the default categories, material types, and structure choices without prices', () => {
  const defaults = createDefaultQuotationConfigurations('2026-11-16T00:00:00.000Z');
  assert.deepEqual(defaults.kitCategories.map(item => item.name), ['Budgetary', 'Standard', 'Premium']);
  assert.deepEqual(defaults.structureConfigurations.map(item => item.name), [
    'Solar Kit Only',
    'Solar Kit + BOS',
    'Mini Rail Structure',
    'Standard Structure',
    'High Raised Structure',
    'Custom Structure'
  ]);
  assert.equal(defaults.materialCategories.length, 18);
  assert.deepEqual(defaults.customerPriceBooks, []);
  assert.ok(defaults.gstProfiles.every(profile => profile.status === 'Draft'));
});

test('validates positive BOM quantities and permits decimal meter lengths only', () => {
  assert.equal(validateBomQuantity(3, 'Nos.'), 3);
  assert.equal(validateBomQuantity(2.5, 'm'), 2.5);
  assert.throws(() => validateBomQuantity(2.5, 'Nos.'), /whole numbers/i);
  assert.throws(() => validateBomQuantity(0, 'm'), /greater than zero/i);
});

test('new-generator material rates are explicit per-unit prices, independent of legacy pricing', () => {
  const panel = {
    description: 'PV module',
    pricingBasis: 'solar-capacity-kwp',
    customerUnitPrice: 18000,
    capacityKwp: 0.64,
    quotationUnitPrice: 14500
  };
  assert.equal(resolveMaterialQuotationUnitPrice(panel), 14500);
  assert.throws(() => resolveMaterialQuotationUnitPrice({
    ...panel,
    quotationUnitPrice: ''
  }), /new-generator unit selling price/i);
  assert.equal(resolveMaterialQuotationUnitPrice({ description: 'Included item' }, true), 0);
  assert.throws(() => resolveMaterialQuotationUnitPrice({
    ...panel,
    quotationUnitPrice: 0
  }), /greater than zero/i);
});

test('validates payment milestones to exactly 100 percent', () => {
  assert.equal(validateMilestones([{ name: 'Order', percent: 10 }, { name: 'Dispatch', percent: 70 }, { name: 'Handover', percent: 20 }]), true);
  assert.throws(() => validateMilestones([{ name: 'Order', percent: 10 }, { name: 'Handover', percent: 80 }]), /exactly 100%/i);
  assert.throws(() => validateMilestones([{ name: '', percent: 100 }]), /need a name/i);
});

test('calculates weighted GST allocations and inclusive customer pricing', () => {
  const profile = {
    allocations: [
      { name: 'Solar kit', allocationPercent: 96, gstRate: 5 },
      { name: 'Other allocation', allocationPercent: 4, gstRate: 18 }
    ]
  };
  assert.equal(effectiveGstRate(profile), 5.52);
  assert.deepEqual(calculateConfiguredTax(105.52, profile, true), {
    taxableValue: 100,
    effectiveRate: 5.52,
    taxAmount: 5.52,
    total: 105.52,
    components: [
      { name: 'Solar kit', allocationPercent: 96, gstRate: 5, taxableValue: 96, taxAmount: 4.8 },
      { name: 'Other allocation', allocationPercent: 4, gstRate: 18, taxableValue: 4, taxAmount: 0.72 }
    ]
  });
  assert.throws(() => effectiveGstRate({
    allocations: [{ allocationPercent: 90, gstRate: 5 }]
  }), /add up to exactly 100%/i);
});

test('resolves fixed, per-kWp, and capacity-slab customer prices deterministically', () => {
  const selection = {
    kitCategoryId: 'standard',
    systemConfigurationId: 'hybrid-10',
    systemType: 'Hybrid',
    panelClassification: 'DCR',
    phase: 'Three Phase',
    supplyScope: 'Solar Kit + BOS',
    actualSolarCapacityKw: 10.24
  };
  const common = {
    ...selection,
    status: 'Active',
    effectiveFrom: '2026-01-01',
    effectiveTo: '',
    gstProfileId: 'gst-project',
    gstInclusion: 'Exclusive'
  };
  assert.equal(resolveCustomerPrice([{
    ...common, pricingMethod: 'Fixed Package Pricing', customerSellingPrice: 300000
  }], selection, '2026-11-16').amount, 300000);
  assert.equal(resolveCustomerPrice([{
    ...common, pricingMethod: 'Per kWp Pricing', pricePerKw: 25000
  }], selection, '2026-11-16').amount, 256000);
  assert.equal(resolveCustomerPrice([{
    ...common,
    pricingMethod: 'Capacity Slab Pricing',
    capacitySlabs: [{ minimumKw: 8, maximumKw: 12, pricePerKw: 26000 }]
  }], selection, '2026-11-16').amount, 266240);
  assert.throws(() => resolveCustomerPrice([], selection, '2026-11-16'), /No active customer price/i);
  assert.throws(() => resolveCustomerPrice([{
    ...common, pricingMethod: 'Fixed Package Pricing', customerSellingPrice: 0
  }], selection, '2026-11-16'), /greater than zero/i);
});

test('does not silently choose overlapping active prices', () => {
  const selection = { kitCategoryId: 'budget', systemType: 'On-grid', actualSolarCapacityKw: 3 };
  const price = {
    ...selection, status: 'Active', pricingMethod: 'Fixed Package Pricing',
    customerSellingPrice: 170000, effectiveFrom: '2026-01-01'
  };
  assert.throws(() => resolveCustomerPrice([price, price], selection, '2026-11-16'), /More than one active customer price/i);
});

test('resolves only the exact active solar package and its customer price', () => {
  const selection = {
    kitCategoryId: 'standard',
    systemConfigurationId: 'hybrid-5',
    systemType: 'Hybrid',
    nominalCapacityKw: 5,
    actualSolarCapacityKw: 5.12,
    panelClassification: 'DCR',
    phase: 'Three Phase',
    batteryConfiguration: '51 V 100 Ah × 1',
    structureConfigurationId: 'standard-structure',
    supplyScope: 'Solar Kit + BOS'
  };
  const solarPackage = {
    ...selection,
    status: 'Active',
    effectiveFrom: '2026-01-01',
    effectiveTo: '',
    customerSellingPrice: 280000
  };
  assert.equal(resolveSolarPackagePrice(solarPackage, selection, '2026-11-16').amount, 280000);
  assert.throws(() => resolveSolarPackagePrice({
    ...solarPackage, nominalCapacityKw: 3
  }, selection, '2026-11-16'), /does not match the selected system configuration/i);
  assert.throws(() => resolveSolarPackagePrice({
    ...solarPackage, status: 'Inactive'
  }, selection, '2026-11-16'), /not currently effective/i);
  assert.throws(() => resolveSolarPackagePrice({
    ...solarPackage, effectiveTo: '2026-11-15'
  }, selection, '2026-11-16'), /not currently effective/i);
  assert.throws(() => resolveSolarPackagePrice({
    ...solarPackage, customerSellingPrice: 0
  }, selection, '2026-11-16'), /greater than zero/i);
});

test('applies subsidy eligibility, capacity slabs, and maximum limits', () => {
  const result = calculateConfiguredSubsidy([{
    name: 'Residential scheme',
    status: 'Active',
    customerCategory: 'Residential',
    systemType: 'Hybrid',
    panelClassification: 'DCR',
    minimumCapacityKw: 2,
    maximumCapacityKw: 10,
    maximumSubsidy: 78000,
    capacitySlabs: [{ minimumKw: 3, maximumKw: 5, amount: 50000 }]
  }], { systemType: 'Hybrid', panelClassification: 'DCR', actualSolarCapacityKw: 4 }, 'Residential', 'Tamil Nadu', '2026-11-16');
  assert.equal(result.amount, 50000);
  assert.equal(calculateConfiguredSubsidy([], {}, 'Residential', 'Tamil Nadu', '2026-11-16').amount, 0);
});

test('validates missing customer selection and BOM requirements with clear errors', () => {
  assert.throws(() => resolveCustomerPrice([], null, '2026-11-16'), /valid customer selection/i);
  assert.throws(() => calculateConfiguredSubsidy([], null, 'Residential', 'Tamil Nadu', '2026-11-16'), /valid customer selection/i);
  assert.throws(() => buildConfiguredBom({ status: 'Active', items: [] }, null, [], null), /valid system configuration/i);
  assert.throws(() => buildConfiguredBom({ status: 'Active', items: [] }, {}, null, null), /valid material master/i);
});

test('builds a compatible BOM with fixed, formula, and design quantities', () => {
  const template = {
    status: 'Active',
    items: [
      { id: 'panel-row', materialId: 'panel', quantityMode: 'Formula', formula: 'Panel Quantity', mandatory: true, displayOrder: 1 },
      { id: 'structure-row', materialId: 'structure', quantityMode: 'Design', mandatory: false, displayOrder: 2 }
    ]
  };
  const materials = [
    { id: 'panel', description: 'Solar module', make: 'Configured brand', capacity: '640 Wp', uom: 'Nos.', productWarranty: '12 years', performanceWarranty: '30 years', status: 'Active' },
    { id: 'structure', description: 'Mounting structure', make: '', uom: 'Lot', status: 'Active' }
  ];
  assert.deepEqual(buildConfiguredBom(template, {
    systemType: 'Hybrid', panelQuantity: 16, actualSolarCapacityKw: 10.24
  }, materials, null), [
    { materialId: 'panel', description: 'Solar module', make: 'Configured brand', capacity: '640 Wp', quantity: 16, uom: 'Nos.', productWarranty: '12 years', performanceWarranty: '30 years', customerUnitPrice: 0, displayOrder: 1 },
    { materialId: 'structure', description: 'Mounting structure', make: '', capacity: '', quantity: 'As per Design', uom: 'Lot', productWarranty: '', performanceWarranty: '', customerUnitPrice: 0, displayOrder: 2 }
  ]);
  assert.equal(buildConfiguredBom(template, {
    systemType: 'Hybrid', panelQuantity: 16, actualSolarCapacityKw: 10.24
  }, materials, null, { 'panel-row': 18 })[0].quantity, 18);
  assert.throws(() => buildConfiguredBom({ status: 'Draft', items: [] }, {}, [], null), /No active Bill of Materials/i);
});

test('builds BOM rows from inventory products and resolves quantities and rates', () => {
  const bom = buildInventoryBom({
    status: 'Active',
    items: [
      { id: 'panels', productId: 'panel', quantityMode: 'Formula', formula: 'Panel Quantity', mandatory: true, displayOrder: 1 },
      { id: 'cable', productId: 'cable', quantityMode: 'Fixed', quantity: 25.5, mandatory: true, displayOrder: 2 }
    ]
  }, {
    actualSolarCapacityKw: 5.12,
    panelQuantity: 8,
    inverterQuantity: 1,
    batteryQuantity: 0
  }, [
    { id: 'panel', name: 'PV module', panelCapacityWp: 640, unit: 'Nos.', unitRate: 12000, status: 'Active' },
    { id: 'cable', name: 'DC cable', brand: 'SolarWire', unit: 'm', unitRate: 12, status: 'Active' }
  ]);

  assert.deepEqual(bom.map(item => ({
    productId: item.productId,
    description: item.description,
    quantity: item.quantity,
    uom: item.uom,
    unitRate: item.unitRate
  })), [
    { productId: 'panel', description: 'PV module', quantity: 8, uom: 'Nos.', unitRate: 12000 },
    { productId: 'cable', description: 'DC cable', quantity: 25.5, uom: 'm', unitRate: 12 }
  ]);
});

test('rejects mandatory BOM rows that reference missing inventory or invalid unit quantities', () => {
  assert.throws(() => buildInventoryBom({
    status: 'Active',
    items: [{ id: 'missing', productId: 'unknown', quantityMode: 'Fixed', quantity: 1, mandatory: true }]
  }, { actualSolarCapacityKw: 3 }, []), /missing or inactive/i);

  assert.throws(() => buildInventoryBom({
    status: 'Active',
    items: [{ id: 'panel', productId: 'panel', quantityMode: 'Fixed', quantity: 2.5, mandatory: true }]
  }, {}, [{ id: 'panel', name: 'PV module', unit: 'Nos.' }]), /whole numbers/i);
});

test('uses quantity price slabs across all BOM rows for the same material', () => {
  const bom = buildConfiguredBom({
    status: 'Active',
    items: [
      { id: 'wire-1', materialId: 'wire', quantityMode: 'Fixed', quantity: 2, mandatory: true, displayOrder: 1 },
      { id: 'wire-2', materialId: 'wire', quantityMode: 'Fixed', quantity: 3, mandatory: true, displayOrder: 2 }
    ]
  }, { systemType: 'On-grid' }, [{
    id: 'wire',
    description: 'Solar cable',
    status: 'Active',
    customerUnitPrice: 100,
    customerPriceSlabs: [
      { minimumQuantity: 1, maximumQuantity: 4, unitPrice: 90 },
      { minimumQuantity: 5, maximumQuantity: 10, unitPrice: 80 }
    ]
  }], null);

  assert.deepEqual(bom.map(item => item.customerUnitPrice), [80, 80]);
  assert.equal(calculateBomSellingPrice(bom), 400);
  assert.equal(resolveMaterialUnitPrice({ customerUnitPrice: 100 }, 5), 100);
});

test('prices inverter materials by exact kWh capacity without quantity min/max tiers', () => {
  const inverter = {
    description: 'Inverter',
    pricingBasis: 'inverter-capacity-kwh',
    capacityKwh: 5,
    customerUnitPrice: 3000,
    customerPriceSlabs: [
      { minimumQuantity: 1, maximumQuantity: 2, unitPrice: 2500 },
      { minimumQuantity: 3, maximumQuantity: 10, unitPrice: 2000 }
    ]
  };

  assert.equal(resolveMaterialUnitPrice(inverter, 1), 15000);
  assert.equal(resolveMaterialUnitPrice(inverter, 10), 15000);
  assert.equal(resolveMaterialUnitPrice({ ...inverter, capacityKwh: 10 }, 1), 30000);
});

test('prices materials by their selected capacity, height, length, or node basis', () => {
  assert.equal(defaultMaterialPricingBasis('Solar PV Module'), 'solar-capacity-kwp');
  assert.equal(defaultMaterialPricingBasis('Hybrid Inverter'), 'inverter-capacity-kwh');
  assert.equal(defaultMaterialPricingBasis('Module Mounting Structure'), 'mounting-height-pair');
  assert.equal(defaultMaterialPricingBasis('DC Cable'), 'cable-length-m');
  assert.equal(defaultMaterialPricingBasis('Earthing Kit'), 'earthing-node');

  const materials = [
    { id: 'panel', description: 'Panel', materialCategory: 'Solar PV Module', pricingBasis: 'solar-capacity-kwp', capacityKwp: 0.64, customerUnitPrice: 20000, status: 'Active' },
    { id: 'inverter', description: 'Inverter', materialCategory: 'Hybrid Inverter', pricingBasis: 'inverter-capacity-kwh', capacityKwh: 5, customerUnitPrice: 3000, status: 'Active' },
    { id: 'structure', description: 'Mounting structure', materialCategory: 'Module Mounting Structure', pricingBasis: 'mounting-height-pair', northHeight: 8.5, southHeight: 7, heightUnit: 'ft', customerUnitPrice: 2500, status: 'Active' },
    { id: 'cable', description: 'DC cable', materialCategory: 'DC Cable', pricingBasis: 'cable-length-m', uom: 'm', customerUnitPrice: 12, status: 'Active' },
    { id: 'earth', description: 'Earthing node', materialCategory: 'Earthing Kit', pricingBasis: 'earthing-node', uom: 'Nos.', customerUnitPrice: 450, status: 'Active' }
  ];
  const template = {
    status: 'Active',
    items: [
      { id: 'panels', materialId: 'panel', quantityMode: 'Fixed', quantity: 16, mandatory: true },
      { id: 'inverter', materialId: 'inverter', quantityMode: 'Fixed', quantity: 2, mandatory: true },
      { id: 'structure', materialId: 'structure', quantityMode: 'Fixed', quantity: 1, mandatory: true },
      { id: 'cable', materialId: 'cable', quantityMode: 'Fixed', quantity: 40, mandatory: true, uom: 'm' },
      { id: 'earth', materialId: 'earth', quantityMode: 'Fixed', quantity: 3, mandatory: true }
    ]
  };
  const bom = buildConfiguredBom(template, { systemType: 'Hybrid' }, materials, {
    northHeight: 8.5, southHeight: 7, heightUnit: 'ft'
  });

  assert.deepEqual(bom.map(item => item.customerUnitPrice), [12800, 15000, 2500, 12, 450]);
  assert.equal(calculateBomSellingPrice(bom), 239130);
  assert.throws(() => buildConfiguredBom(template, { systemType: 'Hybrid' }, materials, {
    northHeight: 4, southHeight: 2.5, heightUnit: 'ft'
  }), /does not match the selected north and south heights/i);
  assert.throws(() => resolveMaterialUnitPrice({
    description: 'Unspecified panel', pricingBasis: 'solar-capacity-kwp', customerUnitPrice: 100
  }, 1), /positive kWp capacity/i);
});

test('requires a fully priced numeric BOM for automatic package pricing', () => {
  assert.throws(() => calculateBomSellingPrice([
    { description: 'Mounting structure', quantity: 'As per Design', customerUnitPrice: 100 }
  ]), /requires a numeric quantity/i);
  assert.throws(() => calculateBomSellingPrice([
    { description: 'Solar panel', quantity: 2, customerUnitPrice: 0 }
  ]), /positive selling price/i);
  assert.throws(() => calculateBomSellingPrice([
    { description: 'Solar panel', quantity: 2, customerUnitPrice: 100 },
    { description: 'DC cable', quantity: 50, customerUnitPrice: 0 }
  ]), /positive selling price/i);
});

test('calculates quotation cost, markup, target margin, tax and milestones from decimal-safe values', () => {
  const lines = [
    { description: 'Panels', quantity: 16, unitCost: 11500 },
    { description: 'Inverter', quantity: 1, unitCost: 125000 },
    { description: 'Battery', quantity: 2, unitCost: 85000 },
    { description: 'AC cable', quantity: 40, unitCost: 150 },
    { description: 'DC cable', quantity: 50, unitCost: 45 },
    { description: 'Earth cable', quantity: 80, unitCost: 35 },
    { description: 'Earth bits', quantity: 3, unitCost: 1200 },
    { description: 'Lightning arrester', quantity: 1, unitCost: 1500 },
    { description: 'Accessories', quantity: 1, unitCost: 2500 },
    { description: 'Structure', quantity: 1, unitCost: 50000 },
    { description: 'Installation', quantity: 1, unitCost: 15000 }
  ];
  const markup = calculateQuotationPricing({
    lines, pricingMethod: 'cost-plus-markup', markupPercent: 20, taxRate: 8.9,
    paymentMilestones: [{ name: 'Order', percent: 10 }, { name: 'Dispatch', percent: 80 }, { name: 'Handover', percent: 10 }]
  });
  assert.equal(markup.totalCost, 562650);
  assert.equal(markup.grossSellingPrice, 675180);
  assert.equal(markup.grossProfit, 112530);
  assert.equal(markup.tax, 60091.02);
  assert.equal(markup.payable, 735271.02);
  assert.equal(Math.round(markup.paymentPlan.reduce((sum, item) => sum + item.amount, 0) * 100), Math.round(markup.payable * 100));

  const margin = calculateQuotationPricing({
    lines, pricingMethod: 'target-gross-margin', marginPercent: 20
  });
  assert.equal(margin.grossSellingPrice, 703312.5);
  assert.equal(margin.grossProfit, 140662.5);
});

test('rejects invalid pricing and requires explicit below-cost authorization', () => {
  assert.throws(() => calculateQuotationPricing({
    lines: [{ quantity: 1, unitCost: 100, unitSellingPrice: 0 }],
    pricingMethod: 'material-selling-prices'
  }), /mark the item as included/i);
  assert.throws(() => calculateQuotationPricing({
    lines: [{ quantity: 1, unitCost: 100 }],
    pricingMethod: 'target-gross-margin', marginPercent: 100
  }), /less than 100%/i);
  assert.throws(() => calculateQuotationPricing({
    lines: [{ quantity: 1, unitCost: 100 }],
    pricingMethod: 'fixed-package-price', fixedPrice: 50
  }), /authorized exception/i);
  assert.throws(() => calculateQuotationPricing({
    lines: [{ quantity: 1, unitCost: 100 }],
    pricingMethod: 'fixed-package-price', fixedPrice: 50, allowBelowCost: true, discount: -1
  }), /cannot be negative/i);
});

test('calculates material, fixed and capacity-rate selling methods with options', () => {
  const common = {
    lines: [{ description: 'Equipment', quantity: 2, unitCost: 40, unitSellingPrice: 75 }]
  };
  assert.equal(calculateQuotationPricing({
    ...common, pricingMethod: 'material-selling-prices',
    additionalCosts: [{ description: 'Delivery', cost: 10, sellingPrice: 15 }]
  }).grossSellingPrice, 165);
  assert.equal(calculateQuotationPricing({
    ...common, pricingMethod: 'fixed-package-price', fixedPrice: 150,
    additionalCosts: [{ description: 'Optional work', sellingPrice: 25 }]
  }).grossSellingPrice, 175);
  assert.equal(calculateQuotationPricing({
    ...common, pricingMethod: 'per-kw', capacityKw: 10, ratePerKw: 20,
    additionalCosts: [{ description: 'Optional work', sellingPrice: 25 }]
  }).grossSellingPrice, 225);
  assert.equal(calculateQuotationPricing({
    lines: [
      { description: 'Priced parent', quantity: 1, unitCost: 10, unitSellingPrice: 30 },
      { description: 'Included item', quantity: 1, unitCost: 20, included: true }
    ],
    pricingMethod: 'material-selling-prices'
  }).grossSellingPrice, 30);
});
