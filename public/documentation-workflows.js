export const DOCUMENT_CATEGORIES = ['Customer', 'Commercial', 'Technical', 'Authority', 'Installation', 'Handover'];
export const DOCUMENT_SOURCES = ['UPLOAD', 'GENERATED', 'AUTHORITY'];
export const DOCUMENT_SENSITIVITY = ['NORMAL', 'RESTRICTED'];
export const WORKFLOW_LIFECYCLES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
export const RULE_REQUIREMENTS = ['REQUIRED', 'OPTIONAL', 'CONDITIONAL'];
export const RULE_OPERATORS = ['equals', 'in', 'range', 'isKnown'];
export const RULE_ASSIGNED_ROLES = ['business_owner', 'sales_executive', 'documentation_executive', 'project_executive'];
export const RULE_STAGES = [
  'Material Procurement', 'Material Dispatch', 'Structure Installation', 'Module Installation',
  'Inverter & Wiring', 'Testing & Commissioning', 'DISCOM Inspection',
  'Net Meter Installation', 'Commissioning', 'Subsidy Disbursement', 'Handover'
];
export const WHITELISTED_PROJECT_FIELDS = [
  'state', 'discomId', 'customerCategory', 'systemType', 'schemeCode', 'capacityKw'
];

export function normalizeWorkflowLifecycle(value) {
  return String(value || 'DRAFT').toUpperCase();
}

export function validateDocumentType(type, existingCodeTypes = []) {
  const code = String(type.code || '').trim().toUpperCase();
  const name = String(type.name || '').trim();
  if (!code || !name) throw new Error('Document code and name are required.');
  if (!/^[A-Z0-9][A-Z0-9_-]*$/.test(code)) throw new Error('Use only letters, numbers, underscores and hyphens in the document code.');
  if (DOCUMENT_CATEGORIES.indexOf(type.category) < 0) throw new Error('Select a valid document category.');
  if (DOCUMENT_SOURCES.indexOf(type.source) < 0) throw new Error('Select a valid document source.');
  if (DOCUMENT_SENSITIVITY.indexOf(type.sensitivity) < 0) throw new Error('Select a valid sensitivity.');
  if (!Array.isArray(type.allowedMimeTypes) || type.allowedMimeTypes.length === 0) throw new Error('Allow at least one MIME type.');
  if (!Number.isFinite(Number(type.maxBytes)) || Number(type.maxBytes) <= 0) throw new Error('Maximum file size must be greater than zero.');
  if (existingCodeTypes.some(item => item.id !== type.id && String(item.code || '').trim().toUpperCase() === code)) {
    throw new Error(`Document code ${code} already exists.`);
  }
  return { ...type, code, name };
}

export function validateWorkflowTemplate(template, templates = []) {
  const name = String(template.name || '').trim();
  if (!name) throw new Error('Workflow template name is required.');
  if (!Number.isFinite(Number(template.version)) || Number(template.version) < 1) throw new Error('Workflow version must be a positive integer.');
  if (!Number.isFinite(Number(template.priority)) || Number(template.priority) < 0) throw new Error('Workflow priority must be zero or greater.');
  const min = template.minCapacityKw === '' || template.minCapacityKw == null ? null : Number(template.minCapacityKw);
  const max = template.maxCapacityKw === '' || template.maxCapacityKw == null ? null : Number(template.maxCapacityKw);
  if (min != null && (!Number.isFinite(min) || min < 0)) throw new Error('Minimum capacity must be zero or greater.');
  if (max != null && (!Number.isFinite(max) || max < 0)) throw new Error('Maximum capacity must be zero or greater.');
  if (min != null && max != null && min > max) throw new Error('Minimum capacity cannot exceed maximum capacity.');
  if (template.effectiveFrom && template.effectiveTo && template.effectiveTo < template.effectiveFrom) {
    throw new Error('Effective-to date cannot be before effective-from date.');
  }
  if (template.lifecycle === 'PUBLISHED') {
    const overlap = templates.find(item =>
      item.id !== template.id
      && normalizeWorkflowLifecycle(item.lifecycle) === 'PUBLISHED'
      && item.discomId === template.discomId
      && item.customerCategory === template.customerCategory
      && item.systemType === template.systemType
      && item.schemeCode === template.schemeCode
      && rangesOverlap(min, max, item.minCapacityKw, item.maxCapacityKw)
    );
    if (overlap) throw new Error(`Capacity range overlaps published template "${overlap.name}".`);
  }
  return { ...template, name, version: Number(template.version), priority: Number(template.priority), minCapacityKw: min, maxCapacityKw: max };
}

function rangesOverlap(aMin, aMax, bMin, bMax) {
  const amin = aMin == null ? 0 : Number(aMin);
  const amax = aMax == null ? Number.POSITIVE_INFINITY : Number(aMax);
  const bmin = bMin == null ? 0 : Number(bMin);
  const bmax = bMax == null ? Number.POSITIVE_INFINITY : Number(bMax);
  return amin <= bmax && bmin <= amax;
}

export function validateWorkflowRule(rule) {
  if (!RULE_STAGES.includes(rule.stageCode)) throw new Error('Select a valid checklist stage.');
  if (!RULE_REQUIREMENTS.includes(rule.requirement)) throw new Error('Select a valid requirement.');
  if (!RULE_ASSIGNED_ROLES.includes(rule.assignedRole)) throw new Error('Select a valid assigned role.');
  if (!Number.isInteger(Number(rule.dueOffsetDays))) throw new Error('Due offset must be a whole number.');
  if (!Number.isInteger(Number(rule.sortOrder)) || Number(rule.sortOrder) < 0) throw new Error('Sort order must be zero or greater.');
  const condition = rule.condition || {};
  if (condition.field && !WHITELISTED_PROJECT_FIELDS.includes(condition.field)) throw new Error('Unknown project condition field.');
  if (condition.operator && !RULE_OPERATORS.includes(condition.operator)) throw new Error('Unknown condition operator.');
  if (condition.operator === 'range' && (!Array.isArray(condition.value) || condition.value.length !== 2)) {
    throw new Error('Range conditions require minimum and maximum values.');
  }
  return { ...rule, dueOffsetDays: Number(rule.dueOffsetDays), sortOrder: Number(rule.sortOrder) };
}

export function evaluateRuleCondition(rule, attributes) {
  const condition = rule.condition;
  if (!condition || !condition.field) return { matches: true, reason: 'No condition; rule is unconditional.' };
  if (!WHITELISTED_PROJECT_FIELDS.includes(condition.field)) {
    return { matches: null, reason: `Unknown project field "${condition.field}" requires configuration.` };
  }
  const value = attributes[condition.field];
  if (condition.operator === 'isKnown') {
    if (value == null || value === '') return { matches: null, reason: `${condition.field} is unknown; needs configuration.` };
    return { matches: true, reason: `${condition.field} is known.` };
  }
  if (value == null || value === '') return { matches: null, reason: `${condition.field} is unknown; needs configuration.` };
  if (condition.operator === 'equals') {
    const matches = String(value) === String(condition.value);
    return { matches, reason: `${condition.field} ${matches ? 'equals' : 'does not equal'} ${condition.value}.` };
  }
  if (condition.operator === 'in') {
    const values = Array.isArray(condition.value) ? condition.value : [];
    const matches = values.map(String).includes(String(value));
    return { matches, reason: `${condition.field} ${matches ? 'is' : 'is not'} in [${values.join(',')}].` };
  }
  if (condition.operator === 'range') {
    const [minimum, maximum] = condition.value.map(Number);
    const matches = Number(value) >= minimum && Number(value) <= maximum;
    return { matches, reason: `${condition.field} ${matches ? 'is within' : 'is outside'} ${minimum}-${maximum}.` };
  }
  return { matches: null, reason: `Unsupported operator; needs configuration.` };
}

export function resolveWorkflowTemplate(templates, attributes = {}, today = new Date().toISOString().slice(0, 10)) {
  const published = templates.filter(template =>
    normalizeWorkflowLifecycle(template.lifecycle) === 'PUBLISHED'
    && (!template.effectiveFrom || template.effectiveFrom <= today)
    && (!template.effectiveTo || template.effectiveTo >= today)
  );
  if (published.length === 0) return { status: 'NEEDS_CONFIGURATION', template: null, reason: 'No eligible published workflow template.' };
  const eligible = published.filter(template => {
    const exactMatches = [
      ['discomId', template.discomId],
      ['customerCategory', template.customerCategory],
      ['systemType', template.systemType],
      ['schemeCode', template.schemeCode]
    ].filter(([, value]) => value != null && value !== '');
    for (const [field, value] of exactMatches) {
      if (attributes[field] == null || attributes[field] === '') return false;
      if (String(attributes[field]) !== String(value)) return false;
    }
    if (template.minCapacityKw != null && (attributes.capacityKw == null || attributes.capacityKw === '')) return false;
    if (template.minCapacityKw != null && Number(attributes.capacityKw) < Number(template.minCapacityKw)) return false;
    if (template.maxCapacityKw != null && (attributes.capacityKw == null || attributes.capacityKw === '')) return false;
    if (template.maxCapacityKw != null && Number(attributes.capacityKw) > Number(template.maxCapacityKw)) return false;
    return true;
  });
  if (eligible.length === 0) {
    const defaultTemplate = published.filter(template => template.isTenantDefault === true);
    if (defaultTemplate.length === 1) {
      return { status: 'RESOLVED_DEFAULT', template: defaultTemplate[0], reason: 'Explicit tenant default used because no other eligible template matched.' };
    }
    if (defaultTemplate.length > 1) return { status: 'NEEDS_CONFIGURATION', template: null, reason: 'Multiple explicitly configured tenant defaults are ambiguous.' };
    return { status: 'NEEDS_CONFIGURATION', template: null, reason: 'No template matches the project attributes; no cross-state fallback was applied.' };
  }
  const maxPriority = Math.max(...eligible.map(template => Number(template.priority || 0)));
  const priorityMatches = eligible.filter(template => Number(template.priority || 0) === maxPriority);
  const specificity = template => ['discomId', 'customerCategory', 'systemType', 'schemeCode', 'minCapacityKw', 'maxCapacityKw']
    .filter(field => template[field] != null && template[field] !== '').length;
  const maxSpecificity = Math.max(...priorityMatches.map(specificity));
  const best = priorityMatches.filter(template => specificity(template) === maxSpecificity);
  if (best.length > 1) {
    return { status: 'NEEDS_CONFIGURATION', template: null, reason: `Ambiguous equal-priority templates: ${best.map(template => template.name).join(', ')}.` };
  }
  return { status: 'RESOLVED', template: best[0], reason: `Matched by explicit priority ${maxPriority} and specificity ${maxSpecificity}.` };
}
