const test = require('node:test');
const assert = require('node:assert/strict');

const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

function orderFor(item, coupon) {
  const totals = pricing.computeTotals([item], coupon || '');
  return {
    id: 7001,
    date: '28/11/2026',
    customer: 'In-memory characterization customer',
    status: 'completed',
    paymentMode: 'cash',
    coupon: coupon || '',
    items: [item],
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
    ledger: totals
  };
}

test('CURRENT BEHAVIOUR: order pricing uses the HSN slab and discounts taxable value before GST', () => {
  const order = orderFor({ id: 1, name: 'Rice', hsn: '1006', price: 1000, qty: 1 }, 'SAVE10');

  assert.equal(order.subtotal, 1000);
  assert.equal(order.discount, 100);
  assert.equal(order.tax, 45);
  assert.equal(order.total, 945);
  assert.deepEqual(
    { gstPercent: order.ledger.lines[0].gstPercent, taxable: order.ledger.lines[0].taxable, tax: order.ledger.lines[0].tax },
    { gstPercent: 5, taxable: 900, tax: 45 }
  );
});

test('Invoice GST breakdown and total match the amount billed to the customer', () => {
  const order = orderFor({ id: 1, name: 'Rice', hsn: '1006', price: 1000, qty: 1 }, 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.rows[0].lineTax, 45);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.discount, order.discount);
  assert.equal(figures.cgst, order.ledger.cgst);
  assert.equal(figures.sgst, order.ledger.sgst);
  assert.equal(figures.total, order.total);
});

test('invoice percent coupon uses the billed order discount and discounted-tax calculation', () => {
  const order = orderFor({ id: 1, name: 'Rice', hsn: '1006', price: 1000, qty: 1 }, 'SAVE10');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 100);
  assert.equal(order.tax, 45);
  assert.equal(order.total, 945);
  assert.equal(figures.rows[0].gstPercent, 5);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.discount, order.discount);
  assert.equal(figures.total, order.total);
});

test('invoice flat coupon uses the billed order discount and discounted-tax calculation', () => {
  const order = orderFor({ id: 2, name: 'Coffee', hsn: '0901', price: 1000, qty: 1 }, 'FLAT50');
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(order.discount, 50);
  assert.equal(order.tax, 171);
  assert.equal(order.total, 1121);
  assert.equal(figures.rows[0].gstPercent, 18);
  assert.equal(figures.tax, order.tax);
  assert.equal(figures.discount, order.discount);
  assert.equal(figures.total, order.total);
});

test('rendered invoice shows billed total without a mismatch notice', () => {
  const order = orderFor({ id: 1, name: 'Rice', hsn: '1006', price: 1000, qty: 1 });
  const html = invoice.render(order);

  assert.match(html, /Invoice Total<\/td><td class="r">₹1050\.00/);
  assert.doesNotMatch(html, /differs from Order Ledger recorded total/);
});
