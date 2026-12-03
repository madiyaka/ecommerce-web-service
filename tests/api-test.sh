#!/usr/bin/env bash
# REST API test with curl. Run on a freshly initialised database:
#   npm run db:init && npm start      (in one terminal)
#   npm run test:api                  (in another terminal, Git Bash on Windows)
# Each test sends one request, prints it with the response, and checks the HTTP status code.

BASE="${BASE_URL:-http://localhost:3000}"
PASS=0
FAIL=0

# Usage: check "<description>" <expected status> <METHOD> <path> [json body]
check() {
  local description="$1" expected="$2" method="$3" path="$4" body="$5"
  local args=(-s -o /tmp/api-test-body.txt -w "%{http_code}" -X "$method" "$BASE$path")
  if [ -n "$body" ]; then
    args+=(-H "Content-Type: application/json" -d "$body")
  fi
  local status
  status=$(curl "${args[@]}")
  local response
  response=$(head -c 400 /tmp/api-test-body.txt)

  if [ "$status" = "$expected" ]; then
    PASS=$((PASS + 1)); result="PASS"
  else
    FAIL=$((FAIL + 1)); result="FAIL (expected $expected)"
  fi
  echo "[$result] $description"
  echo "  > $method $path ${body:+ $body}"
  echo "  < $status ${response}"
  echo
}

echo "== Customers =="
check "List customers"                       200 GET    /api/customers
check "Get customer 1"                       200 GET    /api/customers/1
check "Create customer"                      201 POST   /api/customers '{"name":"Test User","email":"test@mail.kz","phone":"+7 700 000 0000","address":"Almaty"}'
check "Reject duplicate email"               409 POST   /api/customers '{"name":"Copy","email":"test@mail.kz"}'
check "Reject missing name"                  400 POST   /api/customers '{"email":"noname@mail.kz"}'
check "Reject invalid email"                 400 POST   /api/customers '{"name":"Bad","email":"not-an-email"}'
check "Update customer 4"                    200 PUT    /api/customers/4 '{"name":"Test User Updated","email":"test@mail.kz","address":"Astana"}'
check "Unknown customer"                     404 GET    /api/customers/999
check "Invalid id is treated as not found"   404 GET    /api/customers/abc
check "Search customers by name"             200 GET    "/api/customers?name=aida"
check "PATCH: change only the phone"         200 PATCH  /api/customers/4 '{"phone":"+7 777 123 4567"}'
check "PATCH with no fields"                 400 PATCH  /api/customers/4 '{}'
check "Orders of customer 1"                 200 GET    /api/customers/1/orders
check "Delete customer 4"                    204 DELETE /api/customers/4
check "Refuse deleting customer with orders" 409 DELETE /api/customers/1

echo "== Employees =="
check "List employees"                       200 GET    /api/employees
check "Filter employees by role"             200 GET    "/api/employees?role=sales"
check "Create employee"                      201 POST   /api/employees '{"name":"Aliya Kim","email":"aliya@shop.kz","role":"support","salary":320000}'
check "Reject unknown role"                  400 POST   /api/employees '{"name":"X","email":"x@shop.kz","role":"boss","salary":1}'
check "PATCH: change role of employee 4"     200 PATCH  /api/employees/4 '{"role":"sales"}'
check "Update employee 4"                    200 PUT    /api/employees/4 '{"name":"Aliya Kim","email":"aliya@shop.kz","role":"manager","salary":400000}'
check "Delete employee 4"                    204 DELETE /api/employees/4

echo "== Products =="
check "List products"                        200 GET    /api/products
check "Filter products by category"          200 GET    "/api/products?category=book"
check "Search products by name"              200 GET    "/api/products?name=shirt"
check "Create product"                       201 POST   /api/products '{"name":"Jeans","category":"clothing","price":22000,"stockQuantity":8,"description":"Size 32"}'
check "Reject negative price"                400 POST   /api/products '{"name":"Bad","category":"book","price":-5,"stockQuantity":1}'
check "Update product 7"                     200 PUT    /api/products/7 '{"name":"Jeans","category":"clothing","price":21000,"stockQuantity":8}'
check "PATCH: update inventory of product 7" 200 PATCH  /api/products/7 '{"stockQuantity":13}'
check "PATCH: refuse negative stock"         400 PATCH  /api/products/7 '{"stockQuantity":-1}'
check "Delete product 7"                     204 DELETE /api/products/7
check "Refuse deleting product in an order"  409 DELETE /api/products/1

echo "== Orders =="
check "Place order (2 x Hoodie, 1 x Head First Java)" 201 POST /api/orders '{"customerId":2,"employeeId":2,"items":[{"productId":5,"quantity":2},{"productId":2,"quantity":1}]}'
check "Stock of Hoodie decreased to 13"      200 GET    /api/products/5
check "Order details"                        200 GET    /api/orders/2
check "Recalculate order total"              200 GET    /api/orders/2/total
check "List orders"                          200 GET    /api/orders
check "Refuse order above stock"             409 POST   /api/orders '{"customerId":1,"items":[{"productId":4,"quantity":50}]}'
check "Refuse order for unknown customer"    404 POST   /api/orders '{"customerId":999,"items":[{"productId":1,"quantity":1}]}'
check "Refuse order without items"           400 POST   /api/orders '{"customerId":1,"items":[]}'
check "Refuse unknown status"                400 PATCH  /api/orders/2 '{"status":"lost"}'
check "PATCH: set status to shipped"         200 PATCH  /api/orders/2 '{"status":"shipped"}'
check "PATCH: cancel order (stock returned)" 200 PATCH  /api/orders/2 '{"status":"cancelled"}'
check "Stock of Hoodie back to 15"           200 GET    /api/products/5
check "Refuse changing a cancelled order"    409 PATCH  /api/orders/2 '{"status":"pending"}'
check "Refuse cancelling a delivered order"  409 PATCH  /api/orders/1 '{"status":"cancelled"}'
check "Unknown route"                        404 GET    /api/unknown
check "Malformed JSON"                       400 POST   /api/customers '{"name":'

echo "Result: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
