const express = require('express');
const pool = require('../db');
const { HttpError, parseId, requireText, requireNumber, requireOneOf } = require('../utils/validation');

const router = express.Router();

const CATEGORIES = ['book', 'electronics', 'clothing'];

function readProduct(body) {
  return {
    name: requireText(body, 'name', { maxLength: 150 }),
    category: requireOneOf(body, 'category', CATEGORIES),
    price: requireNumber(body, 'price', { min: 0 }),
    stockQuantity: requireNumber(body, 'stockQuantity', { min: 0, integer: true }),
    description: requireText(body, 'description', { optional: true, maxLength: 1000 }),
  };
}

// GET /api/products?category=book  -> list products, optionally by category
router.get('/', async (req, res) => {
  if (req.query.category) {
    requireOneOf(req.query, 'category', CATEGORIES);
    const result = await pool.query('SELECT * FROM products WHERE category = $1 ORDER BY id', [req.query.category]);
    return res.json(result.rows);
  }
  const result = await pool.query('SELECT * FROM products ORDER BY id');
  res.json(result.rows);
});

// GET /api/products/:id
router.get('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const result = await pool.query('SELECT * FROM products WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new HttpError(404, `Product ${id} not found`);
  res.json(result.rows[0]);
});

// POST /api/products
router.post('/', async (req, res) => {
  const p = readProduct(req.body);
  const result = await pool.query(
    `INSERT INTO products (name, category, price, stock_quantity, description)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [p.name, p.category, p.price, p.stockQuantity, p.description]
  );
  const created = result.rows[0];
  res.status(201).location(`/api/products/${created.id}`).json(created);
});

// PUT /api/products/:id
router.put('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const p = readProduct(req.body);
  const result = await pool.query(
    `UPDATE products SET name = $1, category = $2, price = $3, stock_quantity = $4, description = $5
     WHERE id = $6 RETURNING *`,
    [p.name, p.category, p.price, p.stockQuantity, p.description, id]
  );
  if (result.rowCount === 0) throw new HttpError(404, `Product ${id} not found`);
  res.json(result.rows[0]);
});

// PATCH /api/products/:id/stock  -> update inventory by a change, e.g. { "change": 10 } or { "change": -2 }
router.patch('/:id/stock', async (req, res) => {
  const id = parseId(req.params.id);
  const change = requireNumber(req.body, 'change', { min: -1e9, integer: true });
  // The WHERE condition makes the update atomic: stock can never go below zero,
  // even if two requests arrive at the same time.
  const result = await pool.query(
    `UPDATE products SET stock_quantity = stock_quantity + $1
     WHERE id = $2 AND stock_quantity + $1 >= 0 RETURNING *`,
    [change, id]
  );
  if (result.rowCount === 0) {
    const exists = await pool.query('SELECT stock_quantity FROM products WHERE id = $1', [id]);
    if (exists.rowCount === 0) throw new HttpError(404, `Product ${id} not found`);
    throw new HttpError(409, `Not enough stock: only ${exists.rows[0].stock_quantity} available`);
  }
  res.json(result.rows[0]);
});

// DELETE /api/products/:id  -> refused with 409 if the product appears in an order
router.delete('/:id', async (req, res) => {
  const id = parseId(req.params.id);
  const result = await pool.query('DELETE FROM products WHERE id = $1', [id]);
  if (result.rowCount === 0) throw new HttpError(404, `Product ${id} not found`);
  res.status(204).end();
});

module.exports = router;
