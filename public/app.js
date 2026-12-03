// Simple frontend for testing the REST API. Every call goes through api(),
// which also shows the request and the JSON response in the "Last API call" panel.

const $ = (selector) => document.querySelector(selector);
const money = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

async function api(method, url, body) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(url, options);
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;

  const cls = response.ok ? 'status-ok' : 'status-err';
  $('#log-request').innerHTML = `${method} ${escapeHtml(url)} &rarr; <span class="${cls}">${response.status} ${escapeHtml(response.statusText)}</span>`
    + (body !== undefined ? `<br><span class="muted">Request body: ${escapeHtml(JSON.stringify(body))}</span>` : '');
  $('#log-response').textContent = data === null ? '(no content)' : JSON.stringify(data, null, 2);

  if (!response.ok) {
    throw new Error(data?.error || `HTTP ${response.status}`);
  }
  return data;
}

// Runs an action and shows an alert if the API returned an error.
async function run(action) {
  try {
    await action();
  } catch (err) {
    alert(err.message);
  }
}

function formData(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  for (const key of Object.keys(data)) {
    if (data[key] === '') delete data[key];
  }
  return data;
}

// ---------------- Tabs ----------------
document.querySelectorAll('#tabs button').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('#tabs button, .tab').forEach((el) => el.classList.remove('active'));
    button.classList.add('active');
    $('#' + button.dataset.tab).classList.add('active');
    loaders[button.dataset.tab]();
  });
});

// ---------------- Generic CRUD wiring ----------------
// Customers, employees and products work the same way: a form (add / edit) and a table (list / delete).
function setupCrud({ name, url, form, title, toPayload, fillForm }) {
  const formEl = $(form);

  formEl.addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      const data = formData(formEl);
      const id = data.id;
      const payload = toPayload(data);
      if (id) {
        await api('PUT', `${url}/${id}`, payload);
      } else {
        await api('POST', url, payload);
      }
      resetForm();
      await loaders[name + 's']();
    });
  });

  function resetForm() {
    formEl.reset();
    formEl.elements.id.value = '';
    $(title).textContent = `Add ${name}`;
  }
  document.querySelector(`[data-reset="${name}"]`).addEventListener('click', resetForm);

  return {
    edit(record) {
      fillForm(formEl, record);
      formEl.elements.id.value = record.id;
      $(title).textContent = `Edit ${name} #${record.id}`;
    },
    remove(id) {
      if (!confirm(`Delete ${name} #${id}?`)) return;
      run(async () => {
        await api('DELETE', `${url}/${id}`);
        await loaders[name + 's']();
      });
    },
  };
}

// ---------------- Customers ----------------
const customers = setupCrud({
  name: 'customer', url: '/api/customers', form: '#customer-form', title: '#customer-form-title',
  toPayload: (d) => ({ name: d.name, email: d.email, phone: d.phone, address: d.address }),
  fillForm: (f, c) => { f.name.value = c.name; f.email.value = c.email; f.phone.value = c.phone || ''; f.address.value = c.address || ''; },
});

async function loadCustomers() {
  const list = await api('GET', '/api/customers');
  window.customerList = list;
  $('#customers-body').innerHTML = list.map((c) => `
    <tr><td>${c.id}</td><td>${escapeHtml(c.name)}</td><td>${escapeHtml(c.email)}</td>
      <td>${escapeHtml(c.phone)}</td><td>${escapeHtml(c.address)}</td>
      <td><button class="small secondary" onclick="customers.edit(customerList.find(x => x.id === ${c.id}))">Edit</button>
          <button class="small secondary" onclick="showCustomerOrders(${c.id})">Orders</button>
          <button class="small danger" onclick="customers.remove(${c.id})">Delete</button></td></tr>`).join('');
}

function showCustomerOrders(id) {
  run(() => api('GET', `/api/customers/${id}/orders`));
}

// ---------------- Employees ----------------
const employees = setupCrud({
  name: 'employee', url: '/api/employees', form: '#employee-form', title: '#employee-form-title',
  toPayload: (d) => ({ name: d.name, email: d.email, role: d.role, salary: Number(d.salary) }),
  fillForm: (f, e) => { f.name.value = e.name; f.email.value = e.email; f.role.value = e.role; f.salary.value = e.salary; },
});

async function loadEmployees() {
  const roles = await api('GET', '/api/employees/roles');
  const roleOptions = (selected) => roles.map((r) => `<option ${r === selected ? 'selected' : ''}>${r}</option>`).join('');
  document.querySelectorAll('.role-select').forEach((s) => { if (!s.options.length) s.innerHTML = roleOptions(); });

  const list = await api('GET', '/api/employees');
  window.employeeList = list;
  $('#employees-body').innerHTML = list.map((e) => `
    <tr><td>${e.id}</td><td>${escapeHtml(e.name)}</td><td>${escapeHtml(e.email)}</td>
      <td><select onchange="changeRole(${e.id}, this.value)">${roleOptions(e.role)}</select></td>
      <td class="num">${money(e.salary)}</td><td>${String(e.hired_at).slice(0, 10)}</td>
      <td><button class="small secondary" onclick="employees.edit(employeeList.find(x => x.id === ${e.id}))">Edit</button>
          <button class="small danger" onclick="employees.remove(${e.id})">Delete</button></td></tr>`).join('');
}

function changeRole(id, role) {
  run(async () => {
    await api('PATCH', `/api/employees/${id}/role`, { role });
    await loadEmployees();
  });
}

// ---------------- Products ----------------
const products = setupCrud({
  name: 'product', url: '/api/products', form: '#product-form', title: '#product-form-title',
  toPayload: (d) => ({ name: d.name, category: d.category, price: Number(d.price), stockQuantity: Number(d.stockQuantity), description: d.description }),
  fillForm: (f, p) => { f.name.value = p.name; f.category.value = p.category; f.price.value = p.price; f.stockQuantity.value = p.stock_quantity; f.description.value = p.description || ''; },
});

async function loadProducts() {
  const category = $('#product-filter').value;
  const list = await api('GET', '/api/products' + (category ? `?category=${category}` : ''));
  window.productList = list;
  $('#products-body').innerHTML = list.map((p) => `
    <tr><td>${p.id}</td><td>${escapeHtml(p.name)}</td><td>${p.category}</td>
      <td class="num">${money(p.price)}</td><td class="num">${p.stock_quantity}</td>
      <td><input type="number" step="1" value="1" id="stock-change-${p.id}">
          <button class="small secondary" onclick="changeStock(${p.id}, 1)">Add</button>
          <button class="small secondary" onclick="changeStock(${p.id}, -1)">Remove</button></td>
      <td><button class="small secondary" onclick="products.edit(productList.find(x => x.id === ${p.id}))">Edit</button>
          <button class="small danger" onclick="products.remove(${p.id})">Delete</button></td></tr>`).join('');
}
$('#product-filter').addEventListener('change', () => run(loadProducts));

function changeStock(id, sign) {
  const amount = Number($(`#stock-change-${id}`).value);
  run(async () => {
    await api('PATCH', `/api/products/${id}/stock`, { change: sign * amount });
    await loadProducts();
  });
}

// ---------------- Orders ----------------
async function loadOrders() {
  const list = await api('GET', '/api/orders');
  $('#orders-body').innerHTML = list.map((o) => `
    <tr><td>${o.id}</td><td>${escapeHtml(o.customer_name)}</td><td>${escapeHtml(o.employee_name) || '<span class="muted">-</span>'}</td>
      <td>${new Date(o.order_date).toLocaleString()}</td><td><span class="badge ${o.status}">${o.status}</span></td>
      <td class="num">${money(o.total_amount)}</td>
      <td><button class="small secondary" onclick="showOrder(${o.id})">Details</button></td></tr>`).join('');
}

function showOrder(id) {
  run(async () => {
    const o = await api('GET', `/api/orders/${id}`);
    const closed = o.status === 'cancelled';
    $('#order-details').innerHTML = `
      <h2>Order #${o.id} <span class="badge ${o.status}">${o.status}</span></h2>
      <p><b>Customer:</b> ${escapeHtml(o.customer_name)} (${escapeHtml(o.customer_email)})<br>
         <b>Handled by:</b> ${escapeHtml(o.employee_name) || '-'}<br>
         <b>Date:</b> ${new Date(o.order_date).toLocaleString()}</p>
      <table><thead><tr><th>Product</th><th>Qty</th><th>Unit</th><th>Line total</th></tr></thead><tbody>
        ${o.items.map((i) => `<tr><td>${escapeHtml(i.product_name)}</td><td>${i.quantity}</td>
          <td class="num">${money(i.unit_price)}</td><td class="num">${money(i.line_total)}</td></tr>`).join('')}
      </tbody></table>
      <p class="total"><b>Total: ${money(o.total_amount)} KZT</b></p>
      <div class="actions">
        <button class="small secondary" onclick="run(() => api('GET', '/api/orders/${o.id}/total'))">Recalculate total</button>
        ${closed ? '' : `
        <select class="small" id="status-select">
          ${['pending', 'shipped', 'delivered'].map((s) => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
        <button class="small" onclick="changeStatus(${o.id})">Set status</button>
        ${o.status === 'delivered' ? '' : `<button class="small danger" onclick="cancelOrder(${o.id})">Cancel order</button>`}`}
      </div>`;
  });
}

function changeStatus(id) {
  run(async () => {
    await api('PATCH', `/api/orders/${id}/status`, { status: $('#status-select').value });
    await loadOrders();
    showOrder(id);
  });
}

function cancelOrder(id) {
  if (!confirm(`Cancel order #${id}? Items will be returned to stock.`)) return;
  run(async () => {
    await api('POST', `/api/orders/${id}/cancel`);
    await loadOrders();
    showOrder(id);
  });
}

// ---------------- Place order ----------------
let orderProducts = [];

async function loadPlaceOrder() {
  const [customerList, employeeList, productList] = await Promise.all([
    api('GET', '/api/customers'), api('GET', '/api/employees'), api('GET', '/api/products'),
  ]);
  orderProducts = productList;
  $('#order-customer').innerHTML = customerList.map((c) => `<option value="${c.id}">${c.id} - ${escapeHtml(c.name)}</option>`).join('');
  $('#order-employee').innerHTML = '<option value="">(none)</option>'
    + employeeList.map((e) => `<option value="${e.id}">${e.id} - ${escapeHtml(e.name)} (${e.role})</option>`).join('');
  $('#order-lines').innerHTML = '';
  addOrderLine();
}

function addOrderLine() {
  const row = document.createElement('tr');
  row.innerHTML = `
    <td><select class="line-product">${orderProducts.map((p) =>
      `<option value="${p.id}">${escapeHtml(p.name)} (stock ${p.stock_quantity})</option>`).join('')}</select></td>
    <td class="num line-price"></td>
    <td><input type="number" class="line-qty" min="1" step="1" value="1"></td>
    <td class="num line-total"></td>
    <td><button type="button" class="small secondary">&times;</button></td>`;
  row.querySelector('button').addEventListener('click', () => { row.remove(); updateOrderTotal(); });
  row.querySelectorAll('select, input').forEach((el) => el.addEventListener('input', updateOrderTotal));
  $('#order-lines').appendChild(row);
  updateOrderTotal();
}

// The total shown here is only a preview; the server calculates the real total from database prices.
function updateOrderTotal() {
  let total = 0;
  document.querySelectorAll('#order-lines tr').forEach((row) => {
    const product = orderProducts.find((p) => p.id === Number(row.querySelector('.line-product').value));
    const qty = Number(row.querySelector('.line-qty').value) || 0;
    const line = product ? product.price * qty : 0;
    row.querySelector('.line-price').textContent = product ? money(product.price) : '';
    row.querySelector('.line-total').textContent = money(line);
    total += line;
  });
  $('#order-total').textContent = money(total);
}

$('#add-line').addEventListener('click', addOrderLine);

$('#order-form').addEventListener('submit', (event) => {
  event.preventDefault();
  run(async () => {
    const items = [...document.querySelectorAll('#order-lines tr')].map((row) => ({
      productId: Number(row.querySelector('.line-product').value),
      quantity: Number(row.querySelector('.line-qty').value),
    }));
    const employeeId = $('#order-employee').value;
    const order = await api('POST', '/api/orders', {
      customerId: Number($('#order-customer').value),
      employeeId: employeeId ? Number(employeeId) : undefined,
      items,
    });
    alert(`Order #${order.id} placed. Total: ${money(order.total_amount)} KZT`);
    await loadPlaceOrder();
  });
});

// ---------------- Start ----------------
const loaders = {
  customers: () => run(loadCustomers),
  employees: () => run(loadEmployees),
  products: () => run(loadProducts),
  orders: () => run(loadOrders),
  'place-order': () => run(loadPlaceOrder),
};
$('#customers-refresh').addEventListener('click', loaders.customers);
$('#employees-refresh').addEventListener('click', loaders.employees);
$('#orders-refresh').addEventListener('click', loaders.orders);

run(loadEmployees); // fills the role dropdown in the employee form
// Open the tab named in the URL, e.g. http://localhost:3000/#orders
const startTab = document.querySelector(`#tabs button[data-tab="${location.hash.slice(1)}"]`);
if (startTab) {
  startTab.click();
} else {
  loaders.customers();
}
