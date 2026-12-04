import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGenerationJob,
  renderDocumentTemplate,
  validateDocumentTemplate
} from '../public/document-generation.js';

const type = { code: 'INSTALLATION_REPORT', source: 'GENERATED' };
const template = {
  id: 'template-v1',
  versionNo: 1,
  templateMarkup: '<h1>Installation report</h1><p>{{customer.name}}</p><p>{{project.capacity_kw}}</p>',
  fieldSchema: [
    { path: 'customer.name', requirement: 'REQUIRED' },
    { path: 'project.capacity_kw', requirement: 'REQUIRED' }
  ]
};

test('only allowlisted internal document types and safe markup validate', () => {
  assert.equal(validateDocumentTemplate(template, type).versionNo, 1);
  assert.throws(() => validateDocumentTemplate(template, {
    code: 'AUTHORITY_PORTAL_ACKNOWLEDGEMENT',
    source: 'AUTHORITY'
  }), /GENERATED/);
  assert.throws(() => validateDocumentTemplate({
    ...template,
    templateMarkup: '<img src="https://example.test/track">'
  }, type), /unsafe|not allowed/i);
});

test('renders only allowlisted fields and escapes user supplied values', () => {
  const output = renderDocumentTemplate(template, {
    customer: { name: '<img src=x>' },
    project: { capacity_kw: 3 }
  });
  assert.match(output, /&lt;img src=x&gt;/);
  assert.match(output, /<p>3<\/p>/);
  assert.throws(() => renderDocumentTemplate(template, {
    customer: { name: 'Customer' },
    project: {}
  }), error => error.missingFields?.includes('project.capacity_kw'));
});

test('generation jobs are idempotent for the same item, template and snapshot', async () => {
  const args = {
    itemId: 'item-1',
    template,
    inputSnapshot: { customer: { name: 'Customer' } },
    requestedBy: 'user-1'
  };
  const first = await createGenerationJob(args);
  const duplicate = await createGenerationJob({
    ...args,
    existingJobs: [first]
  });
  assert.equal(duplicate.id, first.id);
  const changed = await createGenerationJob({
    ...args,
    inputSnapshot: { customer: { name: 'Another customer' } },
    existingJobs: [first]
  });
  assert.notEqual(changed.id, first.id);
});
