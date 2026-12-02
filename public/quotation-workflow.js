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

const PROJECT_STAGES = Object.freeze([
  'Material Procurement',
  'Material Dispatch',
  'Structure Installation',
  'Module Installation',
  'Inverter & Wiring',
  'Testing & Commissioning',
  'DISCOM Inspection',
  'Net Meter Installation',
  'Commissioning',
  'Subsidy Disbursement',
  'Handover'
]);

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

export function bookingAdvanceOrderForLead(orders, leadId, selectedOrderId = '') {
  const eligible = orders.filter(order => order.leadId === leadId && order.status === 'Advance Pending');
  if (selectedOrderId) return eligible.find(order => order.id === selectedOrderId) || null;
  return eligible.length === 1 ? eligible[0] : null;
}

export function associateUnlinkedBookingAdvances(payments, orders, leadId, order) {
  const pendingOrders = orders.filter(item => item.leadId === leadId && item.status === 'Advance Pending');
  if (pendingOrders.length !== 1 || pendingOrders[0].id !== order.id) return payments;
  return payments.map(payment => {
    if (
      payment.leadId !== leadId ||
      payment.salesOrderId ||
      payment.quotationId ||
      !['advance', 'booking advance'].includes(String(payment.kind || '').trim().toLowerCase())
    ) return payment;
    return { ...payment, salesOrderId: order.id, quotationId: order.quotationId };
  });
}

export function verifiedBookingAdvance(payments, leadId, salesOrderId, quotationId) {
  return payments.reduce((total, payment) => {
    if (payment.leadId !== leadId || !['Advance', 'Verified', 'Received', 'Disbursed'].includes(payment.status)) return total;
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

export function requiredPaymentProjectStage(kind) {
  const paymentKind = String(kind || '').trim().toLowerCase();
  if (paymentKind.includes('material dispatch')) return 'Material Dispatch';
  if (paymentKind.includes('final payment') || paymentKind.includes('commissioning')) return 'Commissioning';
  return '';
}

export function canCollectProjectPayment(kind, project) {
  const requiredStage = requiredPaymentProjectStage(kind);
  if (!requiredStage) return true;
  if (!project) return false;

  const requiredMilestone = project.milestones?.find(item => item.name === requiredStage);
  if (requiredMilestone?.status === 'Completed') return true;

  const currentStageIndex = PROJECT_STAGES.indexOf(project.status);
  const requiredStageIndex = PROJECT_STAGES.indexOf(requiredStage);
  return currentStageIndex > requiredStageIndex;
}
