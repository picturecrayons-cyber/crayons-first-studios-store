const API = window.STUDIO_API_URL || '';
const TOKEN_KEY = 'cfs_admin_token';
const $ = selector => document.querySelector(selector);
const token = () => sessionStorage.getItem(TOKEN_KEY);
const headers = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

async function request(path, options = {}) {
  const response = await fetch(API + path, { ...options, headers: { ...headers(), ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    sessionStorage.removeItem(TOKEN_KEY);
    showLogin();
  }
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}
function showNotice(message, error = false) {
  const node = $('#admin-notice');
  node.textContent = message;
  node.style.color = error ? '#ff8a80' : '#9be7a4';
}
function showLogin() {
  $('#admin-login').hidden = false;
  $('#admin-dashboard').hidden = true;
}
function showDashboard() {
  $('#admin-login').hidden = true;
  $('#admin-dashboard').hidden = false;
  loadDashboard().catch(error => showNotice(error.message, true));
}
async function loadDashboard() {
  const [products, bookings, orders, sellers] = await Promise.all([
    request('/api/admin/products'), request('/api/admin/bookings'), request('/api/admin/orders'), request('/api/admin/seller-applications')
  ]);
  renderProducts(products.products);
  renderSellerApplications(sellers.applications);
  renderRows('#bookings-table tbody', bookings.bookings, ['customer_name', 'customer_email', 'product_title', 'start_at', 'status'], 'booking');
  renderRows('#orders-table tbody', orders.orders, ['customer_name', 'customer_email', 'product_title', 'quantity', 'total_paise', 'status'], 'order');
}
function cell(row, key) {
  if (key === 'total_paise') return '₹' + (Number(row[key]) / 100).toLocaleString('en-IN');
  if (key === 'start_at') return new Date(row[key]).toLocaleString();
  return row[key] ?? '—';
}
function renderRows(selector, rows, keys, kind) {
  const tbody = $(selector);
  tbody.replaceChildren();
  for (const row of rows) {
    const tr = document.createElement('tr');
    for (const key of keys) {
      const td = document.createElement('td');
      td.textContent = cell(row, key);
      tr.append(td);
    }
    const action = document.createElement('td');
    if (kind === 'booking' && ['requested', 'confirmed'].includes(row.status)) {
      const select = document.createElement('select');
      for (const status of ['confirmed', 'cancelled', 'completed']) {
        const option = document.createElement('option'); option.value = status; option.textContent = status;
        select.append(option);
      }
      const button = document.createElement('button'); button.textContent = 'Update'; button.className = 'btn-sm';
      button.addEventListener('click', async () => {
        try { await request('/api/admin/bookings/' + row.id + '/status', { method: 'PATCH', body: JSON.stringify({ status: select.value }) }); await loadDashboard(); }
        catch (error) { showNotice(error.message, true); }
      });
      action.append(select, button);
    }
    tr.append(action); tbody.append(tr);
  }
}
function renderProducts(products) {
  const tbody = $('#products-table tbody');
  tbody.replaceChildren();
  for (const product of products) {
    const tr = document.createElement('tr');
    for (const value of [product.title, product.category, '₹' + Number(product.priceRupees).toLocaleString('en-IN'), 'Stock: ' + (product.stock_quantity ?? 0), product.active ? 'Active' : 'Hidden']) {
      const td = document.createElement('td'); td.textContent = value; tr.append(td);
    }
    const td = document.createElement('td');
    const button = document.createElement('button'); button.className = 'btn-sm'; button.textContent = 'Hide';
    button.disabled = !product.active;
    button.addEventListener('click', async () => {
      try { await request('/api/admin/products/' + product.id, { method: 'DELETE' }); await loadDashboard(); }
      catch (error) { showNotice(error.message, true); }
    });
    td.append(button); tr.append(td); tbody.append(tr);
  }
}
$('#admin-login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter; button.disabled = true;
  try {
    const response = await fetch(API + '/api/admin/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: $('#login-email').value, password: $('#login-password').value })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Sign-in failed.');
    sessionStorage.setItem(TOKEN_KEY, data.token);
    $('#login-password').value = '';
    showDashboard();
  } catch (error) { showNotice(error.message, true); }
  finally { button.disabled = false; }
});
$('#product-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = event.submitter; button.disabled = true;
  try {
    await request('/api/admin/products', { method: 'POST', body: JSON.stringify({
      title: $('#product-title').value, category: $('#product-category').value,
      priceRupees: Number($('#product-price').value), description: $('#product-description').value,
      unit: $('#product-unit').value, stockQuantity: Number($('#product-stock').value), active: true
    }) });
    event.target.reset(); await loadDashboard(); showNotice('Product saved.');
  } catch (error) { showNotice(error.message, true); }
  finally { button.disabled = false; }
});
$('#logout-button').addEventListener('click', () => { sessionStorage.removeItem(TOKEN_KEY); showLogin(); });
if (token()) showDashboard(); else showLogin();

function renderSellerApplications(applications) {
  const tbody = $('#seller-table tbody');
  tbody.replaceChildren();
  for (const application of applications) {
    const tr = document.createElement('tr');
    for (const value of [application.seller_name, application.product_title, application.category,
      '₹' + (Number(application.asking_price_paise) / 100).toLocaleString('en-IN'),
      application.stock_quantity, application.status]) {
      const td = document.createElement('td'); td.textContent = value; tr.append(td);
    }
    const action = document.createElement('td');
    if (application.status === 'pending') {
      for (const status of ['approved', 'rejected']) {
        const button = document.createElement('button');
        button.className = 'btn-sm'; button.textContent = status;
        button.addEventListener('click', async () => {
          try {
            await request('/api/admin/seller-applications/' + application.id + '/review', {
              method: 'PATCH', body: JSON.stringify({ status, reviewerNote: '' })
            });
            await loadDashboard();
          } catch (error) { showNotice(error.message, true); }
        });
        action.append(button);
      }
    }
    tr.append(action); tbody.append(tr);
  }
}
