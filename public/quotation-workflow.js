export const QUOTATION_STATUSES = Object.freeze([
  'Draft',
  'Pending Approval',
  'Approved',
  'Sent',
  'Under Negotiation',
  'Revision Requested',
  'Revised',
  'Accepted',
  'Rejected',
  'Expired',
  'Cancelled',
  'Converted to Project'
]);

const TERMINAL_STATUSES = new Set([
  'Revised',
  'Rejected',
  'Expired',
  'Cancelled',
  'Converted to Project'
]);

const TRANSITIONS = Object.freeze({
  Draft: ['Pending Approval', 'Approved', 'Cancelled'],
  'Pending Approval': ['Approved', 'Draft', 'Cancelled'],
  Approved: ['Sent', 'Cancelled', 'Expired'],
  Sent: ['Under Negotiation', 'Revision Requested', 'Accepted', 'Rejected', 'Expired', 'Cancelled'],
  'Under Negotiation': ['Sent', 'Revision Requested', 'Accepted', 'Rejected', 'Expired', 'Cancelled'],
  'Revision Requested': ['Revised', 'Cancelled'],
  Accepted: ['Converted to Project', 'Cancelled'],
  Viewed: ['Under Negotiation', 'Revision Requested', 'Accepted', 'Rejected', 'Expired', 'Cancelled']
});

export function normalizeQuotationStatus(status) {
  return ({
    Viewed: 'Sent',
    'Advance Pending': 'Accepted',
    'Converted to project': 'Converted to Project',
    Closed: 'Cancelled',
    Confirmed: 'Accepted'
  })[status] || status || 'Draft';
}

export function quotationTransitions(status) {
  return [...(TRANSITIONS[normalizeQuotationStatus(status)] || [])];
}

export function canTransitionQuotation(from, to) {
  const source = normalizeQuotationStatus(from);
  const target = normalizeQuotationStatus(to);
  return source !== target && quotationTransitions(source).includes(target);
}

export function isTerminalQuotationStatus(status) {
  return TERMINAL_STATUSES.has(normalizeQuotationStatus(status));
}

export function requiredBookingAdvance(contractValue, depositPercent) {
  return Math.round((Math.max(0, Number(contractValue) || 0) * Math.max(0, Number(depositPercent) || 0) / 100 + Number.EPSILON) * 100) / 100;
}

export function verifiedBookingAdvance(payments, leadId, salesOrderId, quotationId) {
  return payments.reduce((total, payment) => {
    if (payment.leadId !== leadId || !['Verified', 'Received', 'Disbursed'].includes(payment.status)) return total;
    const linked = payment.salesOrderId || payment.quotationId;
    if (linked) {
      if (payment.salesOrderId && payment.salesOrderId !== salesOrderId) return total;
      if (payment.quotationId && payment.quotationId !== quotationId) return total;
    } else return total;
    return total + (Number(payment.totalAmount ?? payment.amount) || 0);
  }, 0);
}

export function bookingAdvanceVerified(payments, leadId, salesOrder, quotation) {
  if (!salesOrder || !quotation) return false;
  const required = requiredBookingAdvance(
    quotation.customerPayable ?? quotation.price ?? salesOrder.contractValue,
    quotation.initialDepositPercent ?? salesOrder.initialDepositPercent
  );
  return verifiedBookingAdvance(payments, leadId, salesOrder.id, quotation.id) + 0.005 >= required;
}
