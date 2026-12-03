const express = require('express');
const pool = require('../db');
const {
  isText, isOptionalText, isValidPrice, isValidQuantity, isOneOf, parseId, cleanText, sendDbError,
} = require('../utils/validation');

const router = express.Router();

const CATEGORIES = ['book', 'electronics', 'clothing'];

// Returns an error message, or null when the input is valid (partial = true for PATCH).
function validate({ name, category, price, stockQuantity, description } = {}, partial = false) {
  if ((!partial || name !== undefined) && !isText(name)) return 'name is required';
  if ((!partial || category !== undefined) && !isOneOf(category, CATEGORIES)) return `category must be one of: ${CATEGORIES.join(', ')}`;
  if ((!partial || price !== undefined) && !isValidPrice(price)) return 'price must be a non-negative number';
  if ((!partial || stockQuantity !== undefined) && !isValidQuantity(stockQuantity)) return 'stockQuantity must be a non-negative integer';
  if (!isOptionalText(description)) return 'description must be a string';
  return null;
}

// GET /api/products?name=code&category=book → list products, optional search by name and category
router.get('/', async (req, res) => {
  try {
    const name = req.query.name?.trim();
    const category = req.query.category;
    if (category !== undefined && !isOneOf(category, CATEGORIES)) {
      return res.status(400).json({ error: `category must be one of: ${CATEGORIES.join(', ')}` });
    }
    // A NULL parameter switches its condition off: "$1 IS NULL OR ..." is true for every row.
    const result = await pool.query(
      `SELECT * FROM products
       WHERE ($1::text IS NULL OR name ILIKE '%' || $1 || '%')
         AND ($2::text IS NULL OR category = $2)
       ORDER BY id`,
      [name || null, category ?? null]
    );
    res.json(result.rows);
  } catch (err) {
    sendDbError(res, err);
  }
});

// GET /api/products/:id
router.get('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Product not found' });

    const result = await pool.query('SELECT * FROM products WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// POST /api/products → add a new product
router.post('/', async (req, res) => {
  try {
    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const { name, category, price, stockQuantity, description } = req.body;
    const result = await pool.query(
      `INSERT INTO products (name, category, price, stock_quantity, description)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [name.trim(), category, price, stockQuantity, cleanText(description)]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// PUT /api/products/:id → FULL update
router.put('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Product not found' });

    const error = validate(req.body);
    if (error) return res.status(400).json({ error });

    const { name, category, price, stockQuantity, description } = req.body;
    const result = await pool.query(
      `UPDATE products SET name = $1, category = $2, price = $3, stock_quantity = $4, description = $5
       WHERE id = $6 RETURNING *`,
      [name.trim(), category, price, stockQuantity, cleanText(description), id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// PATCH /api/products/:id → PARTIAL update.
// Updating the inventory is a PATCH of one field: { "stockQuantity": 25 }
router.patch('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Product not found' });

    const { name, category, price, stockQuantity, description } = req.body ?? {};
    if ([name, category, price, stockQuantity, description].every((v) => v === undefined)) {
      return res.status(400).json({ error: 'Provide at least one field to update' });
    }
    const error = validate(req.body, true);
    if (error) return res.status(400).json({ error });

    // COALESCE($1, name) means: use the new value, or keep the current one if $1 is NULL
    const result = await pool.query(
      `UPDATE products
       SET name = COALESCE($1, name), category = COALESCE($2, category), price = COALESCE($3, price),
           stock_quantity = COALESCE($4, stock_quantity), description = COALESCE($5, description)
       WHERE id = $6 RETURNING *`,
      [cleanText(name), category ?? null, price ?? null, stockQuantity ?? null, cleanText(description), id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    res.json(result.rows[0]);
  } catch (err) {
    sendDbError(res, err);
  }
});

// DELETE /api/products/:id → remove a product (409 if it appears in an order)
router.delete('/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) return res.status(404).json({ error: 'Product not found' });

    const result = await pool.query('DELETE FROM products WHERE id = $1 RETURNING *', [id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Product not found' });
    res.status(204).end();
  } catch (err) {
    sendDbError(res, err);
  }
});

module.exports = router;
