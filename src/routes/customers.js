const express = require('express');
const pool = require('../db');
const { isText, isOptionalText, isEmail, parseId, cleanText, sendDbError } = require('../utils/validation');

const router = express.Router();

// Returns an error message, or null when the input is valid.
//   partial = false → POST / PUT: every required field must be present and valid.
//   partial = true  → PATCH: a field is only checked if the client sent it (undefined = "not sent").
function validate({ name, email, phone, address } = {}, partial = false) {
  if ((!partial || name !== undefined) && !isText(name)) return 'name is required';
  if ((!partial || email !== undefined) && !isEmail(email)) return 'a valid email is required';
  if (!isOptionalText(phone)) return 'phone must be a string';
  if (!isOptionalText(address)) return 'address must be a string';
  return null;
}

// GET /api/customers?name=ai → list all customers, or search by name
router.get('/', async (req, res) => {
  try {
    const name = req.query.name?.trim();
    const result = name
      ? await pool.query('SELECT * FROM customers WHERE name ILIKE $1 ORDER BY id', [`%${name}%`])
      : await pool.query('SELECT * FROM customers ORDER BY id');
    res.json(result.rows);
  } catch (err) {
    sendDbError(res, err);
  }
});

// GET /api/customers/:id → one customer
router.get('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Customer not found' });

    const result = await pool.query('SELECT * FROM customers WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Customer not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// GET /api/customers/:id/orders → all orders of one customer
router.get('/:id/orders', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Customer not found' });

    const customer = await pool.query('SELECT id FROM customers WHERE id = $1', [id]);
    if (customer.rows.length === 0) return res.status(404).json({ error: 'Customer not found' });

    const result = await pool.query('SELECT * FROM orders WHERE customer_id = $1 ORDER BY id', [id]);
    res.json(result.rows);
  } catch (err) {
    sendDbError(res, err);
  }
});

// POST /api/customers → add a customer
router.post('/', async (req, res) => {
  try {
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const { name, email, phone, address } = req.body;
    // $1, $2... are placeholders: the values are sent separately from the SQL text (prevents SQL injection).
    // RETURNING * makes PostgreSQL return the inserted row, including the generated id.
    const result = await pool.query(
      'INSERT INTO customers (name, email, phone, address) VALUES ($1, $2, $3, $4) RETURNING *',
      [name.trim(), email.trim().toLowerCase(), cleanText(phone), cleanText(address)]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// PUT /api/customers/:id → FULL update (replace all fields)
router.put('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Customer not found' });

    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const { name, email, phone, address } = req.body;
    const result = await pool.query(
      'UPDATE customers SET name = $1, email = $2, phone = $3, address = $4 WHERE id = $5 RETURNING *',
      [name.trim(), email.trim().toLowerCase(), cleanText(phone), cleanText(address), id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Customer not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// PATCH /api/customers/:id → PARTIAL update (only the fields that were sent)
router.patch('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Customer not found' });

    const { name, email, phone, address } = req.body ?? {};
    if ([name, email, phone, address].every((v) => v === undefined)) {
      return res.status(400).json({ error: 'Provide at least one field to update' });
    }
    const error = validate(req.body, true);
    if (error) return res.status(400).json({ error });

    // COALESCE($1, name) means: use the new value, or keep the current one if $1 is NULL
    const result = await pool.query(
      `UPDATE customers
       SET name = COALESCE($1, name), email = COALESCE($2, email),
           phone = COALESCE($3, phone), address = COALESCE($4, address)
       WHERE id = $5 RETURNING *`,
      [cleanText(name), email === undefined ? null : email.trim().toLowerCase(), cleanText(phone), cleanText(address), id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Customer not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// DELETE /api/customers/:id → remove a customer (409 if the customer has orders)
router.delete('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Customer not found' });

    const result = await pool.query('DELETE FROM customers WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Customer not found' });
    res.status(204).end(); // 204 No Content for a successful DELETE
  } catch (err) {
    sendDbError(res, err);
  }
});

module.exports = router;
