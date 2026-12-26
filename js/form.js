// ============================================================
// js/form.js — New Order form: products, search, submit, clear
// ============================================================

let psrCursor = -1; // product search highlight index

// ── Build the product sections grid ──────────────────────────
function buildProducts() {
  const wrap = document.getElementById('prodSecs');
  SECTIONS.forEach((sec, si) => {
    const div = document.createElement('div');
    div.className = 'prod-sec';
    div.innerHTML = `
      <div class="prod-sec-head" onclick="toggleSec(${si})">
        <span class="prod-sec-emoji">${sec.emoji}</span>
        <span class="prod-sec-name">${sec.label}</span>
        <span class="prod-sec-count">${sec.products.length} items</span>
        <span class="prod-sec-tog" id="tog-${si}">▾</span>
      </div>
      <div class="prod-body closed" id="body-${si}"></div>
    `;
    const body = div.querySelector('.prod-body');
    sec.products.forEach(p => {
      const item = document.createElement('div');
      item.className  = 'prod-item';
      item.dataset.p  = p.name;
      item.innerHTML  = `
        <div class="prod-name" title="${p.name}">${p.name}</div>
        <div class="prod-controls">
          <button class="step" onclick="step('${p.name}',-1)" type="button">−</button>
          <input type="number" class="qty-inp" min="0" step="1" placeholder="0"
                 data-p="${p.name}" oninput="onQty(this)" />
          <button class="step" onclick="step('${p.name}',1)" type="button">＋</button>
          <span class="unit-tag">${p.unit}</span>
        </div>
      `;
      body.appendChild(item);
    });
    wrap.appendChild(div);
  });
}

function toggleSec(si) {
  const body = document.getElementById('body-' + si);
  const tog  = document.getElementById('tog-'  + si);
  body.classList.toggle('closed');
  tog.textContent = body.classList.contains('closed') ? '▸' : '▾';
}

// ── Quantity controls ─────────────────────────────────────────
function step(name, delta) {
  const inp = document.querySelector(`.qty-inp[data-p="${name}"]`);
  const nv  = Math.max(0, (parseFloat(inp.value) || 0) + delta);
  inp.value = nv || '';
  onQty(inp);
}

function onQty(inp) {
  inp.closest('.prod-item').classList.toggle('filled', (parseFloat(inp.value) || 0) > 0);
  updateSummary();
}

// ── Order summary panel ───────────────────────────────────────
function updateSummary() {
  const items = [];

  // Standard products
  document.querySelectorAll('.qty-inp').forEach(inp => {
    const v = parseFloat(inp.value);
    if (v > 0) {
      const sec = SECTIONS.flatMap(s => s.products).find(p => p.name === inp.dataset.p);
      items.push({ name: inp.dataset.p, qty: v, unit: sec ? sec.unit : '' });
    }
  });

  // Custom / Other items
  document.querySelectorAll('#customRows .custom-row').forEach(row => {
    const id   = row.id.replace('cr-', '');
    const name = (document.getElementById('cn-' + id).value || '').trim();
    const qty  = parseFloat(document.getElementById('cq-' + id).value) || 0;
    const unit = document.getElementById('cu-' + id).value;
    if (name && qty > 0) items.push({ name, qty, unit });
  });

  const empty = document.getElementById('summaryEmpty');
  const list  = document.getElementById('summaryList');
  if (!items.length) { empty.style.display = ''; list.innerHTML = ''; return; }

  empty.style.display = 'none';
  list.innerHTML = items.map(it => `
    <div class="summary-item">
      <span class="summary-item-name">${x(it.name)}</span>
      <span class="summary-item-qty">× ${it.qty}</span>
      <span class="summary-item-unit">${x(it.unit)}</span>
    </div>
  `).join('');
}

// ── Product search ────────────────────────────────────────────
function prodSearchOpen()  { renderProdSearch(document.getElementById('prodSearch').value.trim().toLowerCase()); }
function prodSearchInput() { renderProdSearch(document.getElementById('prodSearch').value.trim().toLowerCase()); psrCursor = -1; }

function renderProdSearch(q) {
  const res = document.getElementById('prodSearchResults');
  if (!q) { res.classList.remove('open'); res.innerHTML = ''; return; }

  const matches = [];
  SECTIONS.forEach(sec => {
    sec.products.forEach(p => {
      if (p.name.toLowerCase().includes(q)) matches.push({ name: p.name, unit: p.unit, sec: sec.label, emoji: sec.emoji });
    });
  });

  if (!matches.length) {
    res.innerHTML = '<div class="psr-item" style="color:var(--muted);cursor:default">No results</div>';
    res.classList.add('open');
    return;
  }

  res.innerHTML = matches.map((m, i) => `
    <div class="psr-item" data-i="${i}" onclick="jumpToProduct('${m.name.replace(/'/g, "\\'")}')">
      <span class="psr-item-name">${x(m.name)}</span>
      <span class="psr-item-sec">${m.emoji} ${x(m.sec)}</span>
    </div>
  `).join('');
  res.classList.add('open');
}

function prodSearchKey(e) {
  const res   = document.getElementById('prodSearchResults');
  const items = res.querySelectorAll('.psr-item[data-i]');
  if (!items.length) return;
  if      (e.key === 'ArrowDown')               { psrCursor = Math.min(psrCursor + 1, items.length - 1); hlPsr(items); e.preventDefault(); }
  else if (e.key === 'ArrowUp')                 { psrCursor = Math.max(psrCursor - 1, 0);                 hlPsr(items); e.preventDefault(); }
  else if (e.key === 'Enter'   && psrCursor >= 0) { items[psrCursor].click(); }
  else if (e.key === 'Escape')                  { res.classList.remove('open'); }
}

function hlPsr(items) {
  items.forEach((el, i) => el.classList.toggle('hl', i === psrCursor));
  if (items[psrCursor]) items[psrCursor].scrollIntoView({ block: 'nearest' });
}

function jumpToProduct(name) {
  document.getElementById('prodSearchResults').classList.remove('open');
  document.getElementById('prodSearch').value = '';

  let secIdx = -1;
  SECTIONS.forEach((sec, si) => { if (sec.products.some(p => p.name === name)) secIdx = si; });
  if (secIdx < 0) return;

  const body = document.getElementById('body-' + secIdx);
  if (body.classList.contains('closed')) toggleSec(secIdx);

  const card = document.querySelector(`.qty-inp[data-p="${name}"]`)?.closest('.prod-item');
  if (!card) return;

  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  card.classList.remove('jump-hl');
  void card.offsetWidth; // force reflow to restart animation
  card.classList.add('jump-hl');
  setTimeout(() => card.classList.remove('jump-hl'), 1700);

  const inp = card.querySelector('.qty-inp');
  if (inp) setTimeout(() => inp.focus(), 400);
}

// Close search results when clicking outside
document.addEventListener('click', e => {
  if (!e.target.closest('.prod-search-wrap')) {
    document.getElementById('prodSearchResults').classList.remove('open');
  }
});

// ── Custom / Other Items rows ─────────────────────────────────
function addCustom() {
  const id = ++customId;
  const row = document.createElement('div');
  row.className = 'custom-row';
  row.id        = 'cr-' + id;
  row.innerHTML = `
    <input type="text"   placeholder="Item name" id="cn-${id}" />
    <input type="number" placeholder="Qty" min="0" id="cq-${id}"
           style="text-align:center;font-weight:800;padding:10px 6px" />
    <select id="cu-${id}">
      <option>kg</option><option>pack</option><option>bag</option>
      <option>rack</option><option>piece</option>
    </select>
    <button class="btn btn-red btn-xs" onclick="rmCustom(${id})" type="button">✕</button>
  `;
  document.getElementById('customRows').appendChild(row);
}

function rmCustom(id) { document.getElementById('cr-' + id).remove(); }

function getCustom() {
  return [...document.querySelectorAll('#customRows .custom-row')].map(row => {
    const id = row.id.replace('cr-', '');
    return {
      name: document.getElementById('cn-' + id).value.trim(),
      qty:  parseFloat(document.getElementById('cq-' + id).value) || 0,
      unit: document.getElementById('cu-' + id).value,
    };
  }).filter(r => r.name && r.qty);
}

// ── Submit & clear ────────────────────────────────────────────
async function submitOrder() {
  if (!selCust) { toast('Please select a customer first', 'err'); return; }

  const products = {};
  document.querySelectorAll('.qty-inp').forEach(inp => {
    const v = parseFloat(inp.value);
    if (v > 0) products[inp.dataset.p] = v;
  });

  if (!Object.keys(products).length && !getCustom().length) {
    toast('Add at least one product', 'err');
    return;
  }

  try {
    await api({
      action: 'submitOrder',
      date: document.getElementById('dateField').value || today(),
      customerName: selCust.name,
      area: selCust.area,
      products,
      customProducts: getCustom(),
    });
    toast('Order submitted ✓', 'ok');
    clearForm();
  } catch (e) {
    toast(e.message, 'err');
  }
}

function clearForm() {
  selCust = null;
  document.getElementById('custInput').value = '';
  document.getElementById('areaField').value = '';
  document.querySelectorAll('.qty-inp').forEach(i => {
    i.value = '';
    i.closest('.prod-item').classList.remove('filled');
  });
  document.getElementById('customRows').innerHTML = '';
  document.getElementById('dateField').value = today();
  updateSummary();
}
