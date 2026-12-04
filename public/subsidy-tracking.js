export const SUBSIDY_ELIGIBILITY = Object.freeze(['UNKNOWN', 'UNDER_REVIEW', 'ELIGIBLE', 'INELIGIBLE']);
export const SUBSIDY_CLAIM_STATUSES = Object.freeze([
  'NOT_STARTED', 'SUBMITTED', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'APPROVED',
  'REJECTED', 'PARTIALLY_CREDITED', 'CREDITED', 'CANCELLED', 'NOT_APPLICABLE'
]);

const TERMINAL = new Set(['REJECTED', 'CANCELLED', 'NOT_APPLICABLE', 'CREDITED']);

export function summarizeSubsidyClaim(claim, receipts = []) {
  const confirmed = receipts.filter(item => item.claimId === claim.id && item.status === 'CONFIRMED');
  const reversed = receipts.filter(item => item.claimId === claim.id && item.status === 'REVERSED');
  const receivedAmount = confirmed.reduce((sum, item) => sum + Number(item.amount || 0), 0)
    - reversed.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const approvedAmount = claim.approvedAmount == null ? null : Number(claim.approvedAmount);
  return {
    receivedAmount,
    approvedAmount,
    outstandingAmount: approvedAmount == null ? null : Math.max(approvedAmount - receivedAmount, 0),
    overpayment: approvedAmount != null && receivedAmount > approvedAmount,
    receiptCount: confirmed.length - reversed.length
  };
}

export function deriveSubsidyStatus(claim, receipts = []) {
  const summary = summarizeSubsidyClaim(claim, receipts);
  if (claim.status === 'REJECTED' || claim.status === 'CANCELLED' || claim.status === 'NOT_APPLICABLE') return claim.status;
  if (claim.status === 'APPROVED' || claim.status === 'PARTIALLY_CREDITED' || claim.status === 'CREDITED') {
    if (summary.receivedAmount <= 0) return 'APPROVED';
    return summary.outstandingAmount === 0 && !summary.overpayment ? 'CREDITED' : 'PARTIALLY_CREDITED';
  }
  return claim.status || 'NOT_STARTED';
}

export function validateSubsidyClaim(claim, claims = []) {
  if (!claim.projectId || !claim.tenantId || !claim.schemeCode?.trim()) throw new Error('Project, tenant and scheme are required.');
  if (!SUBSIDY_ELIGIBILITY.includes(claim.eligibilityStatus)) throw new Error('Choose a supported eligibility status.');
  if (!SUBSIDY_CLAIM_STATUSES.includes(claim.status)) throw new Error('Choose a supported claim status.');
  if (claim.expectedAmount != null && (!Number.isFinite(Number(claim.expectedAmount)) || Number(claim.expectedAmount) < 0)) throw new Error('Expected amount must be zero or greater.');
  if (claim.approvedAmount != null && (!Number.isFinite(Number(claim.approvedAmount)) || Number(claim.approvedAmount) < 0)) throw new Error('Approved amount must be zero or greater.');
  if (claim.eligibilityStatus !== 'UNKNOWN' && (!claim.eligibilityBasis?.trim() || !claim.eligibilitySource?.trim() || !claim.eligibilityVerifiedAt || !claim.verifiedBy)) {
    throw new Error('Eligibility assessments require a basis, source, verification date and verifier.');
  }
  if (claim.status === 'SUBMITTED' && !claim.submissionDate && !claim.submissionPendingReason?.trim()) {
    throw new Error('Enter the submission date or explain why it is pending.');
  }
  if (claim.status === 'REJECTED' && !claim.rejectionReason?.trim()) throw new Error('A rejection reason is required.');
  if (claim.status === 'APPROVED' && claim.approvedAmount == null) throw new Error('Enter the externally confirmed approved amount; do not infer it from the estimate.');
  if (claim.status === 'APPROVED' && !claim.evidenceVersionId) throw new Error('Approval requires project evidence.');
  const duplicate = claims.find(row =>
    row.id !== claim.id && row.projectId === claim.projectId && row.schemeCode === claim.schemeCode
    && !TERMINAL.has(row.status)
  );
  if (duplicate) throw new Error('An active claim already exists for this project and scheme.');
  return { ...claim, currency: 'INR', version: Math.max(1, Number(claim.version) || 1) };
}

export function validateSubsidyReceipt(receipt, existingReceipts, {
  claim,
  evidenceBelongsToProject = () => false,
  now = new Date()
} = {}) {
  if (!claim || receipt.claimId !== claim.id) throw new Error('Receipt must belong to a valid claim.');
  if (!receipt.projectId || receipt.projectId !== claim.projectId || receipt.tenantId !== claim.tenantId) throw new Error('Receipt must belong to the claim tenant and project.');
  if (!Number.isFinite(Number(receipt.amount)) || Number(receipt.amount) <= 0) throw new Error('Receipt amount must be greater than zero.');
  if (!receipt.receivedDate || new Date(receipt.receivedDate) > now) throw new Error('Enter a valid receipt date that is not in the future.');
  if (!receipt.evidenceVersionId || !evidenceBelongsToProject(receipt.evidenceVersionId, claim.projectId, claim.tenantId)) throw new Error('A same-project receipt evidence document is required.');
  if (!receipt.idempotencyKey?.trim()) throw new Error('Receipt idempotency key is required.');
  const duplicate = existingReceipts.find(row => row.id !== receipt.id && row.idempotencyKey === receipt.idempotencyKey);
  if (duplicate) return { ...duplicate, duplicate: true };
  const projectedTotal = existingReceipts
    .filter(row => row.claimId === claim.id && row.status === 'CONFIRMED')
    .reduce((sum, row) => sum + Number(row.amount || 0), 0) + Number(receipt.amount);
  return {
    ...receipt,
    status: 'CONFIRMED',
    requiresReview: claim.approvedAmount != null && projectedTotal > Number(claim.approvedAmount)
  };
}

export function reverseSubsidyReceipt(receipt, { reason, reversedBy, reversedAt = new Date().toISOString() } = {}) {
  if (receipt.status !== 'CONFIRMED') throw new Error('Only a confirmed receipt can be reversed.');
  if (!reason?.trim() || !reversedBy) throw new Error('Reversal reason and actor are required.');
  return {
    id: `SRV-${crypto.randomUUID()}`,
    tenantId: receipt.tenantId,
    projectId: receipt.projectId,
    claimId: receipt.claimId,
    receiptId: receipt.id,
    amount: Number(receipt.amount),
    status: 'REVERSED',
    reason: reason.trim(),
    reversedBy,
    reversedAt
  };
}
