// ============================================================
// js/stock.js — Total Stock tab: load and render
// (Total Stock is auto-updated by the backend on submit/delete)
// ============================================================

async function loadTotalStock() {
  document.getElementById('stockWrap').innerHTML =
    '<div class="empty"><div class="ei">⏳</div><p>Loading…</p></div>';
  try {
    const d = await api({ action: 'getTotalStock' });
    if (d.sheetUrl) {
      const link = document.getElementById('stockSheetLink');
      link.href          = d.sheetUrl;
      link.style.display = '';
    }
    renderTotalStock(d);
  } catch (e) {
    toast(e.message, 'err');
  }
}

function renderTotalStock(d) {
  const wrap = document.getElementById('stockWrap');
  const rows = d.rows || [];

  if (!rows.length) {
    wrap.innerHTML = '<div class="empty"><div class="ei">📊</div><p>No data yet. Orders will auto-populate this when submitted.</p></div>';
    return;
  }

  const allProd    = SECTIONS.flatMap(s => s.products.map(p => p.name));
  const activeCols = allProd.filter(col => rows.some(r => r[col] && r[col] !== ''));

  let h = '<div class="table-wrap"><table><thead><tr><th>Day</th><th>Date</th>';
  activeCols.forEach(c => h += `<th>${c}</th>`);
  h += '</tr></thead><tbody>';

  rows.forEach(r => {
    h += `<tr>
      <td style="font-size:12px;font-weight:800;color:var(--accent)">${x(r['Day'] || '')}</td>
      <td style="font-size:12px;font-weight:700;color:var(--muted)">${x(r['Date'] || '')}</td>`;
    activeCols.forEach(c => h += r[c] ? `<td class="qty-cell">${r[c]}</td>` : `<td class="dot">·</td>`);
    h += '</tr>';
  });

  h += '</tbody></table></div>';
  wrap.innerHTML = h;
}

/** Manually re-sync Total Stock for today */
async function syncToday() {
  try {
    await api({ action: 'syncTotalStock', date: today() });
    toast('Total Stock synced for today ✓', 'ok');
    loadTotalStock();
  } catch (e) {
    toast(e.message, 'err');
  }
}
