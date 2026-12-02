import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  QUOTATION_STATUSES,
  associateUnlinkedBookingAdvances,
  bookingAdvanceOrderForLead,
  bookingAdvanceVerified,
  canCollectProjectPayment,
  canTransitionQuotation,
  normalizeQuotationStatus,
  quotationTransitions,
  requiredBookingAdvance,
  verifiedBookingAdvance
} from '../public/quotation-workflow.js';

test('exposes the twelve quotation lifecycle statuses and normalizes legacy values', () => {
  assert.equal(QUOTATION_STATUSES.length, 12);
  assert.equal(normalizeQuotationStatus('Viewed'), 'Sent');
  assert.equal(normalizeQuotationStatus('Advance Pending'), 'Accepted');
  assert.equal(normalizeQuotationStatus('Closed'), 'Cancelled');
});

test('allows only documented lifecycle transitions without skipping required steps', () => {
  assert.deepEqual(quotationTransitions('Draft'), ['Pending Approval', 'Approved', 'Cancelled']);
  assert.equal(canTransitionQuotation('Sent', 'Accepted'), true);
  assert.equal(canTransitionQuotation('Draft', 'Accepted'), false);
  assert.equal(canTransitionQuotation('Accepted', 'Converted to Project'), true);
  assert.equal(canTransitionQuotation('Converted to Project', 'Sent'), false);
});

test('requires a verified booking advance and ignores unrelated or mismatched payments', () => {
  const order = { id: 'order-1', initialDepositPercent: 20 };
  const quote = { id: 'quote-1', customerPayable: 100000 };
  const payments = [
    { leadId: 'lead-1', status: 'Promised', kind: 'Booking Advance', amount: 20000 },
    { leadId: 'lead-1', status: 'Verified', kind: 'Booking Advance', amount: 15000, salesOrderId: 'order-1', quotationId: 'quote-1' },
    { leadId: 'lead-1', status: 'Verified', kind: 'Booking Advance', amount: 5000, salesOrderId: 'other-order' },
    { leadId: 'lead-1', status: 'Verified', kind: 'Material Dispatch', amount: 10000 },
    { leadId: 'lead-1', status: 'Verified', kind: 'Booking Advance', amount: 5000 }
  ];

  assert.equal(requiredBookingAdvance(100000, 20), 20000);
  assert.equal(verifiedBookingAdvance(payments, 'lead-1', order.id, quote.id), 15000);
  assert.equal(bookingAdvanceVerified(payments, 'lead-1', order, quote), false);
  payments.push({ leadId: 'lead-1', status: 'Verified', kind: 'Advance', amount: 5000, salesOrderId: 'order-1', quotationId: 'quote-1' });
  assert.equal(bookingAdvanceVerified(payments, 'lead-1', order, quote), true);
  assert.equal(bookingAdvanceVerified([
    { leadId: 'lead-1', status: 'Advance', amount: 20000, salesOrderId: 'order-1', quotationId: 'quote-1' }
  ], 'lead-1', order, quote), true);
});

test('associates an advance with the only pending order for its lead', () => {
  const orders = [
    { id: 'order-1', leadId: 'lead-1', status: 'Advance Pending' },
    { id: 'order-2', leadId: 'lead-2', status: 'Advance Pending' },
    { id: 'order-3', leadId: 'lead-1', status: 'Confirmed' }
  ];

  assert.equal(bookingAdvanceOrderForLead(orders, 'lead-1').id, 'order-1');
  assert.equal(bookingAdvanceOrderForLead(orders, 'lead-1', 'order-1').id, 'order-1');
  assert.equal(bookingAdvanceOrderForLead(orders, 'lead-1', 'order-2'), null);
  assert.equal(bookingAdvanceOrderForLead([
    ...orders,
    { id: 'order-4', leadId: 'lead-1', status: 'Advance Pending' }
  ], 'lead-1'), null);
});

test('recovers lead-only verified advances only when there is one pending order', () => {
  const order = { id: 'order-1', leadId: 'lead-1', quotationId: 'quote-1', status: 'Advance Pending' };
  const payments = [
    { leadId: 'lead-1', kind: 'Advance', status: 'Verified', amount: 20000 },
    { leadId: 'lead-1', kind: 'Material Dispatch', status: 'Verified', amount: 30000 },
    { leadId: 'lead-2', kind: 'Advance', status: 'Verified', amount: 40000 }
  ];
  const associated = associateUnlinkedBookingAdvances(payments, [order], 'lead-1', order);

  assert.equal(bookingAdvanceVerified(associated, 'lead-1', order, { id: 'quote-1', customerPayable: 100000, initialDepositPercent: 20 }), true);
  assert.equal(associated[1].salesOrderId, undefined);
  assert.equal(associated[2].salesOrderId, undefined);
  assert.equal(associateUnlinkedBookingAdvances(payments, [
    order,
    { id: 'order-2', leadId: 'lead-1', quotationId: 'quote-2', status: 'Advance Pending' }
  ], 'lead-1', order), payments);
});

test('gates dispatch and final payments on completed project stages', () => {
  const project = {
    status: 'Material Dispatch',
    milestones: [
      { name: 'Material Dispatch', status: 'In Progress' },
      { name: 'Commissioning', status: 'Pending' }
    ]
  };

  assert.equal(canCollectProjectPayment('Material Dispatch', project), false);
  assert.equal(canCollectProjectPayment('Final Payment', project), false);
  assert.equal(canCollectProjectPayment('Advance', project), true);
  project.milestones[0].status = 'Completed';
  project.status = 'Structure Installation';
  assert.equal(canCollectProjectPayment('Before Material Dispatch', project), true);
  assert.equal(canCollectProjectPayment('Final Payment', project), false);
  project.milestones[1].status = 'Completed';
  assert.equal(canCollectProjectPayment('Final Payment', project), true);
  assert.equal(canCollectProjectPayment('Final Payment', null), false);
});
