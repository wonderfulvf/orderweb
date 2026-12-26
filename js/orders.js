// ============================================================
// js/orders.js — Orders tab: load, render, month navigator
// ============================================================

// ── Load orders from the backend ─────────────────────────────
async function loadOrders(month) {
  month = month || currentMonth || today().slice(0, 7);
  currentMonth = month;
  updateMonthLabel();

  document.getElementById('ordersWrap').innerHTML =
    '<div class="empty"><div class="ei">⏳</div><p>Loading…</p></div>';

  try {
    const d = await api({ action: 'getOrders', month });
    // Attach _month so delete/update can target the right sheet
    allOrders = (d.orders || []).map(o => ({ ...o, _month: month }));

    if (d.sheetUrl) {
      sheetUrl = d.sheetUrl;
      const link = document.getElementById('sheetLink');
      link.href         = sheetUrl;
      link.style.display = '';
    }

    renderOrders();
  } catch (e) {
    toast(e.message, 'err');
  }
}

// ── Today filter ──────────────────────────────────────────────
function setTodayFilter() {
  currentMonth = today().slice(0, 7);
  document.getElementById('oDate').value   = today();
  document.getElementById('oSearch').value = '';
  loadOrders(currentMonth);
}

// ── Render the filtered orders table ─────────────────────────
function renderOrders() {
  const wrap = document.getElementById('ordersWrap');
  const q    = (document.getElementById('oSearch').value || '').toLowerCase();
  const df   = document.getElementById('oDate').value;

  let orders = allOrders;
  if (q)  orders = orders.filter(o => (o['Customer Name'] || '').toLowerCase().includes(q));
  if (df) orders = orders.filter(o => (o['Date'] || '').toString().startsWith(df));

  if (!orders.length) {
    wrap.innerHTML = '<div class="empty"><div class="ei">📋</div><p>No orders found</p></div>';
    return;
  }

  const allProd    = SECTIONS.flatMap(s => s.products.map(p => p.name));
  const activeCols = allProd.filter(col => orders.some(o => o[col] && o[col] !== ''));

  // Build table
  let h = '<div class="table-wrap"><table><thead><tr><th>Day</th><th>Date</th><th>Customer</th><th>Area</th>';
  activeCols.forEach(c => h += `<th>${c}</th>`);
  h += '<th>Other Items</th></tr></thead><tbody>';

  orders.forEach(o => {
    h += `<tr>
      <td style="font-size:12px;font-weight:800;color:var(--accent)">${x(o['Day'] || '')}</td>
      <td style="font-size:12px;font-weight:700;color:var(--muted)">${x(o['Date'] || '')}</td>
      <td style="font-weight:700">${x(o['Customer Name'] || '')}</td>
      <td><span class="tag-blue">${x(o['Area'] || '')}</span></td>`;
    activeCols.forEach(c => h += o[c] ? `<td class="qty-cell">${o[c]}</td>` : `<td class="dot">·</td>`);
    h += `<td style="font-size:12px;color:var(--muted);max-width:120px;white-space:normal">${x(o['Custom Products'] || '')}</td></tr>`;
  });
  h += '</tbody></table></div>';

  // Daily totals chips
  if (activeCols.length) {
    h += '<div class="sec-title" style="margin-top:20px">Totals for shown orders</div><div class="totals-wrap">';
    activeCols.forEach(col => {
      const sum = orders.reduce((a, o) => a + (parseFloat(o[col]) || 0), 0);
      if (sum > 0) h += `<div class="total-chip"><div class="tc-name">${x(col)}</div><div class="tc-val">${sum}</div></div>`;
    });
    h += '</div>';
  }

  wrap.innerHTML = h;
}

// ── Month Navigator ───────────────────────────────────────────
function updateMonthLabel() {
  if (!currentMonth) return;
  const [y, m] = currentMonth.split('-');
  const d      = new Date(parseInt(y), parseInt(m) - 1, 1);
  const label  = d.toLocaleString('default', { month: 'short' }) + ' ' + y;
  const el     = document.getElementById('monthLabel');
  if (el) el.textContent = label;
}

function prevMonth() {
  const [y, m] = (currentMonth || today().slice(0, 7)).split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  currentMonth = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  loadOrders(currentMonth);
}

function nextMonth() {
  const [y, m] = (currentMonth || today().slice(0, 7)).split('-').map(Number);
  const d = new Date(y, m, 1);
  currentMonth = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  loadOrders(currentMonth);
}
