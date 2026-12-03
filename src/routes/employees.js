const express = require('express');
const pool = require('../db');
const { isText, isEmail, isValidPrice, isOneOf, parseId, sendDbError } = require('../utils/validation');

const router = express.Router();

const ROLES = ['manager', 'sales', 'warehouse', 'support'];

// Returns an error message, or null when the input is valid (partial = true for PATCH).
function validate({ name, email, role, salary } = {}, partial = false) {
  if ((!partial || name !== undefined) && !isText(name)) return 'name is required';
  if ((!partial || email !== undefined) && !isEmail(email)) return 'a valid email is required';
  if ((!partial || role !== undefined) && !isOneOf(role, ROLES)) return `role must be one of: ${ROLES.join(', ')}`;
  if ((!partial || salary !== undefined) && !isValidPrice(salary)) return 'salary must be a non-negative number';
  return null;
}

// GET /api/employees?role=sales → list employees, optionally only one role
router.get('/', async (req, res) => {
  try {
    const role = req.query.role;
    if (role !== undefined && !isOneOf(role, ROLES)) {
      return res.status(400).json({ error: `role must be one of: ${ROLES.join(', ')}` });
    }
    const result = role
      ? await pool.query('SELECT * FROM employees WHERE role = $1 ORDER BY id', [role])
      : await pool.query('SELECT * FROM employees ORDER BY id');
    res.json(result.rows);
  } catch (err) {
    sendDbError(res, err);
  }
});

// GET /api/employees/roles → the allowed roles (used by the frontend)
// Declared before '/:id', because Express checks routes from top to bottom.
router.get('/roles', (req, res) => {
  res.json(ROLES);
});

// GET /api/employees/:id
router.get('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Employee not found' });

    const result = await pool.query('SELECT * FROM employees WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Employee not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// POST /api/employees
router.post('/', async (req, res) => {
  try {
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const { name, email, role, salary } = req.body;
    const result = await pool.query(
      'INSERT INTO employees (name, email, role, salary) VALUES ($1, $2, $3, $4) RETURNING *',
      [name.trim(), email.trim().toLowerCase(), role, salary]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// PUT /api/employees/:id → FULL update
router.put('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Employee not found' });

    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const { name, email, role, salary } = req.body;
    const result = await pool.query(
      'UPDATE employees SET name = $1, email = $2, role = $3, salary = $4 WHERE id = $5 RETURNING *',
      [name.trim(), email.trim().toLowerCase(), role, salary, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Employee not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// PATCH /api/employees/:id → PARTIAL update, e.g. change only the role: { "role": "manager" }
router.patch('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Employee not found' });

    const { name, email, role, salary } = req.body ?? {};
    if ([name, email, role, salary].every((v) => v === undefined)) {
      return res.status(400).json({ error: 'Provide at least one field to update' });
    }
    const error = validate(req.body, true);
    if (error) return res.status(400).json({ error });

    const result = await pool.query(
      `UPDATE employees
       SET name = COALESCE($1, name), email = COALESCE($2, email),
           role = COALESCE($3, role), salary = COALESCE($4, salary)
       WHERE id = $5 RETURNING *`,
      [name?.trim() ?? null, email?.trim().toLowerCase() ?? null, role ?? null, salary ?? null, id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Employee not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// DELETE /api/employees/:id → orders handled by this employee stay (employee_id becomes NULL)
router.delete('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Employee not found' });

    const result = await pool.query('DELETE FROM employees WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Employee not found' });
    res.status(204).end();
  } catch (err) {
    sendDbError(res, err);
  }
});

module.exports = router;
