export const TEMPLATE_FIELD_PATHS = Object.freeze([
  'customer.name', 'customer.address', 'customer.phone',
  'project.reference', 'project.system_type', 'project.capacity_kw', 'project.site_address',
  'electricity.consumer_number', 'electricity.discom',
  'quote.accepted_version', 'quote.amount', 'invoice.reference',
  'installer.legal_name', 'installer.address',
  'equipment.panel_brand', 'equipment.panel_model', 'equipment.panel_serial',
  'equipment.inverter_brand', 'equipment.inverter_model', 'equipment.inverter_serial',
  'installation.start_date', 'installation.commissioned_date',
  'warranty.terms'
]);

export const GENERATABLE_DOCUMENT_CODES = Object.freeze([
  'INSTALLER_AGREEMENT', 'AUTHORIZATION_LETTER', 'INSTALLATION_REPORT',
  'EQUIPMENT_SERIAL_SHEET', 'HANDOVER_ACKNOWLEDGEMENT',
  'INSTALLER_WARRANTY', 'PROJECT_COMPLETION_SUMMARY'
]);

export function escapeTemplateText(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function resolvePath(context, path) {
  if (!TEMPLATE_FIELD_PATHS.includes(path)) throw new Error(`Unknown template field "${path}".`);
  return path.split('.').reduce((value, key) => value == null ? undefined : value[key], context);
}

function safeMarkup(source) {
  const markup = String(source || '');
  if (/<\s*(script|iframe|object|embed|form|input|button|link|meta)\b/i.test(markup)
    || /\bon[a-z]+\s*=/i.test(markup)
    || /\b(?:src|href)\s*=\s*["']?\s*(?:https?:|\/\/|javascript:|data:)/i.test(markup)
    || /url\s*\(\s*["']?\s*(?:https?:|\/\/|data:)/i.test(markup)) {
    throw new Error('Template contains unsafe active content or external references.');
  }
  const tags = markup.match(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi) || [];
  const allowedTags = new Set(['p', 'div', 'span', 'strong', 'em', 'b', 'i', 'u', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br', 'hr']);
  for (const tag of tags) {
    const name = tag.match(/<\/?([a-z][a-z0-9]*)/i)?.[1]?.toLowerCase();
    if (!allowedTags.has(name)) throw new Error(`Template tag "${name}" is not allowed.`);
    const attrs = tag.replace(/^<\/?[a-z][a-z0-9]*/i, '').replace(/\/?>$/, '').trim();
    if (attrs && !/^class\s*=\s*["'][a-zA-Z0-9 _-]*["']$/.test(attrs)) {
      throw new Error('Only simple class attributes are allowed in templates.');
    }
  }
  return markup;
}

export function validateDocumentTemplate(template, documentType) {
  if (!documentType || documentType.source !== 'GENERATED') {
    throw new Error('Only installer-owned GENERATED document types can have templates.');
  }
  if (!GENERATABLE_DOCUMENT_CODES.includes(documentType.code)) {
    throw new Error('This document type is not approved for internal generation.');
  }
  const version = Number(template.versionNo);
  if (!Number.isInteger(version) || version < 1) throw new Error('Template version must be a positive integer.');
  const schema = Array.isArray(template.fieldSchema) ? template.fieldSchema : [];
  const seen = new Set();
  for (const field of schema) {
    if (!TEMPLATE_FIELD_PATHS.includes(field.path)) throw new Error(`Unknown template field "${field.path}".`);
    if (seen.has(field.path)) throw new Error(`Duplicate field mapping "${field.path}".`);
    seen.add(field.path);
    if (!['REQUIRED', 'OPTIONAL'].includes(field.requirement)) throw new Error('Field requirement must be REQUIRED or OPTIONAL.');
  }
  safeMarkup(template.templateMarkup);
  return { ...template, versionNo: version, fieldSchema: schema };
}

export function validateTemplateFields(template, inputSnapshot) {
  const missingFields = [];
  for (const field of template.fieldSchema || []) {
    const value = resolvePath(inputSnapshot, field.path);
    if (field.requirement === 'REQUIRED' && (value == null || value === '')) missingFields.push(field.path);
  }
  return missingFields;
}

export function renderDocumentTemplate(template, inputSnapshot) {
  const safe = safeMarkup(template.templateMarkup);
  const missingFields = validateTemplateFields(template, inputSnapshot);
  if (missingFields.length) {
    const error = new Error(`Missing required fields: ${missingFields.join(', ')}.`);
    error.missingFields = missingFields;
    throw error;
  }
  const equipment = Array.isArray(inputSnapshot.equipment?.items) ? inputSnapshot.equipment.items : [];
  let html = safe.replace(/\{\{#each equipment\}\}([\s\S]*?)\{\{\/each\}\}/g, (_match, rowTemplate) =>
    equipment.map(item => rowTemplate.replace(/\{\{equipment\.(brand|model|serial|category)\}\}/g, (_token, key) =>
      escapeTemplateText(item[key]))).join('')
  );
  html = html.replace(/\{\{\s*([a-z][a-z0-9_.]*)\s*\}\}/g, (_token, path) =>
    escapeTemplateText(resolvePath(inputSnapshot, path)));
  if (/\{\{[^}]*\}\}/.test(html)) throw new Error('Template contains an unsupported placeholder.');
  return html;
}

export async function createGenerationJob({ itemId, template, inputSnapshot, requestedBy, existingJobs = [] }) {
  if (!itemId || !requestedBy) throw new Error('Checklist item and requesting user are required.');
  const input = JSON.stringify(inputSnapshot);
  const inputHash = await hashText(input);
  const existing = existingJobs.find(job =>
    job.itemId === itemId && job.templateVersionId === template.id && job.inputHash === inputHash
    && ['QUEUED', 'RUNNING', 'SUCCEEDED'].includes(job.status)
  );
  if (existing) return existing;
  return {
    id: `GJ-${crypto.randomUUID()}`,
    itemId,
    templateVersionId: template.id,
    inputSnapshot,
    inputHash,
    status: 'QUEUED',
    outputVersionId: null,
    errors: [],
    requestedBy,
    createdAt: new Date().toISOString()
  };
}

export async function hashText(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value)));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
