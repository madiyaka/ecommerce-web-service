"""Builds docs/report.html; print it to PDF with Edge/Chrome (see README).

Fill in the values below, then run:  python docs/build_report.py
"""
import html
import pathlib

STUDENT_NAME = "Madiyar Seilkhan"
COURSE_NAME = "ICT"
SUBMISSION_DATE = "3 December 2026"
GIT_URL = "https://github.com/madiyaka/ecommerce-web-service"

ROOT = pathlib.Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"

SOURCE_FILES = [
    "package.json", ".env.example",
    "db/schema.sql", "db/seed.sql", "scripts/init-db.js",
    "src/server.js", "src/app.js", "src/db.js",
    "src/utils/validation.js",
    "src/routes/customers.js", "src/routes/employees.js", "src/routes/products.js", "src/routes/orders.js",
    "public/index.html", "public/app.js", "public/style.css",
    "tests/api-test.sh", "tests/api.http",
]

ENDPOINTS = [
    ("General", [
        ("GET", "/api/health", "-", "200", "Checks that the service is running."),
    ]),
    ("Customers", [
        ("GET", "/api/customers?name=", "-", "200", "List customers, optional search by name (ILIKE)."),
        ("GET", "/api/customers/:id", "-", "200 / 404", "View one customer (invalid id -> 404)."),
        ("GET", "/api/customers/:id/orders", "-", "200 / 404", "Orders of one customer."),
        ("POST", "/api/customers", "name, email, phone?, address?", "201 / 400 / 409", "Add a customer (email must be unique)."),
        ("PUT", "/api/customers/:id", "name, email, phone?, address?", "200 / 400 / 404 / 409", "Replace all fields of a customer."),
        ("PATCH", "/api/customers/:id", "any of the fields", "200 / 400 / 404 / 409", "Change only the fields that are sent (COALESCE)."),
        ("DELETE", "/api/customers/:id", "-", "204 / 404 / 409", "Delete a customer; 409 if the customer has orders."),
    ]),
    ("Employees", [
        ("GET", "/api/employees?role=", "-", "200 / 400", "List employees, optional role filter."),
        ("GET", "/api/employees/roles", "-", "200", "Allowed roles: manager, sales, warehouse, support."),
        ("GET", "/api/employees/:id", "-", "200 / 404", "View one employee."),
        ("POST", "/api/employees", "name, email, role, salary", "201 / 400 / 409", "Add an employee."),
        ("PUT", "/api/employees/:id", "name, email, role, salary", "200 / 400 / 404 / 409", "Replace all fields of an employee."),
        ("PATCH", "/api/employees/:id", "e.g. { role }", "200 / 400 / 404 / 409", "Partial update, e.g. change only the role."),
        ("DELETE", "/api/employees/:id", "-", "204 / 404", "Delete; their orders keep employee_id = NULL."),
    ]),
    ("Products", [
        ("GET", "/api/products?name=&category=", "-", "200 / 400", "List products, optional name search and category filter."),
        ("GET", "/api/products/:id", "-", "200 / 404", "View one product."),
        ("POST", "/api/products", "name, category, price, stockQuantity, description?", "201 / 400", "Add a product."),
        ("PUT", "/api/products/:id", "same as POST", "200 / 400 / 404", "Replace all fields of a product."),
        ("PATCH", "/api/products/:id", "e.g. { stockQuantity }", "200 / 400 / 404", "Partial update; used to update the inventory."),
        ("DELETE", "/api/products/:id", "-", "204 / 404 / 409", "Remove a product; 409 if it appears in an order."),
    ]),
    ("Orders", [
        ("GET", "/api/orders?customerId=", "-", "200 / 400", "List orders (with customer and employee names)."),
        ("GET", "/api/orders/:id", "-", "200 / 404", "Order details with items and line totals."),
        ("GET", "/api/orders/:id/total", "-", "200 / 404", "Recalculate the total from the order items with SQL SUM."),
        ("POST", "/api/orders", "customerId, employeeId?, items[{productId, quantity}]", "201 / 400 / 404 / 409", "Place an order: checks stock, saves order + items, reduces stock in one transaction."),
        ("PATCH", "/api/orders/:id", "{ status }: pending / shipped / delivered / cancelled", "200 / 400 / 404 / 409", "Change the status; \"cancelled\" returns the items to stock."),
    ]),
]


def endpoint_table():
    rows = []
    for group, items in ENDPOINTS:
        rows.append(f'<tr class="group"><td colspan="5">{group}</td></tr>')
        for method, url, body, status, desc in items:
            rows.append(f'<tr><td><span class="m {method}">{method}</span></td><td><code>{html.escape(url)}</code></td>'
                        f'<td>{html.escape(body)}</td><td>{status}</td><td>{html.escape(desc)}</td></tr>')
    return ('<table class="endpoints"><tr><th>Method</th><th>URL</th><th>Request body (JSON)</th>'
            '<th>Status codes</th><th>Description</th></tr>' + "".join(rows) + '</table>')


def code_annex():
    parts = []
    for i, rel in enumerate(SOURCE_FILES, 1):
        text = (ROOT / rel).read_text(encoding="utf-8")
        parts.append(f'<h3>A.{i} {rel}</h3><pre class="code">{html.escape(text)}</pre>')
    return "\n".join(parts)


def svg(name):
    return (DOCS / name).read_text(encoding="utf-8")


test_output = (DOCS / "api-test-output.txt").read_text(encoding="utf-8")
example_order = (DOCS / "example-place-order-response.json").read_text(encoding="utf-8")
git_row = f'<tr><td>Git repository:</td><td>{html.escape(GIT_URL)}</td></tr>' if GIT_URL else ''
git_annex = (f'<p>Git repository: <b>{html.escape(GIT_URL)}</b></p>' if GIT_URL else '') + \
    '<p>The complete source code of the project is included below (the <code>node_modules</code> folder is not part of the source).</p>'

page = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>E-Commerce Web Service Report</title>
<style>
@page {{ size: A4; margin: 18mm 17mm; }}
@page wide {{ size: A4 landscape; margin: 10mm; }}
body {{ font-family: Calibri, 'Segoe UI', Arial, sans-serif; font-size: 11pt; line-height: 1.45; color: #111; }}
h2 {{ font-size: 15pt; border-bottom: 2px solid #1e3a8a; padding-bottom: 3px; margin-top: 24px; color: #1e3a8a; }}
h3 {{ font-size: 12pt; margin: 16px 0 6px; }}
table {{ border-collapse: collapse; width: 100%; margin: 8px 0 12px; font-size: 9.8pt; }}
th, td {{ border: 1px solid #9ca3af; padding: 4px 6px; text-align: left; vertical-align: top; }}
th {{ background: #e8eefc; }}
tr {{ break-inside: avoid; }}
code {{ font-family: Consolas, monospace; font-size: 9pt; background: #f3f4f6; padding: 0 3px; }}
pre {{ font-family: Consolas, monospace; font-size: 8pt; line-height: 1.3; background: #f8fafc;
       border: 1px solid #d1d5db; padding: 8px; white-space: pre-wrap; }}
.endpoints td:nth-child(2) {{ white-space: nowrap; }}
.endpoints tr.group td {{ background: #f3f4f6; font-weight: bold; }}
.m {{ font-family: Consolas, monospace; font-size: 8.5pt; font-weight: bold; padding: 1px 5px; border-radius: 3px; color: #fff; }}
.m.GET {{ background: #15803d; }} .m.POST {{ background: #1d4ed8; }} .m.PUT {{ background: #b45309; }}
.m.PATCH {{ background: #7c3aed; }} .m.DELETE {{ background: #b91c1c; }}
.cover {{ height: 250mm; display: flex; flex-direction: column; justify-content: center; text-align: center; break-after: page; }}
.cover .title {{ font-size: 25pt; font-weight: bold; color: #1e3a8a; margin-bottom: 10px; }}
.cover .sub {{ font-size: 14pt; color: #374151; margin-bottom: 60px; }}
.cover table {{ width: 85%; margin: 0 auto; font-size: 12pt; }}
.cover td {{ border: none; padding: 6px; }}
.cover td:first-child {{ font-weight: bold; text-align: right; width: 40%; white-space: nowrap; }}
.wide {{ page: wide; break-before: page; break-after: page; }}
.wide svg {{ width: 100%; height: auto; max-height: 170mm; }}
.shot {{ width: 100%; border: 1px solid #d1d5db; margin: 4px 0 10px; }}
.caption {{ font-size: 9pt; color: #4b5563; text-align: center; margin-top: -6px; }}
.newpage {{ break-before: page; }}
</style></head><body>

<section class="cover">
  <div class="title">Web Service Development for<br>an E-Commerce System</div>
  <div class="sub">Assignment 2 &mdash; Node.js, Express and PostgreSQL</div>
  <table>
    <tr><td>Student name:</td><td>{STUDENT_NAME}</td></tr>
    <tr><td>Course:</td><td>{COURSE_NAME}</td></tr>
    <tr><td>Date of submission:</td><td>{SUBMISSION_DATE}</td></tr>
    {git_row}
  </table>
</section>

<h2>Contents</h2>
<ol>
  <li>Objective</li>
  <li>Requirement Analysis</li>
  <li>UML Deployment Diagram</li>
  <li>Database Design (ER Diagram)</li>
  <li>API Endpoints</li>
  <li>Design and Implementation Notes</li>
  <li>Frontend for Testing</li>
  <li>REST API Testing</li>
  <li>How to Run</li>
  <li>Course Material Applied</li>
  <li>Conclusion</li>
  <li>Annex A &mdash; Source Code</li>
</ol>

<h2>1. Objective</h2>
<p>The goal of this project is to design and build a <b>RESTful web service</b> for an e-commerce platform using
<b>Node.js</b> with the <b>Express</b> framework and a <b>PostgreSQL</b> database. The service manages customers,
employees, products (inventory) and orders. A customer's order is linked to the products it contains and,
optionally, to the employee who handled it.</p>
<p>All requests and responses use <b>JSON</b>. The service uses the correct HTTP methods (GET, POST, PUT, PATCH,
DELETE) and status codes (200, 201, 204, 400, 404, 409, 500). A simple browser interface is included for testing every
service, and the API is also tested automatically with <b>curl</b>.</p>
<p>This assignment continues Assignment 1 (the Java console e-commerce system): the same domain
(users, products of three categories, orders with order items) is now stored in a relational database and offered
over HTTP, so any client can use it.</p>

<h2>2. Requirement Analysis</h2>
<h3>2.1 Functional requirements</h3>
<table>
<tr><th>ID</th><th>Requirement</th><th>Endpoints</th></tr>
<tr><td>FR1</td><td>Add, update, list, view and delete customers</td><td><code>/api/customers</code></td></tr>
<tr><td>FR2</td><td>Manage employees and their roles (manager, sales, warehouse, support)</td><td><code>/api/employees</code>, <code>PATCH /:id {{ role }}</code></td></tr>
<tr><td>FR3</td><td>Add new products, update inventory, list and remove products</td><td><code>/api/products</code>, <code>PATCH /:id {{ stockQuantity }}</code></td></tr>
<tr><td>FR4</td><td>Add new orders, view order details and calculate totals</td><td><code>/api/orders</code>, <code>GET /:id</code>, <code>GET /:id/total</code></td></tr>
<tr><td>FR5</td><td>Place an order associated with a customer and with products (and optionally the handling employee); stock decreases</td><td><code>POST /api/orders</code></td></tr>
<tr><td>FR6</td><td>Change order status and cancel an order (items return to stock)</td><td><code>PATCH /api/orders/:id {{ status }}</code></td></tr>
<tr><td>FR7</td><td>Provide a simple interface for testing the services</td><td><code>public/</code> served at <code>/</code></td></tr>
</table>

<h3>2.2 Non-functional requirements</h3>
<ul>
  <li><b>JSON</b> request and response bodies; errors are returned as <code>{{ "error": "message" }}</code>.</li>
  <li><b>Correct HTTP semantics</b>: 201 on create, 204 on delete, 404 for missing records, 400 for invalid input, 409 for conflicts.</li>
  <li><b>Data integrity</b>: primary/foreign keys, UNIQUE and CHECK constraints in the database; placing an order is a single transaction.</li>
  <li><b>Security</b>: all SQL uses parameterised queries (no SQL injection); the database password is kept in <code>.env</code>, which is not committed to Git.</li>
  <li><b>Maintainability</b>: code is split into routes, database access, validation and error-handling modules.</li>
</ul>

<h3>2.3 Entities and data</h3>
<table>
<tr><th>Entity</th><th>Main attributes</th><th>Rules</th></tr>
<tr><td>Customer</td><td>id, name, email, phone, address, created_at</td><td>email unique; cannot be deleted while having orders</td></tr>
<tr><td>Employee</td><td>id, name, email, role, salary, hired_at</td><td>role is one of 4 values; salary &ge; 0</td></tr>
<tr><td>Product</td><td>id, name, category, price, stock_quantity, description</td><td>category: book / electronics / clothing; price &ge; 0; stock &ge; 0</td></tr>
<tr><td>Order</td><td>id, customer_id, employee_id, order_date, status, total_amount</td><td>belongs to exactly one customer; status pending / shipped / delivered / cancelled</td></tr>
<tr><td>Order item</td><td>order_id, product_id, quantity, unit_price</td><td>quantity &gt; 0; unit price copied at purchase time</td></tr>
</table>

<section class="wide">
<h2>3. UML Deployment Diagram</h2>
{svg("deployment-diagram.svg")}
</section>

<h3>3.1 Explanation</h3>
<ul>
<li><b>Client PC</b> &ndash; the web browser runs the test interface (<code>index.html</code>, <code>app.js</code>, <code>style.css</code>),
which sends HTTP requests with <code>fetch()</code>. The curl script and the <code>.http</code> file are other clients of the same API.</li>
<li><b>Application Server</b> &ndash; the Node.js runtime executes the Express application. It listens on port 3000, serves the
static frontend files and handles the REST API under <code>/api</code>. Configuration (port and database settings) comes from <code>.env</code>.</li>
<li><b>Database Server</b> &ndash; PostgreSQL stores the data in the <code>ecommerce_db</code> database with five tables.</li>
<li><b>Communication paths</b> &ndash; Browser &harr; Node.js uses HTTP with JSON bodies; Node.js &harr; PostgreSQL uses TCP/IP on port 5432
through the <code>pg</code> driver and a connection pool. Many clients (1..*) can use one service.</li>
</ul>

<section class="wide">
<h2>4. Database Design (ER Diagram)</h2>
{svg("er-diagram.svg")}
</section>

<h3>4.1 Why PostgreSQL</h3>
<p>The data is strongly related (an order references a customer, an employee and several products), so a relational
database fits well. PostgreSQL enforces these relationships with foreign keys and supports <b>transactions</b> and
<b>row locking</b>, which are needed to place orders safely when stock is limited.</p>

<h3>4.2 Relationships</h3>
<table>
<tr><th>Relationship</th><th>Cardinality</th><th>Implementation</th><th>On delete</th></tr>
<tr><td>Customer places Order</td><td>1 : 0..*</td><td><code>orders.customer_id</code> NOT NULL FK</td><td>RESTRICT &ndash; order history is protected</td></tr>
<tr><td>Employee handles Order</td><td>0..1 : 0..*</td><td><code>orders.employee_id</code> nullable FK</td><td>SET NULL &ndash; the order stays</td></tr>
<tr><td>Order contains Order item</td><td>1 : 1..*</td><td><code>order_items.order_id</code> FK, part of PK</td><td>CASCADE &ndash; items belong to the order</td></tr>
<tr><td>Product appears in Order item</td><td>1 : 0..*</td><td><code>order_items.product_id</code> FK, part of PK</td><td>RESTRICT &ndash; sold products cannot vanish</td></tr>
</table>
<p>Orders and products have a <b>many-to-many</b> relationship (one order has many products and one product is in many
orders). It is resolved with the junction table <code>order_items</code>, whose composite primary key
<code>(order_id, product_id)</code> prevents the same product from appearing twice in one order. The table also stores the
<code>quantity</code> and the <code>unit_price</code> at the moment of purchase, so later price changes do not change old orders.</p>

<h2 class="newpage">5. API Endpoints</h2>
<p>Base URL: <code>http://localhost:3000</code>. Bodies are JSON (<code>Content-Type: application/json</code>); <code>?</code> marks an optional field.</p>
{endpoint_table()}

<h3>5.1 HTTP status codes used</h3>
<table>
<tr><th>Code</th><th>Meaning in this service</th></tr>
<tr><td>200 OK</td><td>Successful read or update; the body contains the record(s).</td></tr>
<tr><td>201 Created</td><td>Record created; the body contains the saved record.</td></tr>
<tr><td>204 No Content</td><td>Record deleted; no body.</td></tr>
<tr><td>400 Bad Request</td><td>Invalid JSON, missing/invalid fields, invalid id or a value breaking a CHECK rule.</td></tr>
<tr><td>404 Not Found</td><td>The record (or route) does not exist.</td></tr>
<tr><td>409 Conflict</td><td>Duplicate email, not enough stock, deleting a record that other records use, cancelling a closed order.</td></tr>
<tr><td>500 Internal Server Error</td><td>Unexpected error (logged on the server, details not sent to the client).</td></tr>
</table>

<h3>5.2 Example: placing an order</h3>
<pre>POST /api/orders
Content-Type: application/json

{{ "customerId": 2, "employeeId": 2,
  "items": [ {{ "productId": 5, "quantity": 2 }}, {{ "productId": 2, "quantity": 1 }} ] }}</pre>
<p>Response <b>201 Created</b>. The server calculates the total from the database
prices (2 &times; 18 000 + 1 &times; 15 000 = 51 000):</p>
<pre>{html.escape(example_order)}</pre>

<h2>6. Design and Implementation Notes</h2>
<h3>6.1 Project structure</h3>
<pre>ecommerce-web-service/
├── db/schema.sql, seed.sql        tables, constraints and sample data
├── scripts/init-db.js             creates the database and runs the SQL files
├── src/
│   ├── server.js                  loads .env, checks DB connection, starts HTTP server
│   ├── app.js                     Express app: JSON parser, static files, routes, error handlers
│   ├── db.js                      PostgreSQL connection pool
│   ├── routes/                    customers.js, employees.js, products.js, orders.js
│   └── utils/validation.js        validation helpers, parseId, sendDbError
├── public/                        test frontend (index.html, app.js, style.css)
└── tests/                         api-test.sh (curl), api.http (HTTP client)</pre>
<p><code>app.js</code> (the Express application) is separate from <code>server.js</code> (starting it), so the configuration of the
application is in one place and starting/stopping is in another. Each resource has its own <b>router</b> mounted under
<code>/api/&lt;resource&gt;</code> with <code>app.use()</code>.</p>

<h3>6.2 Request flow and error handling</h3>
<p>Request &rarr; <code>express.json()</code> parses the body &rarr; the route handler checks the id with <code>parseId()</code>
(a non-numeric id gives 404) and the body with <code>validate(body, partial)</code>, which returns an error message or <code>null</code>
(400) &rarr; it runs a SQL query through the pool &rarr; it sends a JSON response with a status code.
Every handler has its own <code>try/catch</code>, as in the course examples. The <code>catch</code> calls <code>sendDbError()</code>,
which maps PostgreSQL error codes to HTTP status codes: <code>23505</code> unique violation &rarr; 409,
<code>23001</code>/<code>23503</code> foreign key / restrict &rarr; 409, <code>23514</code> check violation &rarr; 400, anything else &rarr; 500.
At the end of <code>app.js</code> a middleware returns 404 for unknown <code>/api</code> routes, and an error middleware returns
400 &quot;Invalid JSON&quot; for a malformed body.</p>

<h3>6.3 Database access</h3>
<ul>
<li><b>Connection pool</b> (<code>pg.Pool</code>): a few connections are opened once and reused by all requests, which is much faster than connecting on every request. <code>pool.on('error')</code> logs errors of idle connections so the server does not crash.</li>
<li><b>Parameterised queries</b>: values are passed as <code>$1, $2, ...</code> separately from the SQL text, so user input can never change the SQL command (protection against SQL injection).</li>
<li><b>RETURNING *</b> lets INSERT/UPDATE return the saved row in the same query, so the client gets the stored data (with id and defaults).</li>
<li><b>Type parsers</b>: <code>NUMERIC</code> values are returned as JavaScript numbers, and <code>DATE</code> values as <code>YYYY-MM-DD</code> strings to avoid time-zone shifts.</li>
</ul>

<h3>6.4 Placing an order safely (transaction)</h3>
<p><code>POST /api/orders</code> performs several steps that must succeed or fail together, so it takes <b>one</b> client from the pool and runs:</p>
<ol>
<li><code>BEGIN</code>; check that the customer (and employee, if given) exist &rarr; otherwise 404.</li>
<li>For every product: <code>SELECT ... FOR UPDATE</code> locks the product row, then the stock is checked &rarr; otherwise 409.
Products are locked in id order so that two concurrent orders cannot deadlock.</li>
<li>The total is calculated from the <b>database prices</b> (the client cannot choose a price), the order row is inserted, then each
<code>order_items</code> row is inserted and the product stock is reduced.</li>
<li><code>COMMIT</code>. On any error <code>ROLLBACK</code> undoes everything, and <code>finally</code> always releases the client back to the pool.</li>
</ol>
<p>Because of the row lock, two customers cannot both buy the last item. Duplicate products in the request are merged into one line.
Setting the status to <code>cancelled</code> uses a transaction in the same way to return all quantities to stock.</p>

<h3>6.5 Partial updates with PATCH</h3>
<p>PUT sends all fields, PATCH only the changed ones. PATCH uses <code>COALESCE</code>, the same technique as in the course:
<code>UPDATE products SET name = COALESCE($1, name), ..., stock_quantity = COALESCE($5, stock_quantity) WHERE id = $6 RETURNING *</code>.
A field that is not sent is passed as <code>NULL</code> and keeps its old value. Updating the inventory is therefore
<code>PATCH /api/products/:id</code> with <code>{{ "stockQuantity": 13 }}</code>; the CHECK constraint <code>stock_quantity &gt;= 0</code>
and the validation reject negative stock. An empty PATCH body gives 400.</p>

<h3>6.6 Validation in two layers</h3>
<p>The API validates input first (<code>validation.js</code>) to return clear messages such as <i>"email must be a valid email address"</i>.
The database constraints (<code>NOT NULL</code>, <code>UNIQUE</code>, <code>CHECK</code>, foreign keys) are a second safety layer, which also
protects the data if it is changed by another program.</p>

<h3>6.7 Design decisions</h3>
<ul>
<li><b>PUT vs PATCH</b>: PUT replaces all editable fields; PATCH changes only the sent fields (role of an employee, stock of a product, status of an order). No extra action URLs are needed.</li>
<li><b>Cancel instead of delete for orders</b>: orders are business records, so they are cancelled (<code>PATCH /:id</code> with <code>{{ "status": "cancelled" }}</code>) and stock is restored, but the history is kept.</li>
<li><b>Configuration in .env</b>: the database password is not in the source code; <code>.env.example</code> documents the settings.</li>
<li><b>No ORM</b>: SQL is written directly with <code>pg</code>, which keeps every database operation visible and easy to explain.</li>
</ul>

<h2 class="newpage">7. Frontend for Testing</h2>
<p>Express serves <code>public/</code> at <code>http://localhost:3000/</code>. The page is written in plain HTML, CSS and JavaScript.
Every action calls the API with <code>fetch()</code>, and the <b>"Last API call"</b> panel shows the method, URL, status code and the
JSON response, so the page also works as an API test tool. As in the course examples, the tables use <b>event delegation</b>
(one listener on the table body, the row is found with <code>closest()</code> and <code>data-id</code>), and API errors are shown
in an error box on the page (<code>showError</code>) instead of <code>alert()</code>. The search boxes call <code>?name=</code> while
typing. User data is HTML-escaped before it is shown, to prevent script injection.</p>
<img class="shot" src="screenshots/products.png">
<p class="caption">Products tab: add/edit form, category filter, inventory update and delete buttons.</p>
<img class="shot" src="screenshots/place-order.png">
<p class="caption">Place Order tab: choose a customer, optional employee and products; the total preview is recalculated on the server.</p>
<img class="shot" src="screenshots/orders.png">
<p class="caption">Orders tab: list of orders, details with items, status change, cancel and total recalculation.</p>

<h2 class="newpage">8. REST API Testing</h2>
<p>Three ways of testing were used:</p>
<ul>
<li><b>curl</b> &ndash; <code>tests/api-test.sh</code> sends 48 requests that cover every endpoint, including error cases
(invalid input, duplicates, missing records, insufficient stock, deleting referenced records). Each request is checked against the
expected status code. Run with <code>npm run test:api</code> on a freshly initialised database.</li>
<li><b>HTTP client</b> &ndash; <code>tests/api.http</code> contains ready requests for the IntelliJ HTTP Client / VS Code REST Client.</li>
<li><b>Browser interface</b> &ndash; manual testing through the frontend (section 7).</li>
</ul>
<p>Result of the curl test run (all <b>48 tests passed</b>; long responses are shortened to 400 characters):</p>
<pre>{html.escape(test_output)}</pre>

<h2>9. How to Run</h2>
<ol>
<li>Install Node.js (20.12 or newer) and PostgreSQL.</li>
<li>Copy <code>.env.example</code> to <code>.env</code> and enter the PostgreSQL password (and port, if not 5432).</li>
<li><code>npm install</code> &ndash; installs <code>express</code> and <code>pg</code>.</li>
<li><code>npm run db:init</code> &ndash; creates <code>ecommerce_db</code>, the tables and the sample data.</li>
<li><code>npm start</code> &ndash; then open <code>http://localhost:3000</code> in the browser.</li>
<li><code>npm run test:api</code> (in Git Bash, in a second terminal) &ndash; runs the curl tests.</li>
</ol>
<p><b>Running in production with PM2</b> (course module 6, &sect;8): <code>npm install -g pm2</code>, then
<code>pm2 start src/server.js --name ecommerce</code>, <code>pm2 list</code>, <code>pm2 logs ecommerce</code>, <code>pm2 restart ecommerce</code>.
PM2 restarts the service automatically if it crashes.</p>

<h2>10. Course Material Applied</h2>
<p>The project is built with the tools and techniques of the ICT course (modules 6 and 7 of the course repository):</p>
<table>
<tr><th>Course topic</th><th>Where it is used in this project</th></tr>
<tr><td>Module 6 &sect;1.2 &ndash; three-tier architecture</td><td>Browser (presentation) &rarr; Node.js/Express (application) &rarr; PostgreSQL (data); section 3.</td></tr>
<tr><td>Module 6 &sect;1.3 &ndash; UML deployment diagram</td><td>Nodes, execution environments, artifacts and communication paths (HTTP :3000, TCP :5432); section 3.</td></tr>
<tr><td>Module 6 &sect;4 &ndash; REST API with Express</td><td>Resource URLs, GET/POST/PUT/PATCH/DELETE, <code>express.json()</code>, <code>req.params</code>, <code>req.query</code>, status codes 200/201/204/400/404/409/500.</td></tr>
<tr><td>Module 6 &sect;4 &ndash; testing with curl and HTTP Client</td><td><code>tests/api-test.sh</code> (48 curl checks) and <code>tests/api.http</code> (IntelliJ HTTP Client).</td></tr>
<tr><td>Module 6 &sect;5 &ndash; frontend with fetch()</td><td><code>express.static('public')</code>, <code>fetch()</code> with JSON, event delegation, error box on the page.</td></tr>
<tr><td>Module 6 &sect;7 &ndash; Node.js + PostgreSQL</td><td><code>pg.Pool</code>, <code>pool.on('error')</code>, parameterised <code>$1</code> queries, <code>RETURNING *</code>, <code>COALESCE</code> for PATCH, <code>parseId()</code>, <code>try/catch</code> with <code>sendDbError()</code>, PostgreSQL error codes.</td></tr>
<tr><td>Module 6 &sect;8 &ndash; PM2</td><td>Running the service as a managed process; section 9.</td></tr>
<tr><td>Module 7 &ndash; networking</td><td>Client&ndash;server model, ports (3000 for HTTP, 5432 for PostgreSQL) and TCP connections between the tiers.</td></tr>
</table>
<p>A few things go slightly beyond the course examples, because the assignment has more resources and an order process:
the routes are split into files with <code>express.Router()</code>, placing and cancelling an order use a SQL transaction
(<code>BEGIN</code>/<code>COMMIT</code>/<code>ROLLBACK</code> with <code>SELECT ... FOR UPDATE</code>), settings are read from a
<code>.env</code> file with <code>process.loadEnvFile()</code>, and the frontend escapes HTML before showing user data.</p>

<h2>11. Conclusion</h2>
<p>A RESTful e-commerce web service was built with Node.js, Express and PostgreSQL. It provides complete CRUD operations for customers,
employees and products, inventory updates, and order management in which every order is linked to a customer, its products and
optionally an employee. The relational design with foreign keys, a junction table for the many-to-many relation between orders and
products, and CHECK/UNIQUE constraints keeps the data consistent. Placing and cancelling orders run inside transactions with row
locks, so stock is always correct even with concurrent requests. The service follows REST conventions with JSON and meaningful HTTP
status codes, and it was verified with 48 automated curl tests, an HTTP-client file and a browser interface.</p>
<p>Possible improvements: authentication (e.g. JWT) with role-based permissions for employees, pagination for long lists, hashing a
customer password for a login feature, and automated tests with a test framework such as Jest and Supertest.</p>

<section class="newpage">
<h2>Annex A &mdash; Source Code</h2>
{git_annex}
{code_annex()}
</section>
</body></html>
"""

(DOCS / "report.html").write_text(page, encoding="utf-8")
print("wrote", DOCS / "report.html")
