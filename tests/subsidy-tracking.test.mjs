import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveSubsidyStatus,
  reverseSubsidyReceipt,
  summarizeSubsidyClaim,
  validateSubsidyClaim,
  validateSubsidyReceipt
} from '../public/subsidy-tracking.js';

const claim = {
  id: 'claim-1', tenantId: 'tenant-1', projectId: 'project-1',
  schemeCode: 'PM_SURYA_GHAR', eligibilityStatus: 'ELIGIBLE',
  eligibilityBasis: 'Manual review', eligibilitySource: 'Government notice',
  eligibilityVerifiedAt: '2026-02-01', verifiedBy: 'user-1',
  expectedAmount: 78000, approvedAmount: 75000, status: 'APPROVED', evidenceVersionId: 'approval-1'
};

test('claims require dated sourced eligibility and explicit approved amount', () => {
  assert.throws(() => validateSubsidyClaim({ ...claim, eligibilityBasis: '' }), /basis, source/);
  assert.throws(() => validateSubsidyClaim({
    ...claim, status: 'APPROVED', approvedAmount: null
  }), /externally confirmed/);
  assert.equal(validateSubsidyClaim(claim).currency, 'INR');
});

test('partial receipts, duplicates, overpayment review and reversals remain separate from invoices', () => {
  const first = {
    id: 'receipt-1', tenantId: 'tenant-1', projectId: 'project-1',
    claimId: claim.id, amount: 50000, receivedDate: '2026-02-15',
    evidenceVersionId: 'evidence-1', idempotencyKey: 'receipt-one'
  };
  const valid = validateSubsidyReceipt(first, [], {
    claim,
    evidenceBelongsToProject: () => true,
    now: new Date('2026-03-01')
  });
  const summary = summarizeSubsidyClaim(claim, [valid]);
  assert.equal(summary.outstandingAmount, 25000);
  assert.equal(deriveSubsidyStatus(claim, [valid]), 'PARTIALLY_CREDITED');
  const duplicate = validateSubsidyReceipt({ ...first, id: 'retry' }, [valid], {
    claim, evidenceBelongsToProject: () => true, now: new Date('2026-03-01')
  });
  assert.equal(duplicate.id, valid.id);
  const overpaid = validateSubsidyReceipt({ ...first, id: 'receipt-2', amount: 30000, idempotencyKey: 'receipt-two' }, [valid], {
    claim, evidenceBelongsToProject: () => true, now: new Date('2026-03-01')
  });
  assert.equal(overpaid.requiresReview, true);
  const reversal = reverseSubsidyReceipt(valid, { reason: 'Bank transfer reversed', reversedBy: 'user-1' });
  assert.equal(summarizeSubsidyClaim(claim, [valid, reversal]).receivedAmount, 0);
  assert.equal(deriveSubsidyStatus(claim, [valid, reversal]), 'APPROVED');
});

test('unknown eligibility remains unknown and does not become an approval', () => {
  const unknown = { ...claim, eligibilityStatus: 'UNKNOWN', eligibilityBasis: '', eligibilitySource: '', eligibilityVerifiedAt: '', verifiedBy: '', status: 'NOT_STARTED', approvedAmount: null };
  assert.equal(validateSubsidyClaim(unknown).eligibilityStatus, 'UNKNOWN');
  assert.equal(deriveSubsidyStatus(unknown), 'NOT_STARTED');
});
