export const DEFAULT_MATERIAL_CATEGORIES = [
  'Solar PV Module',
  'On-grid Inverter',
  'Hybrid Inverter',
  'Lithium Battery',
  'Monitoring Device',
  'Battery Combiner Box',
  'DC Combiner Box',
  'AC Distribution Box',
  'DC Distribution Box',
  'DC Cable',
  'AC Cable',
  'Earthing Cable',
  'Earthing Kit',
  'Earthing Bit',
  'Lightning Arrester',
  'Module Mounting Structure',
  'Other Accessories',
  'Installation and Commissioning'
];

export function defaultMaterialPricingBasis(category) {
  if (category === 'Solar PV Module') return 'solar-capacity-kwp';
  if (category === 'On-grid Inverter' || category === 'Hybrid Inverter') return 'inverter-capacity-kwh';
  if (category === 'Module Mounting Structure') return 'mounting-height-pair';
  if (['AC Cable', 'DC Cable', 'Earthing Cable'].includes(category)) return 'cable-length-m';
  if (['Earthing Kit', 'Earthing Bit'].includes(category)) return 'earthing-node';
  return 'unit';
}

export function createDefaultQuotationConfigurations(createdAt = new Date().toISOString()) {
  const record = (id, fields) => ({ id, ...fields, shared: true, createdAt });
  return {
    kitCategories: [
      record('KIT-BUDGET', { name: 'Budgetary', description: 'Budget solar package', status: 'Active', displayOrder: 1 }),
      record('KIT-STANDARD', { name: 'Standard', description: 'Standard solar package', status: 'Active', displayOrder: 2 }),
      record('KIT-PREMIUM', { name: 'Premium', description: 'Premium solar package', status: 'Active', displayOrder: 3 })
    ],
    materialCategories: DEFAULT_MATERIAL_CATEGORIES.map((name, index) =>
      record(`MATCAT-${String(index + 1).padStart(2, '0')}`, { name, status: 'Active' })),
    materialMaster: [],
    systemConfigurations: [],
    structureConfigurations: [
      ['SCOPE-KIT', 'Solar Kit Only', 'Core solar equipment'],
      ['SCOPE-BOS', 'Solar Kit + BOS', 'Equipment and Balance of System materials'],
      ['STRUCTURE-MINI-RAIL', 'Mini Rail Structure', 'Includes installation and commissioning'],
      ['STRUCTURE-STANDARD', 'Standard Structure', 'Standard-height installation'],
      ['STRUCTURE-HIGH-RAISED', 'High Raised Structure', 'Elevated structure with installation'],
      ['STRUCTURE-CUSTOM', 'Custom Structure', 'Site-specific structure']
    ].map(([id, name, description]) => record(id, {
      name, description, supplyScope: id.startsWith('SCOPE-') ? name : 'Solar Kit + BOS',
      status: 'Active', installationIncluded: id !== 'SCOPE-KIT', civilWorkIncluded: false,
      northHeight: id === 'STRUCTURE-STANDARD' ? 4 : id === 'STRUCTURE-HIGH-RAISED' ? 8.5 : '',
      southHeight: id === 'STRUCTURE-STANDARD' ? 2.5 : id === 'STRUCTURE-HIGH-RAISED' ? 7 : '',
      heightUnit: 'ft', structureMaterial: ''
    })),
    bomTemplates: [],
    customerPriceBooks: [],
    solarPackages: [],
    gstProfiles: [
      record('GST-SOLAR-KIT-EXAMPLE', {
        name: 'Solar Kit (example)', allocations: [{ name: 'Solar kit', allocationPercent: 96, gstRate: 5 }, { name: 'Other allocation', allocationPercent: 4, gstRate: 18 }],
        effectiveFrom: '', effectiveTo: '', status: 'Draft'
      }),
      record('GST-COMPLETE-PROJECT-EXAMPLE', {
        name: 'Complete Solar Project (example)', allocations: [{ name: 'Solar project', allocationPercent: 70, gstRate: 5 }, { name: 'Other allocation', allocationPercent: 30, gstRate: 18 }],
        effectiveFrom: '', effectiveTo: '', status: 'Draft'
      })
    ],
    subsidyConfigurations: [],
    optionalUpgrades: [],
    paymentTemplates: [
      record('PAYMENT-DEFAULT', {
        name: 'Standard payment milestones',
        milestones: [
          { name: 'Order Confirmation', percent: 10 },
          { name: 'Before Material Dispatch', percent: 70 },
          { name: 'Installation Completion', percent: 20 }
        ],
        status: 'Draft'
      })
    ],
    quotationTemplates: []
  };
}

const number = value => Number(value);
const roundCurrency = value => Math.round((value + Number.EPSILON) * 100) / 100;

export function validateBomQuantity(quantity, unit) {
  const value = number(quantity);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('BOM quantities must be greater than zero.');
  }
  const normalizedUnit = String(unit || '').trim().toLowerCase().replace(/\./g, '');
  const lengthUnits = ['m', 'meter', 'meters', 'metre', 'metres', 'mtr'];
  if (!lengthUnits.includes(normalizedUnit) && !Number.isInteger(value)) {
    throw new Error('Count-based BOM quantities must be whole numbers.');
  }
  return value;
}

export function validateMilestones(milestones) {
  if (!Array.isArray(milestones) || !milestones.length
    || milestones.some(item => !String(item.name || '').trim()
      || !Number.isFinite(number(item.percent)) || number(item.percent) <= 0)) {
    throw new Error('Payment milestones need a name and a positive percentage.');
  }
  const total = milestones.reduce((sum, item) => sum + number(item.percent), 0);
  if (Math.abs(total - 100) > 0.0001) {
    throw new Error('Payment milestone percentages must add up to exactly 100%.');
  }
  return true;
}

export function effectiveGstRate(profile) {
  const allocations = profile?.allocations;
  if (!Array.isArray(allocations) || !allocations.length
    || allocations.some(row => !Number.isFinite(number(row.allocationPercent))
      || number(row.allocationPercent) < 0
      || !Number.isFinite(number(row.gstRate))
      || number(row.gstRate) < 0
      || number(row.gstRate) > 100)) {
    throw new Error('GST profile needs valid allocation and GST percentages.');
  }
  const allocationTotal = allocations.reduce((sum, row) => sum + number(row.allocationPercent), 0);
  if (Math.abs(allocationTotal - 100) > 0.0001) {
    throw new Error('GST profile allocation percentages must add up to exactly 100%.');
  }
  return allocations.reduce((sum, row) =>
    sum + number(row.allocationPercent) * number(row.gstRate) / 100, 0);
}

export function calculateConfiguredTax(amount, profile, gstInclusive = false) {
  const enteredAmount = number(amount);
  if (!Number.isFinite(enteredAmount) || enteredAmount < 0) {
    throw new Error('Customer price must be a non-negative amount.');
  }
  const rate = effectiveGstRate(profile);
  const taxableValue = roundCurrency(gstInclusive ? enteredAmount / (1 + rate / 100) : enteredAmount);
  const components = profile.allocations.map(row => {
    const componentTaxable = taxableValue * number(row.allocationPercent) / 100;
    return {
      name: String(row.name || 'GST'),
      allocationPercent: number(row.allocationPercent),
      gstRate: number(row.gstRate),
      taxableValue: roundCurrency(componentTaxable),
      taxAmount: roundCurrency(componentTaxable * number(row.gstRate) / 100)
    };
  });
  const taxAmount = roundCurrency(components.reduce((sum, row) => sum + row.taxAmount, 0));
  return {
    taxableValue,
    effectiveRate: rate,
    taxAmount,
    total: roundCurrency(gstInclusive ? enteredAmount : taxableValue + taxAmount),
    components
  };
}

export function resolveCustomerPrice(priceBooks, selection, effectiveDate) {
  if (!selection || typeof selection !== 'object') {
    throw new Error('A valid customer selection is required to resolve pricing.');
  }
  const keys = [
    'kitCategoryId',
    'systemConfigurationId',
    'systemType',
    'panelClassification',
    'phase',
    'batteryConfiguration',
    'structureConfigurationId',
    'supplyScope'
  ];
  const matches = (priceBooks || []).filter(book =>
    book.status === 'Active'
      && (!book.effectiveFrom || book.effectiveFrom <= effectiveDate)
      && (!book.effectiveTo || book.effectiveTo >= effectiveDate)
      && keys.every(key => !book[key] || String(book[key]) === String(selection[key] || '')));
  if (matches.length > 1) {
    throw new Error('More than one active customer price matches this configuration.');
  }
  const book = matches[0];
  if (!book) throw new Error('No active customer price is configured for this selection.');

  const capacity = number(selection.actualSolarCapacityKw);
  let amount;
  if (book.pricingMethod === 'Fixed Package Pricing') {
    amount = number(book.customerSellingPrice);
  } else if (book.pricingMethod === 'Per kWp Pricing') {
    amount = capacity * number(book.pricePerKw);
  } else if (book.pricingMethod === 'Capacity Slab Pricing') {
    const slab = (book.capacitySlabs || []).find(item =>
      capacity >= number(item.minimumKw) && capacity <= number(item.maximumKw));
    if (!slab) throw new Error('No customer price slab covers this solar capacity.');
    amount = capacity * number(slab.pricePerKw);
  } else {
    throw new Error('Choose a supported customer pricing method.');
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('The active customer price must be greater than zero.');
  }
  return { book, amount: roundCurrency(amount) };
}

export function resolveSolarPackagePrice(solarPackage, selection, effectiveDate) {
  if (!solarPackage || typeof solarPackage !== 'object') {
    throw new Error('Select an active solar package.');
  }
  if (!selection || typeof selection !== 'object') {
    throw new Error('A valid customer selection is required to resolve package pricing.');
  }
  if (solarPackage.status !== 'Active'
    || solarPackage.effectiveFrom && solarPackage.effectiveFrom > effectiveDate
    || solarPackage.effectiveTo && solarPackage.effectiveTo < effectiveDate) {
    throw new Error('The selected solar package is not currently effective.');
  }
  const keys = [
    'kitCategoryId',
    'systemConfigurationId',
    'systemType',
    'panelClassification',
    'phase',
    'batteryConfiguration',
    'structureConfigurationId',
    'supplyScope',
    'nominalCapacityKw',
    'actualSolarCapacityKw'
  ];
  if (keys.some(key => String(solarPackage[key] ?? '') !== String(selection[key] ?? ''))) {
    throw new Error('The solar package does not match the selected system configuration.');
  }
  const amount = number(solarPackage.customerSellingPrice);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('The solar package must have a customer selling price greater than zero.');
  }
  return { solarPackage, amount: roundCurrency(amount) };
}

export function calculateConfiguredSubsidy(schemes, selection, customerCategory, state, effectiveDate) {
  if (!selection || typeof selection !== 'object') {
    throw new Error('A valid customer selection is required to evaluate subsidy eligibility.');
  }
  const capacity = number(selection.actualSolarCapacityKw);
  if (!Number.isFinite(capacity) || capacity < 0) {
    if (!Array.isArray(schemes) || schemes.length === 0) return { scheme: null, amount: 0 };
    throw new Error('Actual solar capacity must be a non-negative number for subsidy calculation.');
  }
  const matches = (schemes || []).filter(scheme =>
    scheme.status === 'Active'
      && (!scheme.effectiveFrom || scheme.effectiveFrom <= effectiveDate)
      && (!scheme.effectiveTo || scheme.effectiveTo >= effectiveDate)
      && (!scheme.customerCategory || scheme.customerCategory === customerCategory)
      && (!scheme.systemType || scheme.systemType === selection.systemType)
      && (!scheme.panelClassification || scheme.panelClassification === selection.panelClassification)
      && (!scheme.state || scheme.state === state)
      && capacity >= number(scheme.minimumCapacityKw || 0)
      && (!scheme.maximumCapacityKw || capacity <= number(scheme.maximumCapacityKw)));
  if (matches.length > 1) throw new Error('More than one active subsidy scheme matches this customer.');
  const scheme = matches[0];
  if (!scheme) return { scheme: null, amount: 0 };
  const slab = (scheme.capacitySlabs || []).find(item =>
    capacity >= number(item.minimumKw) && capacity <= number(item.maximumKw));
  const amount = slab ? number(slab.amount) : number(scheme.subsidyAmount || 0);
  return {
    scheme,
    amount: Math.max(0, Math.min(amount, number(scheme.maximumSubsidy || amount)))
  };
}

export function resolveMaterialUnitPrice(material, quantity) {
  const defaultPrice = number(material?.customerUnitPrice || 0);
  const slabs = material?.customerPriceSlabs;
  let price = defaultPrice;
  if (material?.pricingBasis === 'inverter-capacity-kwh'
    || !Array.isArray(slabs) || !slabs.length) {
    return materialPricePerUnit(material, price);
  }
  const totalQuantity = number(quantity);
  const slab = slabs.find(item =>
    totalQuantity >= number(item.minimumQuantity)
      && totalQuantity <= number(item.maximumQuantity));
  if (slab) price = number(slab.unitPrice);
  return materialPricePerUnit(material, price);
}

export function resolveMaterialQuotationUnitPrice(material, included = false) {
  const rawPrice = material?.quotationUnitPrice;
  const explicitlyIncluded = included === true || material?.included === true;
  if (rawPrice === undefined || rawPrice === null || String(rawPrice).trim() === '') {
    if (explicitlyIncluded) return 0;
    throw new Error(`Enter a new-generator unit selling price for ${material?.description || 'this material'}.`);
  }
  const price = number(rawPrice);
  if (!Number.isFinite(price) || price < 0 || price === 0 && !explicitlyIncluded) {
    throw new Error(`The new-generator unit selling price for ${material?.description || 'this material'} must be greater than zero.`);
  }
  return roundCurrency(price);
}

function materialPricePerUnit(material, rate) {
  if (!Number.isFinite(rate) || rate <= 0) return rate;
  const basis = material?.pricingBasis || 'unit';
  if (basis === 'solar-capacity-kwp' || basis === 'inverter-capacity-kwh') {
    const field = basis === 'solar-capacity-kwp' ? 'capacityKwp' : 'capacityKwh';
    const unit = basis === 'solar-capacity-kwp' ? 'kWp' : 'kWh';
    const capacity = number(material?.[field]);
    if (!Number.isFinite(capacity) || capacity <= 0) {
      throw new Error(`Enter a positive ${unit} capacity for ${material?.description || 'this material'} before pricing it.`);
    }
    return roundCurrency(rate * capacity);
  }
  return rate;
}

export function calculateBomSellingPrice(bom) {
  if (!Array.isArray(bom) || !bom.length) {
    throw new Error('An automatic package price requires at least one BOM item.');
  }
  const total = bom.reduce((sum, item) => {
    const quantity = number(item.quantity);
    const unitPrice = number(item.customerUnitPrice ?? 0);
    if (!Number.isFinite(quantity) || quantity < 0) {
      throw new Error(`Automatic package pricing requires a numeric quantity for ${item.description || 'every BOM item'}.`);
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error(`Enter a positive selling price for ${item.description || 'every BOM item'} before using automatic package pricing.`);
    }
    return sum + quantity * unitPrice;
  }, 0);
  if (total <= 0) throw new Error('Automatic package pricing must total more than zero.');
  return roundCurrency(total);
}

const DECIMAL_SCALE = 1000000n;
const CENTS_IN_SCALED = 10000n;

function scaledDecimal(value, label) {
  const text = String(value ?? '').trim();
  const match = /^([+-]?)(\d*)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(text);
  if (!match || (!match[2] && !match[3])) {
    throw new Error(`${label} must be a valid number.`);
  }
  const sign = match[1] === '-' ? -1n : 1n;
  const digits = BigInt(`${match[2] || '0'}${match[3] || ''}`);
  const decimalPlaces = (match[3] || '').length - Number(match[4] || 0);
  if (digits.toString().length > 30 || decimalPlaces < -18 || decimalPlaces > 18) {
    throw new Error(`${label} is outside the supported numeric range.`);
  }
  if (decimalPlaces <= 6) {
    return sign * digits * (10n ** BigInt(6 - decimalPlaces));
  }
  const divisor = 10n ** BigInt(decimalPlaces - 6);
  return sign * ((digits + divisor / 2n) / divisor);
}

function divideRounded(numerator, denominator) {
  if (denominator === 0n) throw new Error('A calculation divisor must be non-zero.');
  const negative = (numerator < 0n) !== (denominator < 0n);
  const absoluteNumerator = numerator < 0n ? -numerator : numerator;
  const absoluteDenominator = denominator < 0n ? -denominator : denominator;
  const quotient = (absoluteNumerator + absoluteDenominator / 2n) / absoluteDenominator;
  return negative ? -quotient : quotient;
}

function roundScaledCurrency(value) {
  const negative = value < 0n;
  const absoluteValue = negative ? -value : value;
  const rounded = ((absoluteValue + CENTS_IN_SCALED / 2n) / CENTS_IN_SCALED) * CENTS_IN_SCALED;
  return negative ? -rounded : rounded;
}

function currencyNumber(value) {
  return Number(roundScaledCurrency(value)) / Number(DECIMAL_SCALE);
}

function multiplyScaled(left, right) {
  return divideRounded(left * right, DECIMAL_SCALE);
}

export function calculateQuotationPricing(configuration) {
  if (!configuration || typeof configuration !== 'object') {
    throw new Error('A pricing configuration is required.');
  }
  const lines = configuration.lines || [];
  const additionalCosts = configuration.additionalCosts || [];
  if (!Array.isArray(lines) || !Array.isArray(additionalCosts)) {
    throw new Error('Pricing lines and additional costs must be lists.');
  }
  const money = (value, label) => {
    const result = scaledDecimal(value, label);
    if (result < 0n) throw new Error(`${label} cannot be negative.`);
    return result;
  };
  let totalCost = 0n;
  let materialSelling = 0n;
  for (const [index, line] of lines.entries()) {
    const label = line.description || `Line ${index + 1}`;
    const quantity = money(line.quantity, `${label} quantity`);
    const unitCost = money(line.unitCost ?? 0, `${label} unit cost`);
    const unitSellingPrice = money(line.unitSellingPrice ?? 0, `${label} unit selling price`);
    totalCost += multiplyScaled(quantity, unitCost);
    if (line.included !== true) {
      if (unitSellingPrice === 0n && configuration.pricingMethod === 'material-selling-prices') {
        throw new Error(`Enter a unit selling price for ${label}, or mark the item as included.`);
      }
      materialSelling += multiplyScaled(quantity, unitSellingPrice);
    }
  }
  let optionSelling = 0n;
  for (const [index, item] of additionalCosts.entries()) {
    const label = item.description || `Additional cost ${index + 1}`;
    totalCost += money(item.cost ?? 0, `${label} cost`);
    optionSelling += money(item.sellingPrice ?? 0, `${label} selling price`);
  }

  const method = configuration.pricingMethod;
  let grossSellingPrice;
  if (method === 'material-selling-prices') {
    grossSellingPrice = materialSelling + optionSelling;
  } else if (method === 'cost-plus-markup') {
    const markup = money(configuration.markupPercent ?? 0, 'Markup percentage');
    grossSellingPrice = divideRounded(totalCost * (100n * DECIMAL_SCALE + markup), 100n * DECIMAL_SCALE);
  } else if (method === 'target-gross-margin') {
    const margin = money(configuration.marginPercent ?? 0, 'Target margin percentage');
    if (margin >= 100n * DECIMAL_SCALE) {
      throw new Error('Target margin must be less than 100%.');
    }
    grossSellingPrice = margin === 0n
      ? totalCost
      : divideRounded(totalCost * 100n * DECIMAL_SCALE, 100n * DECIMAL_SCALE - margin);
  } else if (method === 'fixed-package-price') {
    grossSellingPrice = money(configuration.fixedPrice, 'Fixed package price') + optionSelling;
    if (grossSellingPrice === 0n) throw new Error('Fixed package price must be greater than zero.');
  } else if (method === 'per-kw') {
    const capacity = money(configuration.capacityKw, 'Pricing capacity');
    const rate = money(configuration.ratePerKw, 'Price per kW');
    if (capacity === 0n) throw new Error('Pricing capacity must be greater than zero.');
    if (rate === 0n) throw new Error('Price per kW must be greater than zero.');
    grossSellingPrice = multiplyScaled(capacity, rate) + optionSelling;
  } else {
    throw new Error('Choose a supported quotation pricing method.');
  }
  grossSellingPrice = roundScaledCurrency(grossSellingPrice);
  const discount = money(configuration.discount ?? 0, 'Discount');
  if (discount > grossSellingPrice) throw new Error('Discount cannot exceed the gross selling price.');
  const netSellingPrice = grossSellingPrice - discount;
  if (netSellingPrice < totalCost && configuration.allowBelowCost !== true) {
    throw new Error('Below-cost pricing requires an authorized exception.');
  }
  const taxRate = money(configuration.taxRate ?? 0, 'Tax rate');
  if (taxRate > 100n * DECIMAL_SCALE) throw new Error('Tax rate cannot exceed 100%.');
  const tax = roundScaledCurrency(divideRounded(netSellingPrice * taxRate, 100n * DECIMAL_SCALE));
  const payable = netSellingPrice + tax;
  const subsidy = money(configuration.subsidyEstimate ?? 0, 'Subsidy estimate');
  const profit = netSellingPrice - totalCost;
  const milestones = configuration.paymentMilestones || [];
  if (!Array.isArray(milestones)) throw new Error('Payment milestones must be a list.');
  if (milestones.length) validateMilestones(milestones);
  let allocated = 0n;
  const paymentPlan = milestones.map((milestone, index) => {
    const amount = index === milestones.length - 1
      ? payable - allocated
      : roundScaledCurrency(divideRounded(
        multiplyScaled(payable, scaledDecimal(milestone.percent, 'Milestone percentage')),
        100n
      ));
    allocated += amount;
    return { name: String(milestone.name).trim(), percent: number(milestone.percent), amount: currencyNumber(amount) };
  });
  return {
    totalCost: currencyNumber(totalCost),
    grossSellingPrice: currencyNumber(grossSellingPrice),
    discount: currencyNumber(discount),
    netSellingPrice: currencyNumber(netSellingPrice),
    grossProfit: currencyNumber(profit),
    grossMarginPercent: netSellingPrice > 0n
      ? Number(divideRounded(profit * 100n * DECIMAL_SCALE, netSellingPrice)) / Number(DECIMAL_SCALE)
      : null,
    tax: currencyNumber(tax),
    taxRate: Number(taxRate) / Number(DECIMAL_SCALE),
    payable: currencyNumber(payable),
    subsidyEstimate: currencyNumber(subsidy),
    estimatedEffectiveCustomerCost: currencyNumber(payable - subsidy),
    paymentPlan
  };
}

export function buildConfiguredBom(template, system, materials, structure, userQuantities = {}) {
  if (!system || typeof system !== 'object') {
    throw new Error('A valid system configuration is required to build the BOM.');
  }
  if (!template || template.status !== 'Active') {
    throw new Error('No active Bill of Materials template matches this configuration.');
  }
  if (!Array.isArray(materials)) {
    throw new Error('A valid material master is required to build the BOM.');
  }
  const materialMap = new Map(materials.map(item => [item.id, item]));
  const bom = (template.items || []).filter(item =>
    item.displayInQuotation !== false
      && (item.systemCompatibility === 'Both'
        || !item.systemCompatibility
        || item.systemCompatibility === system.systemType)
      && (!item.structureConfigurationId || item.structureConfigurationId === structure?.id)
  ).map(item => {
    const material = materialMap.get(item.materialId);
    if (!material || material.status !== 'Active') {
      if (item.mandatory !== false) throw new Error('A mandatory BOM material is missing or inactive.');
      return null;
    }
    const hasMountingPrice = number(material.customerUnitPrice) > 0
      || (Array.isArray(material.customerPriceSlabs)
        && material.customerPriceSlabs.some(slab => number(slab.unitPrice) > 0));
    if (material.pricingBasis === 'mounting-height-pair' && hasMountingPrice) {
      const sameHeightUnit = String(material.heightUnit || '').trim().toLowerCase()
        === String(structure?.heightUnit || '').trim().toLowerCase();
      const sameNorthHeight = Number.isFinite(number(material.northHeight))
        && number(material.northHeight) === number(structure?.northHeight);
      const sameSouthHeight = Number.isFinite(number(material.southHeight))
        && number(material.southHeight) === number(structure?.southHeight);
      if (!sameHeightUnit || !sameNorthHeight || !sameSouthHeight) {
        throw new Error(`The mounting structure price for ${material.description} does not match the selected north and south heights.`);
      }
    }
    if (material.pricingBasis === 'cable-length-m'
      && !['m', 'meter', 'meters'].includes(String(item.uom || material.uom || '').trim().toLowerCase())) {
      throw new Error(`Use a meter-based BOM quantity for ${material.description}.`);
    }
    if (material.pricingBasis === 'earthing-node'
      && !['no', 'nos', 'node', 'nodes', 'pc', 'pcs', 'piece', 'pieces', 'unit', 'units']
        .includes(String(item.uom || material.uom || '').trim().toLowerCase().replace(/\./g, ''))) {
      throw new Error(`Use a count-based BOM quantity for ${material.description}.`);
    }
    let quantity;
    const hasQuantityOverride = item.quantityMode !== 'Design'
      && Object.prototype.hasOwnProperty.call(userQuantities, item.id)
      && String(userQuantities[item.id]).trim() !== '';
    if (hasQuantityOverride) {
      quantity = number(userQuantities[item.id]);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        if (item.mandatory !== false) throw new Error(`Enter a positive quantity for ${material.description}.`);
        return null;
      }
    } else if (item.quantityMode === 'Formula') {
      if (item.formula === 'Panel Quantity') quantity = number(system.panelQuantity);
      else if (item.formula === 'Actual Solar Capacity') quantity = number(system.actualSolarCapacityKw);
      else if (item.formula === 'Inverter Quantity') quantity = number(system.inverterQuantity);
      else if (item.formula === 'Battery Quantity') quantity = number(system.batteryQuantity);
      else throw new Error(`Unsupported BOM quantity formula for ${material.description}.`);
    } else if (item.quantityMode === 'User Input') {
      quantity = number(userQuantities[item.id]);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        if (item.mandatory !== false) throw new Error(`Enter a positive quantity for ${material.description}.`);
        return null;
      }
    } else if (item.quantityMode === 'Design') {
      quantity = 'As per Design';
    } else {
      quantity = item.quantity;
    }
    if (item.mandatory !== false && (!quantity || number(quantity) <= 0 && typeof quantity === 'number')) {
      throw new Error(`A valid quantity is required for ${material.description}.`);
    }
    return {
      materialId: material.id,
      description: item.description || material.description,
      make: item.make || material.make || '',
      capacity: item.capacity || material.capacity || '',
      quantity,
      uom: item.uom || material.uom || '',
      productWarranty: material.productWarranty || '',
      performanceWarranty: material.performanceWarranty || '',
      customerUnitPrice: number(material.customerUnitPrice || 0),
      displayOrder: number(item.displayOrder || 0)
    };
  }).filter(Boolean).sort((a, b) => number(a.displayOrder) - number(b.displayOrder));
  const quantitiesByMaterial = new Map();
  for (const item of bom) {
    const quantity = number(item.quantity);
    if (Number.isFinite(quantity)) {
      quantitiesByMaterial.set(item.materialId, (quantitiesByMaterial.get(item.materialId) || 0) + quantity);
    }
  }
  return bom.map(item => ({
    ...item,
    customerUnitPrice: resolveMaterialUnitPrice(
      materialMap.get(item.materialId),
      quantitiesByMaterial.get(item.materialId) ?? item.quantity
    )
  }));
}

export function buildInventoryBom(template, system, products, userQuantities = {}) {
  if (!system || typeof system !== 'object') {
    throw new Error('A valid system configuration is required to build the BOM.');
  }
  if (!template || template.status !== 'Active') {
    throw new Error('Select an active BOM template.');
  }
  if (!Array.isArray(products)) {
    throw new Error('A valid inventory product list is required to build the BOM.');
  }
  if (!Array.isArray(template.items) || !template.items.length) {
    throw new Error('The selected BOM template has no inventory products.');
  }

  const productMap = new Map(products.map(product => [product.id, product]));
  const ids = new Set();
  return template.items
    .filter(item => item.displayInQuotation !== false)
    .map(item => {
      if (!item.id || !item.productId || ids.has(item.id)) {
        throw new Error('Each BOM row needs a unique row ID and an inventory product.');
      }
      ids.add(item.id);

      const product = productMap.get(item.productId);
      if (!product || product.status && product.status !== 'Active') {
        if (item.mandatory === false) return null;
        throw new Error(`An inventory product is missing or inactive for BOM row ${item.id}.`);
      }

      let quantity;
      const hasQuantityOverride = Object.prototype.hasOwnProperty.call(userQuantities, item.id)
        && String(userQuantities[item.id]).trim() !== '';
      if (hasQuantityOverride) {
        quantity = Number(userQuantities[item.id]);
      } else if (item.quantityMode === 'Formula') {
        if (item.formula === 'Panel Quantity') {
          const panelCapacityKw = Number(product.panelCapacityWp) / 1000;
          quantity = panelCapacityKw > 0
            ? Math.ceil(Number(system.actualSolarCapacityKw) / panelCapacityKw)
            : Number(system.panelQuantity);
        } else if (item.formula === 'Actual Solar Capacity') {
          quantity = Number(system.actualSolarCapacityKw);
        } else if (item.formula === 'Inverter Quantity') {
          quantity = Number(system.inverterQuantity);
        } else if (item.formula === 'Battery Quantity') {
          quantity = Number(system.batteryQuantity);
        } else {
          throw new Error(`Choose a supported quantity formula for ${product.name}.`);
        }
      } else if (item.quantityMode === 'Fixed') {
        quantity = Number(item.quantity);
      } else {
        throw new Error(`Choose a supported quantity method for ${product.name}.`);
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        if (item.mandatory === false) return null;
        throw new Error(`Enter a positive quantity for ${product.name}.`);
      }
      validateBomQuantity(quantity, product.unit || 'unit');
      return {
        id: item.id,
        source: item,
        productId: product.id,
        materialId: product.id,
        description: product.name,
        make: product.brand || '',
        quantity,
        uom: product.unit || 'unit',
        unitRate: Number(product.unitRate || 0),
        included: item.included === true,
        displayOrder: Number(item.displayOrder || 0),
        product
      };
    })
    .filter(Boolean)
    .sort((left, right) => left.displayOrder - right.displayOrder);
}
