const express = require('express');
const pool = require('../db');
const { HttpError, parseId, requireOneOf } = require('../utils/validation');

const router = express.Router();

const STATUSES = ['pending', 'shipped', 'delivered', 'cancelled'];

// Loads one order with its customer, employee and items. `db` can be the pool or a transaction client.
async function findOrder(db, id) {
  const orderResult = await db.query(
    `SELECT o.*, c.name AS customer_name, c.email AS customer_email, e.name AS employee_name
     FROM orders o
     JOIN customers c ON c.id = o.customer_id
     LEFT JOIN employees e ON e.id = o.employee_id
     WHERE o.id = $1`,
    [id]
  );
  if (orderResult.rowCount === 0) return null;

  const itemsResult = await db.query(
    `SELECT oi.product_id, p.name AS product_name, oi.quantity, oi.unit_price,
            oi.quantity * oi.unit_price AS line_total
     FROM order_items oi
     JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1
     ORDER BY oi.product_id`,
    [id]
  );
  return { ...orderResult.rows[0], items: itemsResult.rows };
}

// Validates { items: [{ productId, quantity }] } and merges duplicate products into one line.
function readItems(body) {
  if (!Array.isArray(body.items) || body.items.length === 0) {
    throw new HttpError(400, 'items must be a non-empty array of { productId, quantity }');
  }
  const quantities = new Map();
  for (const item of body.items) {
    const productId = parseId(item?.productId, 'productId');
    const quantity = Number(item?.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new HttpError(400, 'quantity must be a positive integer');
    }
    quantities.set(productId, (quantities.get(productId) || 0) + quantity);
  }
  // Sorted by productId so that concurrent orders lock product rows in the same order (avoids deadlocks).
  return [...quantities.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([productId, quantity]) => ({ productId, quantity }));
}

// GET /api/orders?customerId=1  -> list orders (optionally of one customer)
router.get('/', async (req, res) => {
  let sql = `SELECT o.id, o.customer_id, c.name AS customer_name, o.employee_id, e.name AS employee_name,
                    o.order_date, o.status, o.total_amount
             FROM orders o
             JOIN customers c ON c.id = o.customer_id
             LEFT JOIN employees e ON e.id = o.employee_id`;
  const params = [];
  if (req.query.customerId) {
    params.push(parseId(req.query.customerId, 'customerId'));
    sql += ' WHERE o.customer_id = $1';
  }
  sql += ' ORDER BY o.id';
  const result = await pool.query(sql, params);
  res.json(result.rows);
});

// GET /api/orders/:id  -> order details with items
router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const order = await findOrder(pool, id);
  if (!order) throw new HttpError(404, `Order ${id} not found`);
  res.json(order);
});

// GET /api/orders/:id/total  -> recalculates the total from the order items in the database
router.get('/:id/total', async (req, res) => {
  const id = parseId(req.params.id);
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
  if (result.rowCount === 0) throw new HttpError(404, `Order ${id} not found`);
  res.json(result.rows[0]);
});

// POST /api/orders  -> place an order
// Body: { "customerId": 1, "employeeId": 2, "items": [ { "productId": 3, "quantity": 2 } ] }
router.post('/', async (req, res) => {
  const customerId = parseId(req.body.customerId, 'customerId');
  const employeeId = req.body.employeeId ? parseId(req.body.employeeId, 'employeeId') : null;
  const items = readItems(req.body);

  // All steps run in ONE transaction on ONE connection: either the whole order is saved
  // and stock is reduced, or (on any error) nothing changes.
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const customer = await client.query('SELECT id FROM customers WHERE id = $1', [customerId]);
    if (customer.rowCount === 0) throw new HttpError(404, `Customer ${customerId} not found`);

    if (employeeId) {
      const employee = await client.query('SELECT id FROM employees WHERE id = $1', [employeeId]);
      if (employee.rowCount === 0) throw new HttpError(404, `Employee ${employeeId} not found`);
    }

    let total = 0;
    for (const item of items) {
      // FOR UPDATE locks the product row until COMMIT, so two orders cannot sell the same last item.
      const product = await client.query(
        'SELECT id, name, price, stock_quantity FROM products WHERE id = $1 FOR UPDATE',
        [item.productId]
      );
      if (product.rowCount === 0) throw new HttpError(404, `Product ${item.productId} not found`);
      const p = product.rows[0];
      if (p.stock_quantity < item.quantity) {
        throw new HttpError(409, `Not enough stock for "${p.name}": ${p.stock_quantity} available, ${item.quantity} requested`);
      }
      item.unitPrice = p.price;
      total += p.price * item.quantity;
    }

    const order = await client.query(
      `INSERT INTO orders (customer_id, employee_id, total_amount)
       VALUES ($1, $2, $3) RETURNING id`,
      [customerId, employeeId, Math.round(total * 100) / 100]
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
    const created = await findOrder(pool, orderId);
    res.status(201).location(`/api/orders/${orderId}`).json(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err; // handled by the error middleware
  } finally {
    client.release(); // always give the connection back to the pool
  }
});

// PATCH /api/orders/:id/status  -> e.g. { "status": "shipped" }
router.patch('/:id/status', async (req, res) => {
  const id = parseId(req.params.id);
  const status = requireOneOf(req.body, 'status', STATUSES.filter((s) => s !== 'cancelled'));
  const result = await pool.query(
    `UPDATE orders SET status = $1 WHERE id = $2 AND status <> 'cancelled' RETURNING id`,
    [status, id]
  );
  if (result.rowCount === 0) {
    const exists = await pool.query('SELECT 1 FROM orders WHERE id = $1', [id]);
    if (exists.rowCount === 0) throw new HttpError(404, `Order ${id} not found`);
    throw new HttpError(409, 'A cancelled order cannot change status');
  }
  res.json(await findOrder(pool, id));
});

// POST /api/orders/:id/cancel  -> cancels the order and returns its items to stock
router.post('/:id/cancel', async (req, res) => {
  const id = parseId(req.params.id);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const order = await client.query('SELECT status FROM orders WHERE id = $1 FOR UPDATE', [id]);
    if (order.rowCount === 0) throw new HttpError(404, `Order ${id} not found`);
    const status = order.rows[0].status;
    if (status === 'cancelled' || status === 'delivered') {
      throw new HttpError(409, `A ${status} order cannot be cancelled`);
    }
    // Put every ordered quantity back into the products' stock.
    await client.query(
      `UPDATE products p SET stock_quantity = p.stock_quantity + oi.quantity
       FROM order_items oi
       WHERE oi.order_id = $1 AND oi.product_id = p.id`,
      [id]
    );
    await client.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [id]);
    await client.query('COMMIT');
    res.json(await findOrder(pool, id));
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});

module.exports = router;
