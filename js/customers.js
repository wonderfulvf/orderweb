// ============================================================
// js/customers.js — Customers tab & customer dropdown (order form)
// ============================================================

// ── Load / render customers table ────────────────────────────
async function loadCustomers() {
  try {
    const d = await api({ action: 'getCustomers' });
    customers = d.customers || [];
    renderCustTable();
  } catch (e) {
    toast(e.message, 'err');
  }
}

function renderCustTable() {
  const w = document.getElementById('custWrap');
  if (!customers.length) {
    w.innerHTML = '<div class="empty"><div class="ei">👥</div><p>No customers. Add one or import from Excel.</p></div>';
    return;
  }
  let h = '<div class="table-wrap"><table><thead><tr><th>#</th><th>Customer Name</th><th>Delivery Area</th></tr></thead><tbody>';
  customers.forEach((c, i) => {
    h += `<tr>
      <td style="color:var(--muted);font-weight:700">${i + 1}</td>
      <td style="font-weight:700">${x(c.name)}</td>
      <td><span class="tag-blue">${x(c.area)}</span></td>
    </tr>`;
  });
  w.innerHTML = h + '</tbody></table></div>';
}

async function saveCustomer() {
  const name = document.getElementById('ncName').value.trim();
  const area = document.getElementById('ncArea').value.trim();
  if (!name || !area) { toast('Fill in both fields', 'err'); return; }
  try {
    await api({ action: 'addCustomer', name, area });
    customers.push({ name, area });
    renderCustTable();
    document.getElementById('ncName').value = '';
    document.getElementById('ncArea').value = '';
    closeModal('addCustModal');
    toast('Customer saved ✓', 'ok');
  } catch (e) {
    toast(e.message, 'err');
  }
}


function filterDD() { renderDD(document.getElementById('custInput').value.toLowerCase()); }
function openDD()   { renderDD(document.getElementById('custInput').value.toLowerCase()); }

function renderDD(q) {
  const list = document.getElementById('ddList');
  const f    = customers.filter(c => c.name.toLowerCase().includes(q) || c.area.toLowerCase().includes(q));
  let h = '';
  f.forEach(c => {
    h += `<div class="dd-item" onclick="pickCust('${x(c.name)}','${x(c.area)}')">${x(c.name)}<span class="dd-area">${x(c.area)}</span></div>`;
  });
  h += `<div class="dd-item dd-new" onclick="openModal('addCustModal')">＋ Add New Customer</div>`;
  list.innerHTML = h;
  list.classList.add('open');
  ddCursor = -1;
}

function pickCust(name, area) {
  selCust = { name, area };
  document.getElementById('custInput').value  = name;
  document.getElementById('areaField').value  = area;
  document.getElementById('ddList').classList.remove('open');
}

function ddKey(e) {
  const items = document.querySelectorAll('#ddList .dd-item');
  if      (e.key === 'ArrowDown')               { ddCursor = Math.min(ddCursor + 1, items.length - 1); hlDD(items); }
  else if (e.key === 'ArrowUp')                 { ddCursor = Math.max(ddCursor - 1, 0);                 hlDD(items); }
  else if (e.key === 'Enter'   && ddCursor >= 0) { items[ddCursor].click(); }
  else if (e.key === 'Escape')                  { document.getElementById('ddList').classList.remove('open'); }
}

function hlDD(items) {
  items.forEach((el, i) => el.classList.toggle('hl', i === ddCursor));
  if (items[ddCursor]) items[ddCursor].scrollIntoView({ block: 'nearest' });
}

// Close dropdown when clicking outside
document.addEventListener('click', e => {
  if (!e.target.closest('#ddWrap')) document.getElementById('ddList').classList.remove('open');
});
