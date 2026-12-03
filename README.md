# E-Commerce Web Service (Node.js + Express + PostgreSQL)

ICT Assignment 2: a RESTful web service for an e-commerce platform. It manages customers, employees, products (inventory) and orders, and includes a browser interface for testing.

## Requirements

- Node.js 20.12 or newer
- PostgreSQL (tested with 18)

## Setup and run

1. Copy `.env.example` to `.env` and set `DB_PASSWORD` (and `DB_PORT` if your PostgreSQL is not on 5432).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create the database, tables and sample data (this also resets existing data):
   ```bash
   npm run db:init
   ```
4. Start the server, then open http://localhost:3000:
   ```bash
   npm start
   ```
5. Optional, run it with PM2 (restarts automatically after a crash):
   ```bash
   npm install -g pm2
   pm2 start src/server.js --name ecommerce
   pm2 logs ecommerce
   ```

## Testing the API

- **Browser:** http://localhost:3000. Every action shows the HTTP request, status code and JSON response in the "Last API call" panel. You can open a tab directly, e.g. `http://localhost:3000/#orders`.
- **curl:** run this in Git Bash while the server is running, after a fresh `npm run db:init`. It runs 48 checks:
  ```bash
  npm run test:api
  ```
- **HTTP client:** `tests/api.http` works with the IntelliJ HTTP Client and the VS Code REST Client.

## API overview

| Resource  | Endpoints |
|-----------|-----------|
| Customers | `GET/POST /api/customers` (`?name=` search), `GET/PUT/PATCH/DELETE /api/customers/:id`, `GET /api/customers/:id/orders` |
| Employees | `GET/POST /api/employees` (`?role=`), `GET/PUT/PATCH/DELETE /api/employees/:id` (PATCH `{ role }` changes the role), `GET /api/employees/roles` |
| Products  | `GET/POST /api/products` (`?name=`, `?category=`), `GET/PUT/PATCH/DELETE /api/products/:id` (PATCH `{ stockQuantity }` updates inventory) |
| Orders    | `GET/POST /api/orders`, `GET /api/orders/:id`, `GET /api/orders/:id/total`, `PATCH /api/orders/:id` (`{ status }`; `cancelled` returns stock) |

## Project structure

```
db/                 schema.sql (tables, constraints), seed.sql (sample data)
scripts/init-db.js  creates the database and runs the SQL files
src/server.js       entry point: loads .env, checks the DB, starts the server
src/app.js          Express app: JSON parsing, static files, routes, error handling
src/db.js           PostgreSQL connection pool
src/routes/         customers, employees, products, orders
src/utils/          validation.js (input checks, parseId, sendDbError)
public/             test frontend (HTML/CSS/JS)
tests/              api-test.sh (curl), api.http (HTTP client)
docs/               report, deployment diagram, ER diagram, screenshots, test output
```

## Report

`docs/MadiyarSeilkhan-assignment2-report.pdf`. To rebuild it, run `python docs/build_report.py`, then print `docs/report.html` to PDF in Edge or Chrome. Margins: default; headers and footers: off.
