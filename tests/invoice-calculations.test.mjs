import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  calculateInvoiceTotals,
  formatInvoiceNumber,
  getInvoiceStatus,
  paymentAmountReceived,
  paymentMilestonesForInvoice
} from '../public/finance.js';

test('filters payment milestones to the selected invoice project and customer', () => {
  const milestones = [
    { id: 'matching', leadId: 'lead-1', projectId: 'project-1' },
    { id: 'same-lead', leadId: 'lead-1', projectId: 'project-2' },
    { id: 'legacy', leadId: 'lead-1' },
    { id: 'other-customer', leadId: 'lead-2', projectId: 'project-1' }
  ];

  assert.deepEqual(
    paymentMilestonesForInvoice(milestones, { leadId: 'lead-1', projectId: 'project-1' })
      .map(milestone => milestone.id),
    ['matching', 'legacy']
  );
  assert.deepEqual(
    paymentMilestonesForInvoice(milestones, null, 'lead-1').map(milestone => milestone.id),
    ['matching', 'same-lead', 'legacy']
  );
});

test('does not count generated advance expectations as money received', () => {
  assert.equal(paymentAmountReceived({
    amount: 42727,
    totalAmount: 42727,
    expectedAmount: 42727,
    amountReceivedRecorded: false
  }), 0);
  assert.equal(paymentAmountReceived({ amount: 42727, totalAmount: 42727 }, true), 0);
  assert.equal(paymentAmountReceived({
    amount: 500,
    totalAmount: 500,
    amountReceivedRecorded: true
  }), 500);
});

test('calculates split and interstate GST after applying discount', () => {
  const split = calculateInvoiceTotals([
    { description: 'Panels', quantity: 2, unitPrice: 1000, gstRate: 18 }
  ], 200);
  assert.deepEqual(
    [split.subtotal, split.taxableAmount, split.cgstAmount, split.sgstAmount, split.totalAmount],
    [2000, 1800, 162, 162, 2124]
  );
  const interstate = calculateInvoiceTotals([
    { description: 'Panels', quantity: 2, unitPrice: 1000, gstRate: 18 }
  ], 0, 'igst');
  assert.deepEqual(
    [interstate.cgstAmount, interstate.sgstAmount, interstate.igstAmount],
    [0, 0, 360]
  );
});

test('rejects invalid invoice amounts and discounts', () => {
  assert.throws(() => calculateInvoiceTotals([]), /at least one invoice item/i);
  assert.throws(() => calculateInvoiceTotals([
    { description: 'Panels', quantity: 0, unitPrice: 1000, gstRate: 18 }
  ]), /invoice items/i);
  assert.throws(() => calculateInvoiceTotals([
    { description: 'Panels', quantity: 1, unitPrice: 1000, gstRate: 18 }
  ], 1001), /discount/i);
  assert.throws(() => calculateInvoiceTotals([
    { description: 'Panels', quantity: 1, unitPrice: 1000, gstRate: 18 }
  ], 0, 'unknown'), /tax mode/i);
});

test('derives status from confirmed payments and due date', () => {
  const invoice = { id: 'invoice-1', status: 'Issued', totalAmount: 1000, dueDate: '2026-05-01' };
  assert.equal(getInvoiceStatus(invoice, [], '2026-05-02'), 'Overdue');
  assert.equal(getInvoiceStatus(invoice, [
    { invoiceId: invoice.id, status: 'Verified', totalAmount: 400 }
  ], '2026-05-02'), 'Partially Paid');
  assert.equal(getInvoiceStatus(invoice, [
    { invoiceId: invoice.id, status: 'Verified', totalAmount: 1000 }
  ], '2026-05-02'), 'Paid');
  assert.equal(getInvoiceStatus({ ...invoice, status: 'Draft' }, [], '2026-05-02'), 'Draft');
});

test('numbers invoices within the April-to-March financial year', () => {
  assert.equal(formatInvoiceNumber('INV', 1, '2026-04-01'), 'INV/2026-27/0001');
  assert.equal(formatInvoiceNumber('INV', 12, '2027-03-31'), 'INV/2026-27/0012');
  assert.equal(formatInvoiceNumber('INV', 1, '2027-04-01'), 'INV/2027-28/0001');
});
