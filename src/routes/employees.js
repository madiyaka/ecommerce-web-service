const express = require('express');
const pool = require('../db');
const { HttpError, parseId, requireText, requireEmail, requireNumber, requireOneOf } = require('../utils/validation');

const router = express.Router();

const ROLES = ['manager', 'sales', 'warehouse', 'support'];

function readEmployee(body) {
  return {
    name: requireText(body, 'name', { maxLength: 100 }),
    email: requireEmail(body),
    role: requireOneOf(body, 'role', ROLES),
    salary: requireNumber(body, 'salary', { min: 0 }),
  };
}

// GET /api/employees?role=sales  -> list employees, optionally filtered by role
router.get('/', async (req, res) => {
  if (req.query.role) {
    requireOneOf(req.query, 'role', ROLES);
    const result = await pool.query('SELECT * FROM employees WHERE role = $1 ORDER BY id', [req.query.role]);
    return res.json(result.rows);
  }
  const result = await pool.query('SELECT * FROM employees ORDER BY id');
  res.json(result.rows);
});

// GET /api/employees/roles  -> the allowed roles (used by the frontend)
// Declared before "/:id" so that "roles" is not treated as an id.
router.get('/roles', (req, res) => {
  res.json(ROLES);
});

// GET /api/employees/:id
router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const result = await pool.query('SELECT * FROM employees WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new HttpError(404, `Employee ${id} not found`);
  res.json(result.rows[0]);
});

// POST /api/employees
router.post('/', async (req, res) => {
  const e = readEmployee(req.body);
  const result = await pool.query(
    `INSERT INTO employees (name, email, role, salary)
     VALUES ($1, $2, $3, $4) RETURNING *`,
    [e.name, e.email, e.role, e.salary]
  );
  const created = result.rows[0];
  res.status(201).location(`/api/employees/${created.id}`).json(created);
});

// PUT /api/employees/:id
router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const e = readEmployee(req.body);
  const result = await pool.query(
    `UPDATE employees SET name = $1, email = $2, role = $3, salary = $4
     WHERE id = $5 RETURNING *`,
    [e.name, e.email, e.role, e.salary, id]
  );
  if (result.rowCount === 0) throw new HttpError(404, `Employee ${id} not found`);
  res.json(result.rows[0]);
});

// PATCH /api/employees/:id/role  -> change only the role, e.g. { "role": "manager" }
router.patch('/:id/role', async (req, res) => {
  const id = parseId(req.params.id);
  const role = requireOneOf(req.body, 'role', ROLES);
  const result = await pool.query('UPDATE employees SET role = $1 WHERE id = $2 RETURNING *', [role, id]);
  if (result.rowCount === 0) throw new HttpError(404, `Employee ${id} not found`);
  res.json(result.rows[0]);
});

// DELETE /api/employees/:id  -> orders handled by this employee keep existing (employee_id becomes NULL)
router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const result = await pool.query('DELETE FROM employees WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new HttpError(404, `Employee ${id} not found`);
  res.status(204).end();
});

module.exports = router;
