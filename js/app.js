const API_BASE = window.STUDIO_API_URL || '';
const categoryTargets = {
  rentals: 'rentals-grid',
  studio: 'studio-grid',
  marketplace: 'marketplace-grid',
  store: 'store-grid'
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showMessage(message, isError = false) {
  let notice = document.getElementById('studio-notice');
  if (!notice) {
    notice = element('div');
    notice.id = 'studio-notice';
    notice.setAttribute('role', 'status');
    document.querySelector('.hero .container')?.append(notice);
  }
  notice.textContent = message;
  notice.style.color = isError ? '#ff8a80' : '#fff';
}

function openRequestForm(product) {
  const booking = ['rentals', 'studio'].includes(product.category);
  const overlay = element('div', 'request-overlay');
  overlay.setAttribute('role', 'presentation');
  const dialog = element('section', 'request-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'request-title');
  const close = element('button', 'request-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close form');
  close.addEventListener('click', () => overlay.remove());
  const title = element('h2', '', booking ? 'Booking request' : 'Order enquiry');
  title.id = 'request-title';
  const summary = element('p', 'request-summary', product.title + ' · ₹' + Number(product.priceRupees).toLocaleString('en-IN'));
  const form = element('form', 'request-form');
  const fields = [
    ['customerName', 'Full name', 'text', true],
    ['customerEmail', 'Email address', 'email', true],
    ['customerPhone', 'Phone number', 'tel', true]
  ];
  if (booking) {
    fields.push(['startAt', 'Start date and time', 'datetime-local', true]);
    fields.push(['endAt', 'End date and time', 'datetime-local', true]);
    fields.push(['notes', 'Additional details', 'textarea', false]);
  } else {
    fields.push(['quantity', 'Quantity', 'number', true]);
  }
  for (const [name, label, type, required] of fields) {
    const wrap = element('label', 'request-field');
    wrap.append(element('span', '', label));
    const input = type === 'textarea' ? element('textarea') : element('input');
    if (type !== 'textarea') input.type = type;
    input.name = name;
    input.required = required;
    if (name === 'quantity') { input.min = '1'; input.max = '100'; input.value = '1'; }
    if (name === 'startAt' || name === 'endAt') input.step = '1800';
    wrap.append(input);
    form.append(wrap);
  }
  const submit = element('button', 'btn', booking ? 'Send booking request' : 'Submit order enquiry');
  submit.type = 'submit';
  const feedback = element('p', 'request-feedback');
  feedback.setAttribute('role', 'status');
  form.append(submit, feedback);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    feedback.textContent = 'Submitting…';
    const data = Object.fromEntries(new FormData(form).entries());
    const payload = {
      productId: product.id,
      customerName: data.customerName,
      customerEmail: data.customerEmail,
      customerPhone: data.customerPhone
    };
    if (booking) {
      payload.startAt = new Date(data.startAt).toISOString();
      payload.endAt = new Date(data.endAt).toISOString();
      payload.notes = data.notes || '';
    } else {
      payload.quantity = Number(data.quantity);
    }
    try {
      const response = await fetch(API_BASE + (booking ? '/api/bookings' : '/api/orders'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to submit request.');
      feedback.textContent = result.message || 'Request received.';
      submit.hidden = true;
      form.reset();
    } catch (error) {
      feedback.textContent = error.message + ' Please try again later.';
      submit.disabled = false;
    }
  });
  dialog.append(close, title, summary, form);
  overlay.append(dialog);
  overlay.addEventListener('click', event => { if (event.target === overlay) overlay.remove(); });
  document.body.append(overlay);
  close.focus();
}

function renderGrid(containerId, products) {
  const grid = document.getElementById(containerId);
  if (!grid) return;
  grid.replaceChildren();
  for (const product of products) {
    const card = element('article', 'card');
    card.append(element('h3', '', product.title));
    card.append(element('p', '', product.description || ''));
    card.append(element('div', 'price', '₹' + Number(product.priceRupees).toLocaleString('en-IN') + (product.unit || '')));
    const button = element('button', 'btn-sm', ['rentals', 'studio'].includes(product.category) ? 'Request booking' : 'Order enquiry');
    button.type = 'button';
    button.addEventListener('click', () => openRequestForm(product));
    card.append(button);
    grid.append(card);
  }
}

async function loadProducts() {
  try {
    const response = await fetch(API_BASE + '/api/products');
    if (!response.ok) throw new Error('Catalogue service is not ready.');
    const data = await response.json();
    for (const category of Object.keys(categoryTargets)) {
      renderGrid(categoryTargets[category], data.products.filter(p => p.category === category));
    }
  } catch {
    for (const id of Object.values(categoryTargets)) {
      const grid = document.getElementById(id);
      if (grid) grid.replaceChildren(element('p', '', 'Catalogue is temporarily unavailable. Please check again shortly.'));
    }
    showMessage('The online catalogue is waiting for its database connection.', true);
  }
}

document.addEventListener('DOMContentLoaded', loadProducts);

const sellerForm = document.getElementById('seller-form');
sellerForm?.addEventListener('submit', async event => {
  event.preventDefault();
  const button = sellerForm.querySelector('button[type="submit"]');
  const feedback = document.getElementById('seller-feedback');
  button.disabled = true;
  feedback.textContent = 'Submitting…';
  const data = Object.fromEntries(new FormData(sellerForm).entries());
  data.askingPriceRupees = Number(data.askingPriceRupees);
  data.stockQuantity = Number(data.stockQuantity);
  try {
    const response = await fetch(API_BASE + '/api/seller-applications', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Unable to submit listing.');
    feedback.textContent = result.message;
    sellerForm.reset();
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
