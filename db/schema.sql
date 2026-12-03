-- E-Commerce database schema (PostgreSQL)
-- Running this file again resets the database: tables are dropped and recreated.

DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS employees CASCADE;
DROP TABLE IF EXISTS customers CASCADE;

CREATE TABLE customers (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    email       VARCHAR(150) NOT NULL UNIQUE,
    phone       VARCHAR(30),
    address     VARCHAR(255),
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE employees (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL,
    email       VARCHAR(150) NOT NULL UNIQUE,
    role        VARCHAR(20)  NOT NULL
                CHECK (role IN ('manager', 'sales', 'warehouse', 'support')),
    salary      NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (salary >= 0),
    hired_at    DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE products (
    id              SERIAL PRIMARY KEY,
    name            VARCHAR(150) NOT NULL,
    category        VARCHAR(20)  NOT NULL
                    CHECK (category IN ('book', 'electronics', 'clothing')),
    price           NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    stock_quantity  INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    description     TEXT
);

CREATE TABLE orders (
    id            SERIAL PRIMARY KEY,
    -- A customer who has orders cannot be deleted (RESTRICT keeps order history safe).
    customer_id   INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    -- The employee who handled the order is optional; deleting the employee keeps the order.
    employee_id   INTEGER REFERENCES employees(id) ON DELETE SET NULL,
    order_date    TIMESTAMP NOT NULL DEFAULT NOW(),
    status        VARCHAR(20) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'shipped', 'delivered', 'cancelled')),
    total_amount  NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0)
);

-- Junction table for the many-to-many relationship between orders and products.
CREATE TABLE order_items (
    order_id    INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    quantity    INTEGER NOT NULL CHECK (quantity > 0),
    -- Price copied at the moment of purchase, so later price changes do not alter old orders.
    unit_price  NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    PRIMARY KEY (order_id, product_id)
);

CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_order_items_product ON order_items(product_id);
