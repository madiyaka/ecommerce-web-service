// ───────────────────────────────────────────────────────────────
// Import Required Modules
// ───────────────────────────────────────────────────────────────
const path = require('path');
const express = require('express');

const customerRoutes = require('./routes/customers');
const employeeRoutes = require('./routes/employees');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');

const app = express(); // Initialize an Express application

// ───────────────────────────────────────────────────────────────
// Middlewares
// ───────────────────────────────────────────────────────────────
app.use(express.json()); // Parse JSON request bodies into req.body
app.use(express.static(path.join(__dirname, '..', 'public'))); // Serve the frontend (HTML, CSS, JS) from 'public'
// The frontend is served by this same server (same origin), so CORS is not needed.

// ───────────────────────────────────────────────────────────────
// Routes
// ───────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// Each resource has its own file; express.Router() groups its routes,
// and app.use() mounts them under a path prefix.
app.use('/api/customers', customerRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);

// ───────────────────────────────────────────────────────────────
// Error handling
// ───────────────────────────────────────────────────────────────
// Unknown /api routes: respond with JSON instead of Express's default HTML page
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Errors thrown by middleware (for example, malformed JSON in the request body)
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON' });
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
