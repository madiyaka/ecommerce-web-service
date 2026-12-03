const path = require('path');
const express = require('express');

const customerRoutes = require('./routes/customers');
const employeeRoutes = require('./routes/employees');
const productRoutes = require('./routes/products');
const orderRoutes = require('./routes/orders');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Parse JSON request bodies into req.body.
app.use(express.json());

// Serve the test frontend (public/index.html) at http://localhost:3000/
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/customers', customerRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);

// Must be registered after all routes.
app.use(notFound);
app.use(errorHandler);

module.exports = app;
