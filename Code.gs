// ============================================================
// ORDER ENTRY SYSTEM — Google Apps Script Backend
// Paste this entire file into your Apps Script project
// ============================================================

const SPREADSHEET_ID = '1NxN2BMyXiDOz99bBOwfRlcokzoruqF5Y8Eu_ktSnz1w'; // ← Replace with your Google Sheet ID

// All product columns in exact order (must match frontend)
const PRODUCT_COLUMNS = [
  'Sweet Corn Gunny A','Sweet Corn Gunny B','Sweet Corn Gunny C','Sweet Corn Gunny DD',
  'Pearl Corn Gunny A','Pearl Corn Gunny B','Pearl Corn Gunny D','Pearl Corn Gunny DD',
  'Kernel Corn 2kg','Kernel Corn 500g','Sweet Corn 2in1','Sweet Corn 3in1',
  'Pearl Corn 2in1','Pearl Corn 3in1','Cut Corn 2kg',
  'Ubi A (Rack)','Ubi A (Kg)','Ubi B (Rack)','Ubi B (Kg)',
  'Ubi Kayu A (Rack)','Ubi Kayu A (Kg)','Ubi Kayu B (Rack)','Ubi Kayu B (Kg)',
  'Yam Local (Rack)','Yam Local (Kg)','Yam Thai (10kg bag)',
  'Sengkuang A (Rack)','Sengkuang B (Rack)',
  'Pumpkin A (Rack)','Pumpkin A (Kg)','Pumpkin B (Rack)','Pumpkin B (Kg)',
  'Cabbage','Ginger',
  'Chilli A','Chilli B',
  'Pineapple MD2','Pineapple Morris A','Pineapple Morris B',
  'Wintermelon Round','Wintermelon Long','Amra',
  'Guava (Rack)','Guava (Kg)',
  'Chickpea 300g','Chickpea 15kg','Peanut 300g','Peanut 15kg'
];

const ORDERS_HEADER = ['Date','Customer Name','Area', ...PRODUCT_COLUMNS, 'Custom Products'];
const CUSTOMERS_HEADER = ['Customer Name','Delivery Area'];

// ─── CORS helper ────────────────────────────────────────────
function doOptions(e) {
  return ContentService.createTextOutput('')
    .setMimeType(ContentService.MimeType.TEXT);
}

function respond(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

// ─── Router ─────────────────────────────────────────────────
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || '';
  try {
    if (action === 'getCustomers') return respond(getCustomers());
    if (action === 'getOrders')    return respond(getOrders());
    return respond({ error: 'Unknown action' });
  } catch(err) {
    return respond({ error: err.message });
  }
}

function doPost(e) {
  const payload = JSON.parse(e.postData.contents);
  const action  = payload.action;
  try {
    if (action === 'addCustomer')  return respond(addCustomer(payload));
    if (action === 'submitOrder')  return respond(submitOrder(payload));
    if (action === 'updateOrder')  return respond(updateOrder(payload));
    if (action === 'deleteOrder')  return respond(deleteOrder(payload));
    return respond({ error: 'Unknown action' });
  } catch(err) {
    return respond({ error: err.message });
  }
}

// ─── Sheet helpers ───────────────────────────────────────────
function getSheet(name) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (name === 'Orders')    sh.appendRow(ORDERS_HEADER);
    if (name === 'Customers') sh.appendRow(CUSTOMERS_HEADER);
  }
  return sh;
}

// ─── Customers ───────────────────────────────────────────────
function getCustomers() {
  const sh = getSheet('Customers');
  const rows = sh.getDataRange().getValues();
  if (rows.length <= 1) return { customers: [] };
  const customers = rows.slice(1).map(r => ({
    name: r[0], area: r[1]
  }));
  return { customers };
}

function addCustomer(payload) {
  const sh = getSheet('Customers');
  sh.appendRow([payload.name, payload.area]);
  return { success: true };
}

// ─── Orders ─────────────────────────────────────────────────
function submitOrder(payload) {
  const sh = getSheet('Orders');
  const header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];

  // Ensure header is up-to-date
  if (header.length === 0) {
    sh.appendRow(ORDERS_HEADER);
  }

  const row = buildRow(payload, header.length ? header : ORDERS_HEADER);
  sh.appendRow(row);
  return { success: true, rowIndex: sh.getLastRow() };
}

function buildRow(payload, header) {
  const row = new Array(header.length).fill('');
  const dateCol  = header.indexOf('Date');
  const nameCol  = header.indexOf('Customer Name');
  const areaCol  = header.indexOf('Area');
  const customCol= header.indexOf('Custom Products');

  if (dateCol  >= 0) row[dateCol]  = payload.date || new Date().toISOString().split('T')[0];
  if (nameCol  >= 0) row[nameCol]  = payload.customerName;
  if (areaCol  >= 0) row[areaCol]  = payload.area;
  if (customCol >= 0 && payload.customProducts && payload.customProducts.length)
    row[customCol] = payload.customProducts.map(p => `${p.name} x${p.qty} ${p.unit}`).join(', ');

  // Fill product quantities
  const products = payload.products || {};
  for (const [name, qty] of Object.entries(products)) {
    const col = header.indexOf(name);
    if (col >= 0 && qty) row[col] = qty;
  }
  return row;
}

// Format any date value (Date object, serial number, or string) → 'YYYY-MM-DD'
function fmtDate(v) {
  if (!v && v !== 0) return '';
  
  // Serial number (Google Sheets date stored as number)
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400 * 1000));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + dd;
  }

  // Date object
  if (v instanceof Date) {
    const y = v.getUTCFullYear();
    const m = String(v.getUTCMonth() + 1).padStart(2, '0');
    const d = String(v.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }

  // ISO string like '2026-04-10T16:00:00.000Z' — parse and convert to MY time (UTC+8)
  const s = String(v);
  if (s.includes('T') || s.includes('Z')) {
    const d = new Date(s);
    // Shift to UTC+8
    const mytime = new Date(d.getTime() + 8 * 60 * 60 * 1000);
    const y = mytime.getUTCFullYear();
    const m = String(mytime.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(mytime.getUTCDate()).padStart(2, '0');
    return y + '-' + m + '-' + dd;
  }

  // Already a plain date string like '2026-04-11'
  return s.slice(0, 10);
}

function getOrders() {
  const sh = getSheet('Orders');
  const data = sh.getDataRange().getValues();
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheetUrl = ss.getUrl() + '#gid=' + sh.getSheetId();
  if (data.length <= 1) return { orders: [], header: ORDERS_HEADER, sheetUrl };
  const header = data[0];
  const dateColIdx = header.indexOf('Date');
  const orders = data.slice(1).map((r, i) => {
    const obj = { _rowIndex: i + 2 };
    header.forEach((h, j) => {
      // Always send dates as YYYY-MM-DD strings so the frontend filter works
      obj[h] = (j === dateColIdx) ? fmtDate(r[j]) : r[j];
    });
    return obj;
  });
  return { orders, header, sheetUrl };
}

function updateOrder(payload) {
  const sh = getSheet('Orders');
  const header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  const row = buildRow(payload, header);
  sh.getRange(payload.rowIndex, 1, 1, row.length).setValues([row]);
  return { success: true };
}

function deleteOrder(payload) {
  const sh = getSheet('Orders');
  sh.deleteRow(payload.rowIndex);
  return { success: true };
}
