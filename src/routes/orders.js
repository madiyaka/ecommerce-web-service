const express = require('express');
const pool = require('../db');
const { isOneOf, parseId, sendDbError } = require('../utils/validation');

const router = express.Router();

const STATUSES = ['pending', 'shipped', 'delivered', 'cancelled'];

// Loads one order with customer name, employee name and its items (with line totals).
async function findOrder(id) {
  const order = await pool.query(
    `SELECT o.*, c.name AS customer_name, c.email AS customer_email, e.name AS employee_name
     FROM orders o
     JOIN customers c ON c.id = o.customer_id
     LEFT JOIN employees e ON e.id = o.employee_id
     WHERE o.id = $1`,
    [id]
  );
  if (order.rows.length === 0) return null;

  const items = await pool.query(
    `SELECT oi.product_id, p.name AS product_name, oi.quantity, oi.unit_price,
            oi.quantity * oi.unit_price AS line_total
     FROM order_items oi
     JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1
     ORDER BY oi.product_id`,
    [id]
  );
  return { ...order.rows[0], items: items.rows };
}

// Checks { customerId, employeeId?, items: [{ productId, quantity }] }.
// Returns an error message, or null when the input is valid.
function validateOrder({ customerId, employeeId, items } = {}) {
  if (!Number.isInteger(customerId) || customerId <= 0) return 'customerId must be a positive integer';
  if (employeeId !== undefined && employeeId !== null && (!Number.isInteger(employeeId) || employeeId <= 0)) {
    return 'employeeId must be a positive integer';
  }
  if (!Array.isArray(items) || items.length === 0) return 'items must be a non-empty array of { productId, quantity }';
  for (const item of items) {
    if (!Number.isInteger(item?.productId) || item.productId <= 0) return 'productId must be a positive integer';
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) return 'quantity must be a positive integer';
  }
  return null;
}

// GET /api/orders?customerId=1 → list orders (optionally of one customer)
router.get('/', async (req, res) => {
  try {
    const customerId = req.query.customerId === undefined ? null : parseId(req.query.customerId);
    if (req.query.customerId !== undefined && customerId === null) {
      return res.status(400).json({ error: 'customerId must be a positive integer' });
    }
    const result = await pool.query(
      `SELECT o.id, o.customer_id, c.name AS customer_name, o.employee_id, e.name AS employee_name,
              o.order_date, o.status, o.total_amount
       FROM orders o
       JOIN customers c ON c.id = o.customer_id
       LEFT JOIN employees e ON e.id = o.employee_id
       WHERE ($1::int IS NULL OR o.customer_id = $1)
       ORDER BY o.id`,
      [customerId]
    );
    res.json(result.rows);
  } catch (err) {
    sendDbError(res, err);
  }
});

// GET /api/orders/:id → order details with its items
router.get('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Order not found' });

    const order = await findOrder(id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(order);
  } catch (err) {
    sendDbError(res, err);
  }
});

// GET /api/orders/:id/total → calculates the total from the order items with SQL SUM
router.get('/:id/total', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Order not found' });

    const result = await pool.query(
      `SELECT o.id AS order_id,
              COUNT(oi.product_id)::int AS item_lines,
              COALESCE(SUM(oi.quantity), 0)::int AS total_quantity,
              COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS total_amount
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.id = $1
       GROUP BY o.id`,
      [id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Order not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// POST /api/orders → place an order
// Body: { "customerId": 1, "employeeId": 2, "items": [ { "productId": 3, "quantity": 2 } ] }
router.post('/', async (req, res) => {
  const error = validateOrder(req.body);
  if (error) return res.status(400).json({ error });

  const { customerId, employeeId, items } = req.body;

  // Placing an order changes several tables. All queries run on ONE connection inside a
  // transaction: either everything is saved (COMMIT), or nothing is (ROLLBACK).
  const client = await pool.connect();
  const rollback = async (status, message) => {
    await client.query('ROLLBACK');
    res.status(status).json({ error: message });
  };

  try {
    await client.query('BEGIN');

    const customer = await client.query('SELECT id FROM customers WHERE id = $1', [customerId]);
    if (customer.rows.length === 0) return await rollback(404, 'Customer not found');

    if (employeeId) {
      const employee = await client.query('SELECT id FROM employees WHERE id = $1', [employeeId]);
      if (employee.rows.length === 0) return await rollback(404, 'Employee not found');
    }

    let total = 0;
    for (const item of items) {
      // FOR UPDATE locks the product row until COMMIT, so two orders cannot sell the same last item.
      const product = await client.query(
        'SELECT name, price, stock_quantity FROM products WHERE id = $1 FOR UPDATE',
        [item.productId]
      );
      if (product.rows.length === 0) return await rollback(404, `Product ${item.productId} not found`);

      const { name, price, stock_quantity } = product.rows[0];
      if (stock_quantity < item.quantity) {
        return await rollback(409, `Not enough stock for ${name}: ${stock_quantity} available`);
      }
      item.unitPrice = price; // the price comes from the database, never from the client
      total += price * item.quantity;
    }

    const order = await client.query(
      'INSERT INTO orders (customer_id, employee_id, total_amount) VALUES ($1, $2, $3) RETURNING id',
      [customerId, employeeId || null, total]
    );
    const orderId = order.rows[0].id;

    for (const item of items) {
      await client.query(
        'INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)',
        [orderId, item.productId, item.quantity, item.unitPrice]
      );
      await client.query(
        'UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2',
        [item.quantity, item.productId]
      );
    }

    await client.query('COMMIT');
    res.status(201).json(await findOrder(orderId));
  } catch (err) {
    await client.query('ROLLBACK');
    sendDbError(res, err); // e.g. the same product twice in one order → 409 (primary key of order_items)
  } finally {
    client.release(); // always return the connection to the pool
  }
});

// PATCH /api/orders/:id → change the status: { "status": "shipped" }
// Setting "cancelled" also returns the ordered quantities to stock.
router.patch('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) return res.status(404).json({ error: 'Order not found' });

  const { status } = req.body ?? {};
  if (!isOneOf(status, STATUSES)) {
    return res.status(400).json({ error: `status must be one of: ${STATUSES.join(', ')}` });
  }

  const client = await pool.connect();
  const rollback = async (code, message) => {
    await client.query('ROLLBACK');
    res.status(code).json({ error: message });
  };

  try {
    await client.query('BEGIN');

    const order = await client.query('SELECT status FROM orders WHERE id = $1 FOR UPDATE', [id]);
    if (order.rows.length === 0) return await rollback(404, 'Order not found');

    const current = order.rows[0].status;
    if (current === 'cancelled') return await rollback(409, 'A cancelled order cannot be changed');
    if (status === 'cancelled' && current === 'delivered') {
      return await rollback(409, 'A delivered order cannot be cancelled');
    }

    if (status === 'cancelled') {
      // Put every ordered quantity back into the products' stock.
      await client.query(
        `UPDATE products p SET stock_quantity = p.stock_quantity + oi.quantity
         FROM order_items oi
         WHERE oi.order_id = $1 AND oi.product_id = p.id`,
        [id]
      );
    }
    await client.query('UPDATE orders SET status = $1 WHERE id = $2', [status, id]);

    await client.query('COMMIT');
    res.json(await findOrder(id));
  } catch (err) {
    await client.query('ROLLBACK');
    sendDbError(res, err);
  } finally {
    client.release();
  }
});

module.exports = router;
