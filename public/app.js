// Frontend for testing the REST API (plain HTML, CSS and JavaScript, as in Module 6).
// All requests use fetch(). Buttons in the tables are handled with event delegation:
// ONE listener on each table body finds the clicked button with closest() and reads its data-id.

const $ = (selector) => document.querySelector(selector);
const money = (n) => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// User data is escaped before it is put into innerHTML, so a name like "<script>" is shown as text.
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// Shows a message at the top of the page and hides it after 5 seconds.
const errorMsg = $('#error-msg');
let hideTimer;
const showError = (msg) => {
  errorMsg.textContent = msg;
  errorMsg.classList.add('visible');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => errorMsg.classList.remove('visible'), 5000);
};

// Sends a request to the API, shows it in the "Last API call" panel and returns the JSON data.
// If the server answers with an error status, the error message from the API is thrown.
async function api(method, url, body) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetch(url, options);
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  const cls = res.ok ? 'status-ok' : 'status-err';
  $('#log-request').innerHTML = `${method} ${escapeHtml(url)} &rarr; <span class="${cls}">${res.status} ${escapeHtml(res.statusText)}</span>`
    + (body !== undefined ? `<br><span class="muted">Request body: ${escapeHtml(JSON.stringify(body))}</span>` : '');
  $('#log-response').textContent = data === null ? '(no content)' : JSON.stringify(data, null, 2);

  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data;
}

// Runs an action and shows the error message if something fails.
async function run(action) {
  try {
    await action();
  } catch (err) {
    showError(err.message);
  }
}

// Calls fn only after the user stopped typing for 300 ms (debouncing), so not every key press sends a request.
function debounce(fn) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), 300);
  };
}

// ---------------- Tabs ----------------
document.querySelector('#tabs').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  document.querySelectorAll('#tabs button, .tab').forEach((el) => el.classList.remove('active'));
  button.classList.add('active');
  $('#' + button.dataset.tab).classList.add('active');
  loaders[button.dataset.tab]();
});

// ---------------- Generic add / edit form ----------------
// Customers, employees and products all have a form that adds (POST) or, after "Edit", replaces (PUT) a record.
function setupForm({ name, url, form, title, toPayload, fillForm, reload }) {
  const formEl = $(form);

  const resetForm = () => {
    formEl.reset();
    formEl.elements.id.value = '';
    $(title).textContent = `Add ${name}`;
  };

  formEl.addEventListener('submit', (e) => {
    e.preventDefault(); // stop the browser from reloading the page
    run(async () => {
      const data = Object.fromEntries(new FormData(formEl).entries());
      if (data.id) {
        await api('PUT', `${url}/${data.id}`, toPayload(data));
      } else {
        await api('POST', url, toPayload(data));
      }
      resetForm();
      await reload();
    });
  });

  document.querySelector(`[data-reset="${name}"]`).addEventListener('click', resetForm);

  return {
    // "Edit" loads the latest version of the record from the API and puts it into the form.
    edit: (id) => run(async () => {
      const record = await api('GET', `${url}/${id}`);
      fillForm(formEl, record);
      formEl.elements.id.value = record.id;
      $(title).textContent = `Edit ${name} #${record.id}`;
    }),
    remove: (id) => run(async () => {
      await api('DELETE', `${url}/${id}`);
      await reload();
    }),
  };
}

// ---------------- Customers ----------------
const customerForm = setupForm({
  name: 'customer', url: '/api/customers', form: '#customer-form', title: '#customer-form-title',
  toPayload: (d) => ({ name: d.name, email: d.email, phone: d.phone, address: d.address }),
  fillForm: (f, c) => { f.name.value = c.name; f.email.value = c.email; f.phone.value = c.phone || ''; f.address.value = c.address || ''; },
  reload: () => loadCustomers(),
});

async function loadCustomers() {
  const query = $('#customer-search').value.trim();
  const list = await api('GET', '/api/customers' + (query ? `?name=${encodeURIComponent(query)}` : ''));
  $('#customers-body').innerHTML = list.map((c) => `
    <tr><td>${c.id}</td><td>${escapeHtml(c.name)}</td><td>${escapeHtml(c.email)}</td>
      <td>${escapeHtml(c.phone)}</td><td>${escapeHtml(c.address)}</td>
      <td><button class="small secondary edit-btn" data-id="${c.id}">Edit</button>
          <button class="small secondary orders-btn" data-id="${c.id}">Orders</button>
          <button class="small danger delete-btn" data-id="${c.id}">Delete</button></td></tr>`).join('');
}

$('#customers-body').addEventListener('click', (e) => {
  const btn = e.target.closest('.edit-btn, .orders-btn, .delete-btn');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.classList.contains('edit-btn')) customerForm.edit(id);
  if (btn.classList.contains('delete-btn')) customerForm.remove(id);
  if (btn.classList.contains('orders-btn')) run(() => api('GET', `/api/customers/${id}/orders`));
});
$('#customer-search').addEventListener('input', debounce(() => run(loadCustomers)));

// ---------------- Employees ----------------
let roles = [];
const roleOptions = (selected) => roles.map((r) => `<option ${r === selected ? 'selected' : ''}>${r}</option>`).join('');

const employeeForm = setupForm({
  name: 'employee', url: '/api/employees', form: '#employee-form', title: '#employee-form-title',
  toPayload: (d) => ({ name: d.name, email: d.email, role: d.role, salary: Number(d.salary) }),
  fillForm: (f, e) => { f.name.value = e.name; f.email.value = e.email; f.role.value = e.role; f.salary.value = e.salary; },
  reload: () => loadEmployees(),
});

async function loadEmployees() {
  if (roles.length === 0) {
    roles = await api('GET', '/api/employees/roles');
    $('#employee-form select[name="role"]').innerHTML = roleOptions();
  }
  const list = await api('GET', '/api/employees');
  $('#employees-body').innerHTML = list.map((e) => `
    <tr><td>${e.id}</td><td>${escapeHtml(e.name)}</td><td>${escapeHtml(e.email)}</td>
      <td><select class="role-select" data-id="${e.id}">${roleOptions(e.role)}</select></td>
      <td class="num">${money(e.salary)}</td><td>${e.hired_at}</td>
      <td><button class="small secondary edit-btn" data-id="${e.id}">Edit</button>
          <button class="small danger delete-btn" data-id="${e.id}">Delete</button></td></tr>`).join('');
}

$('#employees-body').addEventListener('click', (e) => {
  const btn = e.target.closest('.edit-btn, .delete-btn');
  if (!btn) return;
  if (btn.classList.contains('edit-btn')) employeeForm.edit(btn.dataset.id);
  if (btn.classList.contains('delete-btn')) employeeForm.remove(btn.dataset.id);
});

// Changing the role in the table sends a PATCH with only the role field.
$('#employees-body').addEventListener('change', (e) => {
  const select = e.target.closest('.role-select');
  if (!select) return;
  run(async () => {
    await api('PATCH', `/api/employees/${select.dataset.id}`, { role: select.value });
    await loadEmployees();
  });
});

// ---------------- Products ----------------
const productForm = setupForm({
  name: 'product', url: '/api/products', form: '#product-form', title: '#product-form-title',
  toPayload: (d) => ({ name: d.name, category: d.category, price: Number(d.price), stockQuantity: Number(d.stockQuantity), description: d.description }),
  fillForm: (f, p) => { f.name.value = p.name; f.category.value = p.category; f.price.value = p.price; f.stockQuantity.value = p.stock_quantity; f.description.value = p.description || ''; },
  reload: () => loadProducts(),
});

async function loadProducts() {
  const params = new URLSearchParams();
  const query = $('#product-search').value.trim();
  if (query) params.set('name', query);
  if ($('#product-filter').value) params.set('category', $('#product-filter').value);
  const list = await api('GET', '/api/products' + (params.toString() ? `?${params}` : ''));
  $('#products-body').innerHTML = list.map((p) => `
    <tr><td>${p.id}</td><td>${escapeHtml(p.name)}</td><td>${p.category}</td>
      <td class="num">${money(p.price)}</td>
      <td><input type="number" min="0" step="1" value="${p.stock_quantity}" id="stock-${p.id}">
          <button class="small secondary stock-btn" data-id="${p.id}">Set stock</button></td>
      <td><button class="small secondary edit-btn" data-id="${p.id}">Edit</button>
          <button class="small danger delete-btn" data-id="${p.id}">Delete</button></td></tr>`).join('');
}

$('#products-body').addEventListener('click', (e) => {
  const btn = e.target.closest('.stock-btn, .edit-btn, .delete-btn');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.classList.contains('edit-btn')) productForm.edit(id);
  if (btn.classList.contains('delete-btn')) productForm.remove(id);
  if (btn.classList.contains('stock-btn')) {
    // Updating the inventory is a PATCH of one field.
    run(async () => {
      await api('PATCH', `/api/products/${id}`, { stockQuantity: Number($(`#stock-${id}`).value) });
      await loadProducts();
    });
  }
});
$('#product-search').addEventListener('input', debounce(() => run(loadProducts)));
$('#product-filter').addEventListener('change', () => run(loadProducts));

// ---------------- Orders ----------------
async function loadOrders() {
  const list = await api('GET', '/api/orders');
  $('#orders-body').innerHTML = list.map((o) => `
    <tr><td>${o.id}</td><td>${escapeHtml(o.customer_name)}</td><td>${escapeHtml(o.employee_name) || '<span class="muted">-</span>'}</td>
      <td>${new Date(o.order_date).toLocaleString()}</td><td><span class="badge ${o.status}">${o.status}</span></td>
      <td class="num">${money(o.total_amount)}</td>
      <td><button class="small secondary details-btn" data-id="${o.id}">Details</button></td></tr>`).join('');
}

$('#orders-body').addEventListener('click', (e) => {
  const btn = e.target.closest('.details-btn');
  if (btn) showOrder(btn.dataset.id);
});

function showOrder(id) {
  run(async () => {
    const o = await api('GET', `/api/orders/${id}`);
    const open = o.status !== 'cancelled';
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
      <div class="actions" data-id="${o.id}">
        <button class="small secondary total-btn">Recalculate total</button>
        ${open ? `
        <select class="small" id="status-select">
          ${['pending', 'shipped', 'delivered'].map((s) => `<option ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
        <button class="small status-btn">Set status</button>
        ${o.status === 'delivered' ? '' : '<button class="small danger cancel-btn">Cancel order</button>'}` : ''}
      </div>`;
  });
}

// The details panel is redrawn for every order, so its buttons are also handled by delegation.
$('#order-details').addEventListener('click', (e) => {
  const btn = e.target.closest('.total-btn, .status-btn, .cancel-btn');
  if (!btn) return;
  const id = btn.closest('[data-id]').dataset.id;
  if (btn.classList.contains('total-btn')) {
    run(() => api('GET', `/api/orders/${id}/total`));
    return;
  }
  const status = btn.classList.contains('cancel-btn') ? 'cancelled' : $('#status-select').value;
  run(async () => {
    await api('PATCH', `/api/orders/${id}`, { status });
    await loadOrders();
    showOrder(id);
  });
});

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
    <td><button type="button" class="small secondary remove-line">&times;</button></td>`;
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
$('#order-lines').addEventListener('input', updateOrderTotal);
$('#order-lines').addEventListener('click', (e) => {
  const btn = e.target.closest('.remove-line');
  if (!btn) return;
  btn.closest('tr').remove();
  updateOrderTotal();
});

$('#order-form').addEventListener('submit', (e) => {
  e.preventDefault();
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
    $('#order-result').textContent = `Order #${order.id} placed. Total: ${money(order.total_amount)} KZT`;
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
