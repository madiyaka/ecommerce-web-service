-- Sample data for demonstration.

INSERT INTO customers (name, email, phone, address) VALUES
    ('Aida Nurlanova',   'aida@mail.kz',   '+7 701 111 2233', 'Almaty, Abay Ave 10'),
    ('Daniyar Seitkali', 'daniyar@mail.kz', '+7 702 444 5566', 'Astana, Mangilik El 5'),
    ('Dana Akhmetova',   'dana@mail.kz',   '+7 705 777 8899', 'Shymkent, Tauke Khan 21');

INSERT INTO employees (name, email, role, salary, hired_at) VALUES
    ('Arman Bekov',    'arman@shop.kz',  'manager',   650000, '2024-02-01'),
    ('Saule Omarova',  'saule@shop.kz',  'sales',     380000, '2025-03-15'),
    ('Timur Zhanov',   'timur@shop.kz',  'warehouse', 300000, '2025-09-01');

INSERT INTO products (name, category, price, stock_quantity, description) VALUES
    ('Clean Code',       'book',        12500,  10, 'Robert C. Martin, 464 pages'),
    ('Head First Java',  'book',        15000,   5, 'Kathy Sierra, 720 pages'),
    ('Wireless Mouse',   'electronics',  8900,  20, 'Logitech, 12 months warranty'),
    ('Laptop 15"',       'electronics', 420000,  3, 'Lenovo, 24 months warranty'),
    ('Hoodie',           'clothing',    18000,  15, 'Size M, black'),
    ('T-Shirt',          'clothing',     6500,  30, 'Size L, white');

-- One existing order: Aida bought 2 mice and 1 Clean Code, handled by Saule.
INSERT INTO orders (customer_id, employee_id, status, total_amount) VALUES (1, 2, 'delivered', 30300);
INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
    (1, 3, 2, 8900),
    (1, 1, 1, 12500);
