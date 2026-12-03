const express = require('express');
const pool = require('../db');
const { HttpError, parseId, requireText, requireEmail } = require('../utils/validation');

const router = express.Router();

// Reads and validates the customer fields from the request body (used by POST and PUT).
function readCustomer(body) {
  return {
    name: requireText(body, 'name', { maxLength: 100 }),
    email: requireEmail(body),
    phone: requireText(body, 'phone', { optional: true, maxLength: 30 }),
    address: requireText(body, 'address', { optional: true }),
  };
}

// GET /api/customers  -> list all customers
router.get('/', async (req, res) => {
  const result = await pool.query('SELECT * FROM customers ORDER BY id');
  res.json(result.rows);
});

// GET /api/customers/:id  -> one customer
router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const result = await pool.query('SELECT * FROM customers WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new HttpError(404, `Customer ${id} not found`);
  res.json(result.rows[0]);
});

// GET /api/customers/:id/orders  -> all orders of one customer
router.get('/:id/orders', async (req, res) => {
  const id = parseId(req.params.id);
  const customer = await pool.query('SELECT id FROM customers WHERE id = $1', [id]);
  if (customer.rowCount === 0) throw new HttpError(404, `Customer ${id} not found`);
  const result = await pool.query(
    'SELECT * FROM orders WHERE customer_id = $1 ORDER BY order_date DESC',
    [id]
  );
  res.json(result.rows);
});

// POST /api/customers  -> create a customer
router.post('/', async (req, res) => {
  const c = readCustomer(req.body);
  // $1, $2... are parameters: values are sent separately from the SQL text, which prevents SQL injection.
  const result = await pool.query(
    `INSERT INTO customers (name, email, phone, address)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [c.name, c.email, c.phone, c.address]
  );
  const created = result.rows[0];
  res.status(201).location(`/api/customers/${created.id}`).json(created);
});

// PUT /api/customers/:id  -> replace all editable fields of a customer
router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const c = readCustomer(req.body);
  const result = await pool.query(
    `UPDATE customers SET name = $1, email = $2, phone = $3, address = $4
     WHERE id = $5 RETURNING *`,
    [c.name, c.email, c.phone, c.address, id]
  );
  if (result.rowCount === 0) throw new HttpError(404, `Customer ${id} not found`);
  res.json(result.rows[0]);
});

// DELETE /api/customers/:id  -> delete a customer (refused with 409 if the customer has orders)
router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const result = await pool.query('DELETE FROM customers WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new HttpError(404, `Customer ${id} not found`);
  res.status(204).end();
});

module.exports = router;
