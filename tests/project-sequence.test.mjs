import assert from 'node:assert/strict';
import test from 'node:test';
import { formatProjectId, nextProjectSequence } from '../public/project-sequence.js';

test('allocates the next project number after sequence IDs and older project IDs', () => {
  assert.equal(nextProjectSequence([{ id: 'P-002' }, { id: 'legacy-id' }]), 3);
  assert.equal(nextProjectSequence([{ id: 'legacy-a' }, { id: 'legacy-b' }]), 3);
  assert.equal(nextProjectSequence([{ id: 'P-007', sequence: 9 }]), 10);
});

test('formats readable, zero-padded project sequence IDs', () => {
  assert.equal(formatProjectId(1), 'P-001');
  assert.equal(formatProjectId(1000), 'P-1000');
  assert.throws(() => formatProjectId(0), /positive whole number/);
});
