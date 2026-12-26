// ============================================================
// WonderfulVF — Google Apps Script Backend  v2.0
// Penang Operations · Price & Order Management
// ============================================================

// ── Sheet IDs — fill these in before deploying ───────────────
const PRICE_SHEET_ID         = '1nVIGNiWgbushcQB3n5K38yHvFwKsgYnH1DJozXpLFUs';
const ORDERS_SHEET_ID        = '1HF7wYPWRF3tZDpV6IAwjqDBp4g_Up1Q0DRZcgEJwWCs';
const CLOSING_STOCK_SHEET_ID = '10oZmblVGnYZLuvCnCdtElbjkkV3b5J-Nzji-0nanAeI';   // ← Paste your Closing Stock spreadsheet ID here
const PURCHASES_SHEET_ID     = '1kxVmHI8lRoNSM2k7SHQvV0lUcVA19vPc9i50k093vNU';   // ← Paste your Purchase (supplier) spreadsheet ID here


// ── POST entry point (used for large payloads like audio) ────
function doPost(e) {
  let p = {};
  try { p = JSON.parse(e.postData.contents); } catch(_) {}
  const action = p.action || '';
  let result;
  try {
    const user = _getSessionUser(p.token);
    if (!user) result = { error: 'Session expired. Please log in again.', code: 'AUTH_REQUIRED' };
    else if (!_roleCanCall(user.role, action)) result = { error: 'You do not have permission for this action.', code: 'FORBIDDEN' };
    else if (action === 'parseOrder') result = parseOrder(p);
    else result = { error: 'Unknown action: ' + action };
  } catch (err) {
    result = { error: err.message };
  }
  return ContentService
    .createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

// ── JSONP entry point ────────────────────────────────────────
function doGet(e) {
  const p      = (e && e.parameter) ? e.parameter : {};
  const cb     = p.callback || 'cb';
  const action = p.action   || '';
  let result;
  try {
    const user = action === 'login' ? null : _getSessionUser(p.token);
    if (action !== 'login' && !user) {
      result = { error: 'Session expired. Please log in again.', code: 'AUTH_REQUIRED' };
    } else if (action === 'logout') {
      _deleteSession(p.token);
      result = { success: true };
    } else if (action !== 'login' && !_roleCanCall(user.role, action)) {
      result = { error: 'You do not have permission for this action.', code: 'FORBIDDEN' };
    } else {
      if (user) {
        p.authUser = user;
        if (action === 'submitOrder') p.salesPerson = user.name;
        if (action === 'submitClosingStock') p.worker = user.name;
      }
      switch (action) {
      case 'login':            result = login(p);               break;
      case 'getBasePrices':    result = getBasePrices();        break;
      case 'getCustomers':     result = getCustomers();         break;
      case 'addCustomer':      result = addCustomer(p);         break;
      case 'getCustomerPrice': result = getCustomerPrice(p);   break;
      case 'submitPrices':     result = submitPrices(p);        break;
      case 'submitOrder':      result = submitOrder(p);         break;
      case 'getPlanningData':     result = getPlanningData(p);       break;
      case 'getOrders':          result = getOrders(p);             break;
      case 'getDriverOverrides':  result = getDriverOverrides(p);   break;
      case 'saveDriverOverride':  result = saveDriverOverride(p);   break;
      case 'saveLorryAssignment': result = saveLorryAssignment(p);  break;
      case 'getRackData':         result = getRackData(p);          break;
      case 'saveRackCollected':   result = saveRackCollected(p);    break;
      case 'saveDebtCollected':   result = saveDebtCollected(p);    break;
      case 'getDebtorData':       result = getDebtorData();         break;
      case 'getAccountData':      result = getAccountData(p);       break;
      case 'getRackHistory':      result = getRackHistory(p);       break;
      case 'parseOrder':       result = parseOrder(p);          break;
      case 'updateOrderItem':   result = updateOrderItem(p);      break;
      case 'deleteOrderItem':   result = deleteOrderItem(p);      break;
      case 'deleteOrderRows':   result = deleteOrderRows(p);      break;
      case 'submitClosingStock': result = submitClosingStock(p);  break;
      case 'getClosingStock':    result = getClosingStock(p);     break;
      case 'getOperationData':   result = getOperationData(p);    break;
      case 'getSuppliers':       result = getSuppliers();         break;
      case 'submitPurchase':     result = submitPurchase(p);      break;
      case 'getPurchases':          result = getPurchases(p);             break;
      case 'updatePurchaseRow':     result = updatePurchaseRow(p);       break;
      case 'deletePurchaseRow':     result = deletePurchaseRow(p);       break;
      case 'getPurchaseRackData':   result = getPurchaseRackData(p);     break;
      case 'savePurchaseRack':      result = savePurchaseRack(p);        break;
      case 'getAllCustomerRack':   result = getAllCustomerRack();        break;
      case 'getAllSupplierRack':   result = getAllSupplierRack();        break;
      case 'getSupplierRackHistory': result = getSupplierRackHistory(p); break;
      case 'getShopRack':         result = getShopRack();              break;
      case 'loadShopRackDay':     result = loadShopRackDay(p);         break;
      case 'saveShopRackThrown':  result = saveShopRackThrown(p);      break;
      default:                   result = { error: 'Unknown action: ' + action };
      }
      // Workers may only read their own submitted stock values.
      if (user && user.role === 'worker' && action === 'getClosingStock' && result && result.entries) {
        result.entries = result.entries.filter(entry => entry.worker === user.name);
        result.notes = '';
      }
    }
  } catch (err) {
    result = { error: err.message };
  }
  return ContentService
    .createTextOutput(cb + '(' + JSON.stringify(result) + ')')
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

// ── SHA-256 ───────────────────────────────────────────────────
function sha256(str) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, str, Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

// Checks password: supports both plain-text and SHA-256-hashed stored passwords.
// The client always sends a SHA-256 hash; if the sheet still stores plain text,
// we hash the plain text on-the-fly for comparison (migration period).
function verifyPassword(clientHash, storedPw) {
  if (/^[0-9a-f]{64}$/.test(storedPw)) {
    return clientHash === storedPw;   // stored is already a hash
  }
  return clientHash === sha256(storedPw); // stored is plain text
}

const SESSION_TTL_SECONDS = 8 * 60 * 60;

function _createSession(user) {
  const token = Utilities.getUuid() + Utilities.getUuid();
  CacheService.getScriptCache().put('auth_' + sha256(token), JSON.stringify(user), SESSION_TTL_SECONDS);
  return token;
}

function _getSessionUser(token) {
  token = String(token || '').trim();
  if (!token) return null;
  const saved = CacheService.getScriptCache().get('auth_' + sha256(token));
  if (!saved) return null;
  try { return JSON.parse(saved); } catch(_) { return null; }
}

function _deleteSession(token) {
  token = String(token || '').trim();
  if (token) CacheService.getScriptCache().remove('auth_' + sha256(token));
}

// Unknown actions are denied by default. Add new actions here deliberately.
function _roleCanCall(role, action) {
  if (role === 'admin') return true;
  if (action === 'logout') return true;
  const grants = {
    worker: ['getClosingStock', 'submitClosingStock'],
    sales: [
      'getCustomers', 'getCustomerPrice', 'submitOrder', 'getOrders', 'updateOrderItem',
      'deleteOrderItem', 'deleteOrderRows', 'parseOrder', 'getClosingStock', 'getOperationData',
    ],
    account: [
      'getCustomers', 'getCustomerPrice', 'submitOrder', 'getOrders', 'updateOrderItem',
      'deleteOrderItem', 'deleteOrderRows', 'parseOrder', 'getClosingStock', 'getOperationData',
    ],
  };
  return (grants[role] || []).includes(action);
}

// ── Helpers ───────────────────────────────────────────────────
function priceSheet()        { return SpreadsheetApp.openById(PRICE_SHEET_ID); }
function ordersSheet()       { return SpreadsheetApp.openById(ORDERS_SHEET_ID); }
function closingStockSheet() { return SpreadsheetApp.openById(CLOSING_STOCK_SHEET_ID); }
function purchasesSheet()    { return SpreadsheetApp.openById(PURCHASES_SHEET_ID); }
function planningSheet()     { return SpreadsheetApp.openById(PLANNING_SHEET_ID); }
function rackSheet()         { return SpreadsheetApp.openById(RACK_SHEET_ID); }

function getTab(ss, name) {
  const sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Tab "' + name + '" not found. Run firstTimeSetup() once.');
  return sh;
}

// 'D6' → { row: 6, col: 4 }
function cellToRC(ref) {
  const m   = ref.match(/^([A-Z]+)(\d+)$/);
  const col = m[1].split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0);
  return { row: parseInt(m[2]), col };
}

// Extract unit from product key: last parentheses group, or 'bag' suffix
function unitFromKey(key) {
  const m = key.match(/\(([^)]+)\)$/);
  if (m) return m[1];
  if (key.endsWith(' bag')) return 'bag';
  return '';
}

// ── Login ─────────────────────────────────────────────────────
function login(p) {
  const staffId  = String(p.staffId  || '').trim();
  const pwHash   = String(p.password || '').trim(); // SHA-256 hash from client
  if (!staffId || !pwHash) return { success: false, error: 'Missing credentials.' };

  const sh   = getTab(priceSheet(), 'staff_list');
  const rows = sh.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const [id, storedPw, fullName, rawRole] = rows[i].map(v => String(v).trim());
    const role = rawRole.toLowerCase();
    if (!id || id !== staffId) continue;
    if (!verifyPassword(pwHash, storedPw)) {
      return { success: false, error: 'Incorrect password.' };
    }
    if (!['admin', 'worker', 'sales', 'account'].includes(role)) {
      return { success: false, error: 'This staff account has an invalid role.' };
    }
    const user = { id, name: fullName, role };
    return { success: true, user, token: _createSession(user) };
  }
  return { success: false, error: 'Staff ID not found.' };
}

// ── Base prices ───────────────────────────────────────────────
function getBasePrices() {
  const sh      = getTab(priceSheet(), 'price_group');
  const lastCol = sh.getLastColumn();
  const headers = sh.getRange(2, 1, 1, lastCol).getValues()[0];
  const values  = sh.getRange(5, 1, 1, lastCol).getValues()[0];
  const prices  = {};
  for (let i = 0; i < headers.length; i++) {
    const key = String(headers[i] || '').trim();
    if (!key || key === 'Price Group' || key === 'Latest Base Price') continue;
    const val = parseFloat(values[i]);
    if (!isNaN(val) && val > 0) prices[key] = val;
  }
  return { prices };
}

// ── Submit price update ───────────────────────────────────────
function submitPrices(p) {
  const changes    = JSON.parse(p.changes    || '{}');
  const date       = String(p.date       || '').trim();
  const day        = String(p.day        || '').trim();
  const updatedBy  = String(p.updatedBy  || '').trim();

  if (!Object.keys(changes).length) return { success: true, updated: 0 };

  const ss     = priceSheet();
  const pgSh   = getTab(ss, 'price_group');
  const histSh = getTab(ss, 'price_history');
  const now    = new Date();
  let   updated = 0;
  const histRows = [];

  // Build column map from price_group row 2 headers
  const lastCol = pgSh.getLastColumn();
  const headers = pgSh.getRange(2, 1, 1, lastCol).getValues()[0];
  const row5    = pgSh.getRange(5, 1, 1, lastCol).getValues()[0];
  const colMap  = {};
  headers.forEach((h, i) => { const k = String(h || '').trim(); if (k) colMap[k] = i + 1; });

  for (const [key, newValStr] of Object.entries(changes)) {
    const col = colMap[key];
    if (!col) continue;
    const oldVal = parseFloat(row5[col - 1]) || 0;
    const newVal = parseFloat(newValStr);
    if (isNaN(newVal)) continue;

    pgSh.getRange(5, col).setValue(newVal);

    const change    = newVal - oldVal;
    const changePct = oldVal ? parseFloat((change / oldVal * 100).toFixed(4)) : '';
    histRows.push([
      now, date, day, updatedBy,
      key, unitFromKey(key),
      oldVal || '', newVal,
      parseFloat(change.toFixed(4)),
      changePct,
    ]);
    updated++;
  }

  if (histRows.length) {
    histSh.getRange(histSh.getLastRow() + 1, 1, histRows.length, histRows[0].length)
          .setValues(histRows);
  }

  SpreadsheetApp.flush();
  return { success: true, updated };
}

// ── Customers ─────────────────────────────────────────────────
function getCustomers() {
  const sh   = getTab(priceSheet(), 'customer_list');
  const data = sh.getDataRange().getValues();
  if (data.length <= 1) return { customers: [] };
  // customer_list columns: A=Code, B=Price Group, C=Name, D=State, E=Area, F=Payment Method
  const customers = data.slice(1)
    .filter(r => r[0] || r[2])
    .map(r => ({
      code:     String(r[0]).trim(),
      name:     String(r[2]).trim(),
      location: String(r[3]).trim(),
      area:     String(r[4]).trim(),
      state:    String(r[3] || '').trim(),
      payment:  String(r[5] || '').trim(),
      sticker:  String(r[6] || '').trim().toLowerCase() === 'v',
    }));
  return { customers };
}

function addCustomer(p) {
  const name    = String(p.name    || '').trim();
  const area    = String(p.area    || '').trim();
  const state   = String(p.state   || '').trim();
  const payment = String(p.payment || '').trim();
  const code    = String(p.code    || '').trim();
  const sticker = (p.sticker === true || p.sticker === 'true') ? 'v' : '';
  if (!name) return { error: 'Customer name is required.' };

  const sh = getTab(priceSheet(), 'customer_list');
  // A=Code, B=Price Group, C=Name, D=State, E=Area, F=Payment Method, G=2in1 with sticker
  sh.appendRow([code, '', name, state, area, payment, sticker]);
  SpreadsheetApp.flush();
  return { success: true };
}

// ── Customer-specific prices ──────────────────────────────────
// Uses getDisplayValues() so formula results are returned, not formula strings.
// Looks up by Customer Code (Col B) first; falls back to Customer Name (Col C).
function getCustomerPrice(p) {
  const code = String(p.customerCode || '').trim();
  const name = String(p.customerName || '').trim();
  if (!code && !name) return { error: 'No customer code or name provided.' };

  const sh   = getTab(priceSheet(), 'customer_price');
  const data = sh.getDataRange().getDisplayValues();
  if (data.length < 3) return { prices: {} };

  // Row 1 = title, Row 2 = column headers, Row 3 = Item Code, Row 4 = UOM, Row 5+ = customer data
  const header = data[1];
  const rows   = data.slice(4);

  // Col A (index 0) = Customer Code, Col C (index 2) = Customer Name
  let rowIdx = code ? rows.findIndex(r => r[0].trim() === code) : -1;
  if (rowIdx < 0 && name) rowIdx = rows.findIndex(r => r[2].trim() === name);
  if (rowIdx < 0) return { prices: {} };

  const row    = rows[rowIdx];
  const prices = {};
  for (let c = 4; c < header.length; c++) {   // product cols start at E (index 4)
    const key = header[c].trim();
    const val = parseFloat(row[c]);
    if (key && !isNaN(val) && val > 0) prices[key] = val;
  }
  return { prices };
}

// ── Submit order ──────────────────────────────────────────────
// Writes one row per product (long format) to customer_orders tab.
function submitOrder(p) {
  const items       = JSON.parse(p.items      || '[]');
  const customer    = JSON.parse(p.customer   || '{}');
  const date        = String(p.date        || '').trim();
  const day         = String(p.day         || '').trim();
  const batch       = String(p.batch       || 'Morning').trim();
  const salesPerson = String(p.salesPerson || '').trim();
  const now         = new Date();

  if (!items.length) return { error: 'No items in order.' };

  const ss = ordersSheet();
  let   sh = ss.getSheetByName('customer_orders');
  if (!sh) {
    sh = ss.insertSheet('customer_orders');
    sh.appendRow([
      'Timestamp', 'Date', 'Day', 'Batch', 'Sales Person',
      'Customer Code', 'Customer Name', 'Location', 'Area',
      'Product Key', 'Product Name', 'Unit',
      'Qty', 'Unit Price (RM)', 'Total (RM)',
      'Sheet Price (RM)', 'Price Overridden?', 'Last Edited At', 'Last Edited By',
    ]);
    sh.setFrozenRows(1);
  }
  const auditCols = _ensureOrderAuditColumns(sh);

  const rows = items.map(item => [
    now,
    date,
    day,
    batch,
    salesPerson,
    customer.code     || '',
    customer.name     || '',
    customer.location || '',
    customer.area     || '',
    item.key,
    item.product,
    item.unit,
    item.qty,
    item.price,
    parseFloat((item.qty * item.price).toFixed(2)),
    item.sheetPrice,
    item.priceOverridden ? 'Yes' : 'No',
  ]);

  const startRow = sh.getLastRow() + 1;
  sh.getRange(startRow, 1, rows.length, rows[0].length).setValues(rows);
  if (String(p.editingExisting || '').toLowerCase() === 'true') {
    const editedBy = String((p.authUser && (p.authUser.name || p.authUser.id)) || 'Unknown');
    sh.getRange(startRow, auditCols.editedAt, rows.length, 1)
      .setValues(rows.map(() => [now]))
      .setNumberFormat('yyyy-mm-dd hh:mm:ss');
    sh.getRange(startRow, auditCols.editedBy, rows.length, 1)
      .setValues(rows.map(() => [editedBy]));
  }
  SpreadsheetApp.flush();
  _syncDebtSalesForDate(date);
  return { success: true, itemsLogged: rows.length };
}

// ── AI voice order parser ─────────────────────────────────────
// Sends spoken text + product catalogue to Gemini, returns { key: qty } map.
// Store your Gemini API key in Apps Script:
//   Project Settings → Script Properties → Add: GEMINI_API_KEY = <your key>
function parseOrder(p) {
  const catalogue = String(p.catalogue || '').trim();
  if (!catalogue) return { error: 'No product catalogue provided.' };

  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey)  return { error: 'GEMINI_API_KEY not set. Go to Apps Script → Project Settings → Script Properties and add your Gemini API key.' };

  const instructions =
    'You are a fresh produce wholesale order assistant in Penang, Malaysia.\n' +
    'Listen to the audio recording of a salesperson speaking a customer order.\n\n' +
    'PRODUCT CATALOGUE (use these exact keys):\n' + catalogue + '\n\n' +
    'Rules:\n' +
    '- Match product names flexibly (e.g. "corn A" → Sweet Corn A (gunny), "sweetcorn B gunny" → Sweet Corn B (gunny))\n' +
    '- Match units flexibly ("bag/beg/guni/gunny" → gunny, "kilo/kg" → kg, "pack/pek" → pack, "pcs/biji" → pcs)\n' +
    '- Numbers can be English or Malay (lima=5, sepuluh=10, dua=2, tiga=3, satu=1)\n' +
    '- If unit not specified for corn, default to gunny\n' +
    '- If grade not specified (A/B/C/D), default to A\n' +
    '- Only include products clearly mentioned with a quantity\n' +
    '- Quantities must be positive numbers\n\n' +
    'Return ONLY valid JSON with two fields — transcript (what was said) and items (product key → qty):\n' +
    '{"transcript":"1 sweet corn A gunny 1 sweet corn B gunny","items":{"Sweet Corn A (gunny)":1,"Sweet Corn B (gunny)":1}}';

  const audioBase64 = String(p.audioBase64 || '').trim();
  const mimeType    = String(p.mimeType    || 'audio/webm').trim();
  if (!audioBase64) return { error: 'No audio data provided.' };

  const parts = [
    { inline_data: { mime_type: mimeType, data: audioBase64 } },
    { text: instructions },
  ];

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=' + apiKey;

  const resp = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    muteHttpExceptions: true,
    payload: JSON.stringify({
      contents: [{ parts: parts }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 512 },
    }),
  });

  const body = JSON.parse(resp.getContentText());
  if (body.error) return { error: 'Gemini error: ' + body.error.message };

  const raw = (body.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return { error: 'Gemini returned unexpected format. Try speaking more clearly.' };

  let parsed;
  try { parsed = JSON.parse(match[0]); } catch(e) { return { error: 'Could not parse Gemini response.' }; }

  const transcript = String(parsed.transcript || '');
  const rawItems   = parsed.items || parsed; // fallback: old flat format

  // Validate — only return keys that exist in the catalogue
  const catSet = new Set(catalogue.split('\n').map(s => s.trim()));
  const validated = {};
  for (const [k, v] of Object.entries(rawItems)) {
    if (k === 'transcript') continue;
    if (catSet.has(k) && typeof v === 'number' && v > 0) validated[k] = v;
  }

  return { items: validated, transcript: transcript };
}

// ── Get orders ────────────────────────────────────────────────
// Returns all rows for a given date (YYYY-MM-DD). Each row includes
// its 1-indexed sheet row number so the client can update/delete it.
function getOrders(p, _cache) {
  const date = String(p.date || '').trim();
  const ss   = (_cache && _cache._oss) ? _cache._oss : ordersSheet();
  const sh   = ss.getSheetByName('customer_orders');
  if (!sh) return { orders: [] };
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return { orders: [] };
  // Read only the original order fields; edit-audit columns stay in Sheets.
  const data = sh.getRange(1, 1, lastRow, 17).getDisplayValues();
  const orders = [];
  data.slice(1).forEach((row, i) => {
    if (date && row[1] !== date) return;
    orders.push({
      row:            i + 2,
      date:           row[1],
      day:            row[2],
      batch:          row[3],
      salesPerson:    row[4],
      customerCode:   row[5],
      customerName:   row[6],
      location:       row[7],
      area:           row[8],
      key:            row[9],
      product:        row[10],
      unit:           row[11],
      qty:            parseFloat(row[12]) || 0,
      price:          parseFloat(row[13]) || 0,
      total:          parseFloat(row[14]) || 0,
      sheetPrice:     parseFloat(row[15]) || 0,
      priceOverridden: row[16] === 'Yes',
    });
  });
  return { orders };
}

// ── Update a single order line (qty and/or price) ─────────────
function updateOrderItem(p) {
  const rowNum  = parseInt(p.row);
  const newQty  = parseFloat(p.qty);
  const newPrice = p.price !== undefined ? parseFloat(p.price) : NaN;
  if (!rowNum || isNaN(newQty) || newQty < 0) return { error: 'Invalid parameters.' };

  const sh = ordersSheet().getSheetByName('customer_orders');
  if (!sh) return { error: 'customer_orders tab not found.' };
  const auditCols = _ensureOrderAuditColumns(sh);
  const date = String(sh.getRange(rowNum, 2).getDisplayValue() || '').trim();

  const price = isNaN(newPrice)
    ? (parseFloat(sh.getRange(rowNum, 14).getDisplayValue()) || 0)
    : newPrice;

  sh.getRange(rowNum, 13).setValue(newQty);
  if (!isNaN(newPrice)) sh.getRange(rowNum, 14).setValue(newPrice);
  sh.getRange(rowNum, 15).setValue(parseFloat((newQty * price).toFixed(2)));
  sh.getRange(rowNum, auditCols.editedAt).setValue(new Date()).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  sh.getRange(rowNum, auditCols.editedBy).setValue(
    String((p.authUser && (p.authUser.name || p.authUser.id)) || 'Unknown')
  );
  SpreadsheetApp.flush();
  _syncDebtSalesForDate(date);
  return { success: true, newTotal: parseFloat((newQty * price).toFixed(2)) };
}

// Create edit metadata columns on older order sheets without shifting existing fields.
function _ensureOrderAuditColumns(sh) {
  const width = Math.max(sh.getLastColumn(), 17);
  const headers = sh.getRange(1, 1, 1, width).getDisplayValues()[0];
  const columns = {};
  [['editedAt', 'Last Edited At'], ['editedBy', 'Last Edited By']].forEach(([key, label]) => {
    let col = headers.indexOf(label) + 1;
    if (!col) {
      col = headers.length + 1;
      sh.getRange(1, col).setValue(label);
      headers.push(label);
    }
    columns[key] = col;
  });
  return columns;
}

// ── Delete a single order line ────────────────────────────────
function deleteOrderItem(p) {
  const rowNum = parseInt(p.row);
  if (!rowNum || rowNum < 2) return { error: 'Invalid row.' };
  const sh = ordersSheet().getSheetByName('customer_orders');
  if (!sh) return { error: 'customer_orders tab not found.' };
  const date = String(sh.getRange(rowNum, 2).getDisplayValue() || '').trim();
  sh.deleteRow(rowNum);
  SpreadsheetApp.flush();
  _syncDebtSalesForDate(date);
  return { success: true };
}

// ── Delete multiple order lines (for edit-order replace) ─────
function deleteOrderRows(p) {
  const rows = JSON.parse(p.rows || '[]').map(Number).filter(n => n > 1);
  if (!rows.length) return { success: true, deleted: 0 };
  const sh = ordersSheet().getSheetByName('customer_orders');
  if (!sh) return { error: 'customer_orders tab not found.' };
  const dates = [...new Set(rows.map(r => String(sh.getRange(r, 2).getDisplayValue() || '').trim()).filter(Boolean))];
  rows.sort((a, b) => b - a);
  rows.forEach(r => sh.deleteRow(r));
  SpreadsheetApp.flush();
  dates.forEach(date => _syncDebtSalesForDate(date));
  return { success: true, deleted: rows.length };
}

// ── Suppliers / Purchase ──────────────────────────────────────
// supplier_list tab in priceSheet: Row 1 = Code | Name | <product keys...>
// Rows 2+ = supplier rows, "v" in a product column = they supply it
function getSuppliers() {
  if (!PURCHASES_SHEET_ID) return { suppliers: [] };
  const ss = purchasesSheet();
  const sh = ss.getSheetByName('supplier_list');
  if (!sh) return { suppliers: [] };
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 4 || lastCol < 3) return { suppliers: [] };
  // Row 1 = category groups, Row 2 = product names, Row 3 = UOM, Row 4+ = suppliers
  const data = sh.getRange(1, 1, lastRow, lastCol).getValues();
  const prodKeys = data[1].slice(2).map(h => String(h).trim()).filter(Boolean);
  const suppliers = [];
  for (let i = 3; i < data.length; i++) {   // start at row 4 (index 3)
    const row  = data[i];
    const code = String(row[0] || '').trim();
    const name = String(row[1] || '').trim();
    if (!name) continue;
    const products = [];
    for (let j = 0; j < prodKeys.length; j++) {
      const val = String(row[j + 2] || '').trim().toLowerCase();
      if (val === 'v' || val === '✓' || val === 'yes' || val === '1') {
        products.push(prodKeys[j]);
      }
    }
    suppliers.push({ code, name, products });
  }
  return { suppliers };
}

// purchases tab in purchasesSheet
// Columns: Timestamp | Date | Day | Submitted By | Supplier Code | Supplier Name
//          | Product | UOM | Qty | Notes
function submitPurchase(p) {
  const date     = String(p.date      || '').trim();
  const by       = String(p.by        || '').trim();
  const suppCode = String(p.suppCode  || '').trim();
  const suppName = String(p.suppName  || '').trim();
  const notes    = String(p.notes     || '').trim();
  const items    = JSON.parse(p.items  || '[]');
  if (!date || !suppName || !items.length) return { error: 'Missing required fields.' };
  const sh = getTab(purchasesSheet(), 'purchases');
  const ts  = new Date();
  const day = Utilities.formatDate(ts, Session.getScriptTimeZone(), 'EEE');

  // Read existing rows to detect duplicates (date + suppCode + product)
  const lastRow = sh.getLastRow();
  const existingData = lastRow >= 2 ? sh.getRange(2, 1, lastRow - 1, 10).getValues() : [];

  items.forEach(item => {
    const qty = parseFloat(item.qty) || 0;
    // Find existing row with same date, suppCode, product
    let found = false;
    for (let i = 0; i < existingData.length; i++) {
      const r = existingData[i];
      if (_dateStr(r[1]) === date && String(r[4]).trim() === suppCode && String(r[6]).trim() === item.product) {
        sh.getRange(i + 2, 9).setValue(qty);  // update qty col
        existingData[i][8] = qty;
        found = true;
        break;
      }
    }
    if (!found) {
      sh.appendRow([ts, date, day, by, suppCode, suppName, item.product, item.uom, qty, notes]);
    }
  });
  SpreadsheetApp.flush();
  return { success: true, count: items.length };
}

function deletePurchaseRow(p) {
  const rowNum = parseInt(p.row);
  if (!rowNum || rowNum < 2) return { error: 'Invalid row.' };
  const sh = purchasesSheet().getSheetByName('purchases');
  if (!sh) return { error: 'purchases tab not found.' };
  sh.deleteRow(rowNum);
  SpreadsheetApp.flush();
  return { success: true };
}

function updatePurchaseRow(p) {
  const rowNum = parseInt(p.row);
  const qty    = parseFloat(p.qty) || 0;
  if (!rowNum || rowNum < 2) return { error: 'Invalid row.' };
  const sh = purchasesSheet().getSheetByName('purchases');
  if (!sh) return { error: 'purchases tab not found.' };
  sh.getRange(rowNum, 9).setValue(qty);  // column 9 = Qty
  SpreadsheetApp.flush();
  return { success: true, newQty: qty };
}

function getPurchases(p) {
  const date = String(p.date || '').trim();
  const sh   = purchasesSheet().getSheetByName('purchases');
  if (!sh) return { rows: [] };
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return { rows: [] };
  const data = sh.getRange(2, 1, lastRow - 1, 10).getValues();
  // Map with actual sheet row number FIRST, then filter — so row numbers are correct
  const rows = data
    .map((r, idx) => ({
      row:      idx + 2,
      date:     _dateStr(r[1]),
      day:      String(r[2]).trim(),
      by:       String(r[3]).trim(),
      suppCode: String(r[4]).trim(),
      suppName: String(r[5]).trim(),
      product:  String(r[6]).trim(),
      uom:      String(r[7]).trim(),
      qty:      parseFloat(r[8]) || 0,
      notes:    String(r[9] || '').trim(),
    }))
    .filter(r => r.product && (!date || r.date === date));
  return { rows };
}

// ── First-time setup ──────────────────────────────────────────
// Run this once from the Apps Script editor after pasting the code.
function firstTimeSetup() {
  // Price Sheet tabs
  const pss = priceSheet();
  _ensureTab(pss, 'price_history', [
    'Record Time', 'Date Updated', 'Day', 'Updated By',
    'Product Key', 'Unit', 'Old Price (RM)', 'New Price (RM)',
    'Change (RM)', 'Change (%)',
  ]);
  const staffListTab = _ensureTab(pss, 'staff_list', ['Staff ID', 'Password', 'Full Name', 'Role']);
  staffListTab.showSheet();
  Logger.log('Price Sheet tabs: OK');

  // Orders Sheet tabs
  const oss = ordersSheet();
  const orderTab = _ensureTab(oss, 'customer_orders', [
    'Timestamp', 'Date', 'Day', 'Batch', 'Sales Person',
    'Customer Code', 'Customer Name', 'Location', 'Area',
    'Product Key', 'Product Name', 'Unit',
    'Qty', 'Unit Price (RM)', 'Total (RM)',
    'Sheet Price (RM)', 'Price Overridden?', 'Last Edited At', 'Last Edited By',
  ]);
  _ensureOrderAuditColumns(orderTab);
  Logger.log('Orders Sheet tabs: OK');

  // Purchases (supplier) Sheet tabs
  if (PURCHASES_SHEET_ID) {
    const bss = purchasesSheet();
    _ensureTab(bss, 'purchases', [
      'Timestamp', 'Date', 'Day', 'Submitted By',
      'Supplier Code', 'Supplier Name',
      'Product', 'UOM', 'Qty', 'Notes',
    ]);
    _ensureTab(bss, 'supplier_list', [
      'Code', 'Name',
      'Sweet Corn A','Sweet Corn B','Sweet Corn C','Sweet Corn D',
      'Pearl Corn A','Pearl Corn B','Pearl Corn D',
      'Yam Bean A','Yam Bean B',
      'Sweet Potato Orange A','Sweet Potato Orange B','Sweet Potato Purple','Sweet Potato White',
      'Thai Taro','Taro / Yam (Keladi)',
      'Pumpkin A','Pumpkin B',
      'Cassava (Ubi Kayu) A','Cassava (Ubi Kayu) B',
      'Red Chilli A','Red Chilli B',
      'Chinese Winter Melon',
      'Holland Yellow Onion','Red Onion',
      'Round Cabbage Cameron','Thai Ginger',
      'Pineapple A','Pineapple B','Pineapple MD2','Pineapple Josa',
      'Amra Fruit A','Amra Fruit B',
      'Guava A','Guava B',
      'Sugar Cane (Tebu)','Chick Peas','Peanut China',
      'Calamansi Lime (Limau Katsuri)',
    ]);
    Logger.log('Purchases Sheet tabs: OK');
  } else {
    Logger.log('PURCHASES_SHEET_ID not set — skipping supplier_list tab.');
  }

  // Closing Stock Sheet tab
  if (CLOSING_STOCK_SHEET_ID) {
    const css = closingStockSheet();
    let csh = css.getSheetByName('closing_stock');
    if (!csh) {
      csh = css.insertSheet('closing_stock');
      csh.appendRow(['Timestamp','Date','Worker','Notes']);
      csh.setFrozenRows(1);
      csh.setFrozenColumns(3);
      Logger.log('Created closing_stock tab.');
    } else {
      Logger.log('closing_stock tab already exists — skipped.');
    }
    Logger.log('Closing Stock Sheet tabs: OK');
  } else {
    Logger.log('CLOSING_STOCK_SHEET_ID not set — skipping closing stock tab.');
  }

  // Planning Sheet tab
  if (PLANNING_SHEET_ID) {
    _driverOverridesSheet();  // auto-creates driver_overrides tab
    _lorryAssignSheet();      // auto-creates lorry_assignments tab
    Logger.log('Planning Sheet tabs: OK');
  } else {
    Logger.log('PLANNING_SHEET_ID not set — skipping driver_overrides tab.');
  }

  Logger.log('firstTimeSetup complete. Deploy the Web App next.');
}

function _ensureTab(ss, name, header) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(header);
    sh.setFrozenRows(1);
    Logger.log('Created tab: ' + name);
  }
  return sh;
}

// ── Closing Stock ─────────────────────────────────────────────
// Wide format: 1 row per day. Columns: Timestamp, Date, Worker, <products...>, Notes
// Products are derived from whatever the frontend sends — new products are added as
// new columns automatically. No STOCK_PRODUCT_KEYS list needed here.

// Normalise a cell value (may be Date object or string) → 'yyyy-MM-dd'
function _dateStr(v) {
  if (!v) return '';
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v).trim();
}

function _getOrCreateStockSheet() {
  const ss = closingStockSheet();
  let sh   = ss.getSheetByName('closing_stock');
  if (!sh) {
    sh = ss.insertSheet('closing_stock');
    sh.appendRow(['Timestamp','Date','Worker','Notes']);
    sh.setFrozenRows(1);
    sh.setFrozenColumns(3);
  }
  return sh;
}

function submitClosingStock(p) {
  if (!CLOSING_STOCK_SHEET_ID) return { error: 'CLOSING_STOCK_SHEET_ID not set in Code.gs.' };
  const date    = String(p.date   || '').trim();
  const worker  = String(p.worker || '').trim();
  const notes   = String(p.notes  || '').trim();
  const entries = JSON.parse(p.entries || '[]'); // [{product, qty}]
  if (!date) return { error: 'No date provided.' };

  const sh = _getOrCreateStockSheet();

  // Read current header row
  let header = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);

  // Auto-add any new product columns before Notes (last col)
  const notesIdx = header.indexOf('Notes');
  entries.forEach(e => {
    if (!header.includes(e.product)) {
      // Insert new column before Notes
      sh.insertColumnBefore(notesIdx + 1); // 1-indexed
      sh.getRange(1, notesIdx + 1).setValue(e.product);
      header.splice(notesIdx, 0, e.product); // update local copy
    }
  });

  // Build qty map
  const qtyMap = {};
  entries.forEach(e => { qtyMap[e.product] = e.qty === '' ? '' : Number(e.qty); });

  // Build wide row
  const row = header.map((col, i) => {
    if (i === 0) return new Date().toISOString();
    if (i === 1) return date;
    if (i === 2) return worker;
    if (col === 'Notes') return notes;
    const v = qtyMap[col];
    return v === undefined ? '' : v;
  });

  // Upsert: find existing row for this date + worker, overwrite; else append
  // Row 1 = header, Row 2 = UOM, data starts row 3 (index 2)
  const data = sh.getDataRange().getValues();
  for (let i = 2; i < data.length; i++) {
    if (_dateStr(data[i][1]) === date && String(data[i][2]).trim() === worker) {
      sh.getRange(i + 1, 1, 1, row.length).setValues([row]);
      SpreadsheetApp.flush();
      return { success: true };
    }
  }
  sh.appendRow(row);
  SpreadsheetApp.flush();
  return { success: true };
}

function getClosingStock(p) {
  if (!CLOSING_STOCK_SHEET_ID) return { error: 'CLOSING_STOCK_SHEET_ID not set in Code.gs.' };
  const date = String(p.date || '').trim();
  const sh   = _getOrCreateStockSheet();
  const data = sh.getDataRange().getDisplayValues();
  if (data.length <= 1) return { entries: [], notes: '', date: '', availableDates: [] };

  const header = data[0];
  const rows   = data.slice(2); // skip row 2 (UOM row), data starts row 3
  const availableDates = rows.map(r => _dateStr(r[1])).filter(Boolean).reverse();
  const targetDate     = date || availableDates[0] || '';
  // Collect all rows for this date (multiple workers)
  const dateRows = rows.filter(r => _dateStr(r[1]) === targetDate);
  if (!dateRows.length) return { entries: [], notes: '', date: targetDate, availableDates };

  // Merge: last-writer-wins per product; track which worker set each product
  const productWorker = {}; // product → workerName
  const productQty    = {}; // product → qty string
  let mergedNotes = '';

  const productTs = {}; // product → timestamp string
  dateRows.forEach(r => {
    const workerName = String(r[2] || '').trim();
    const ts         = String(r[0] || '').trim();
    for (let i = 3; i < header.length - 1; i++) {
      const prod = header[i];
      const qty  = String(r[i] || '').trim();
      if (qty !== '') {
        productQty[prod]    = qty;
        productWorker[prod] = workerName;
        productTs[prod]     = ts;
      }
    }
    const rowNotes = String(r[header.length - 1] || '').trim();
    if (rowNotes) mergedNotes = rowNotes; // last non-empty notes wins
  });

  const entries = [];
  for (let i = 3; i < header.length - 1; i++) {
    const prod = header[i];
    entries.push({ product: prod, qty: productQty[prod] || '', worker: productWorker[prod] || '', ts: productTs[prod] || '' });
  }
  return {
    date:           targetDate,
    notes:          mergedNotes,
    entries,
    availableDates,
  };
}

function getOperationData(p, _cache) {
  const date = String(p.date || '').trim();
  if (!date) return { error: 'No date provided.' };

  const result = { date, opening: {}, purchases: {}, morning: {}, afternoon: {}, kelantan: {} };

  // Use pre-opened sheets if provided (from getAccountData), else open fresh
  const _css = (_cache && _cache._css) || closingStockSheet();
  const _pss = (_cache && _cache._pss) || (PURCHASES_SHEET_ID ? purchasesSheet() : null);
  const _oss = (_cache && _cache._oss) || ordersSheet();

  // 1. Opening stock = latest closing stock BEFORE this date (merge all workers)
  try {
    const csTab = _css.getSheetByName('closing_stock') || _css.insertSheet('closing_stock');
    if (csTab.getLastRow() > 2) {
      const csData   = csTab.getDataRange().getDisplayValues();
      const csHeader = csData[0];
      const csUOM    = csData[1] || [];
      const csRows   = csData.slice(2); // skip header row + UOM row
      const prevDates = [...new Set(csRows.map(r => _dateStr(r[1])).filter(d => d && d < date))];
      if (prevDates.length) {
        const latestPrev = prevDates.sort().pop();
        csRows.filter(r => _dateStr(r[1]) === latestPrev).forEach(r => {
          for (let i = 3; i < csHeader.length - 1; i++) {
            const prod = String(csHeader[i] || '').trim();
            const uom  = String(csUOM[i] || '').trim().toLowerCase();
            const qty  = String(r[i] || '').trim();
            if (prod && qty !== '') {
              const key = uom === 'gny' ? prod + ' (gunny)' : prod;
              result.opening[key] = parseFloat(qty) || 0;
            }
          }
        });
      }
    }
  } catch(e) { result.openingErr = e.message; }

  // 2. Today's purchases from purchases sheet
  if (_pss) {
    try {
      const purTab = _pss.getSheetByName('purchases');
      if (purTab && purTab.getLastRow() > 1) {
        purTab.getDataRange().getDisplayValues().slice(1).forEach(r => {
          if (_dateStr(r[1]) !== date) return;
          const prod = String(r[6] || '').trim();
          const uom  = String(r[7] || '').trim();
          const qty  = parseFloat(r[8]) || 0;
          const key  = uom ? prod + ' (' + uom.toLowerCase() + ')' : prod;
          if (prod && qty) result.purchases[key] = (result.purchases[key] || 0) + qty;
        });
      }
    } catch(e) {}
  }

  // Load sticker preference map from customer_list (col 0=code, col 6=sticker "v")
  const stickerMap = {}; // customerCode → true/false
  try {
    const custSh = priceSheet().getSheetByName('customer_list');
    if (custSh && custSh.getLastRow() > 1) {
      custSh.getDataRange().getValues().slice(1).forEach(r => {
        const code = String(r[0] || '').trim();
        if (code) stickerMap[code] = String(r[6] || '').trim().toLowerCase() === 'v';
      });
    }
  } catch(e) {}

  // Keys that need sticker/no-sticker split (non-S = no sticker, S = sticker)
  const STICKER_KEYS = {
    'Sweet Corn 2in1 (bag)':   'Sweet Corn 2in1 S (bag)',
    'Sweet Corn 2in1 (pack)':  'Sweet Corn 2in1 S (pack)',
    'Pearl Corn 2in1 (bag)':   'Pearl Corn 2in1 S (bag)',
    'Pearl Corn 2in1 (pack)':  'Pearl Corn 2in1 S (pack)',
  };

  // 3. Today's orders split by batch (Morning / Afternoon)
  try {
    const ordTab = _oss.getSheetByName('customer_orders');
    if (ordTab && ordTab.getLastRow() > 1) {
      ordTab.getDataRange().getValues().slice(1).forEach(r => {
        if (_dateStr(r[1]) !== date) return;
        const batch = String(r[3] || '').trim();
        const custCode = String(r[5] || '').trim();
        let   key   = String(r[9] || '').trim();  // ProductKey col
        const qty   = parseFloat(r[12]) || 0;      // Qty col
        if (!key || !qty) return;
        // Reroute 2in1 orders to sticker key if customer has sticker preference
        if (STICKER_KEYS[key] && stickerMap[custCode] === true) key = STICKER_KEYS[key];
        const location = String(r[7] || '').trim().toLowerCase();
        const slot = location === 'kelantan' ? 'kelantan' : (batch === 'Afternoon' ? 'afternoon' : 'morning');
        result[slot][key] = (result[slot][key] || 0) + qty;
      });
    }
  } catch(e) { result.ordersErr = e.message; }

  return result;
}

// ── Dev helper: hash a password ───────────────────────────────
// Change the plain-text values below, run this function, then copy the
// hashes into Column B of the staff_list tab to enable hashed storage.
function hashPasswords() {
  const toHash = [
    'admin123',
    'sales123',
    'yourpassword',
  ];
  toHash.forEach(p => Logger.log(p + '  →  ' + sha256(p)));
}


// ============================================================
// ── Driver overrides (planning tab) ──────────────────────────

function _driverOverridesSheet() {
  const ss = planningSheet();
  let sh = ss.getSheetByName('driver_overrides');
  if (!sh) {
    sh = ss.insertSheet('driver_overrides');
    sh.appendRow(['Date', 'CustomerCode', 'Driver']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function getPlanningData(p) {
  // Open each spreadsheet once and reuse
  const ordersSS   = ordersSheet();
  const planningSS = planningSheet();
  const priceSS    = priceSheet();
  const rackSS     = rackSheet();

  // 1. Orders for the date
  const ordersResult = getOrders(p, { _oss: ordersSS });

  // 2. Driver overrides / locations / lorry / kelantan
  const overridesResult = getDriverOverrides(p, { _pss: planningSS, _prSS: priceSS });

  // 3. Rack data
  const rackResult = getRackData(p, { _rss: rackSS });

  // 4. Debtor data
  const debtorResult = getDebtorData({ _prSS: priceSS });
  const debtLedger = _getDebtCollectionData(String(p.date || '').trim(), debtorResult.balances);

  return {
    orders:      ordersResult.orders || [],
    overrides:   overridesResult.overrides   || {},
    lorryAssign: overridesResult.lorryAssign || {},
    lorryPlates: overridesResult.lorryPlates || [],
    locations:   overridesResult.locations   || {},
    drivers:     overridesResult.drivers     || [],
    kelantanOrder: overridesResult.kelantanOrder || {},
    balances:    rackResult.balances  || {},
    todayRows:   rackResult.todayRows || {},
    debtorBal:   debtLedger.balances || {},
    debtToday:   debtLedger.today || {},
    cashCodes:   debtorResult.cashCodes || {},
  };
}

// Debt collection ledger lives beside the debtor balances. The main debtor tab
// stores the opening balance in the managed opening-balance column and live balance in N.
// Each daily row adds that day's order total and subtracts the amount actually collected.
function _debtCollectionSheet(ss) {
  let sh = ss.getSheetByName('debt_collections');
  if (!sh) {
    sh = ss.insertSheet('debt_collections');
    sh.appendRow(['Date', 'CustomerCode', 'CustomerName', 'SalesAdded', 'Collected']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function _getOpeningDebtBalances() {
  // Keep opening and current balances on the existing debtor balance tab.
  // The helper tab is used only once to migrate its original opening values.
  const ss = SpreadsheetApp.openById(DEBTOR_SHEET_ID);
  const main = ss.getSheets()[0];
  if (!main || main.getLastRow() < 2) return {};

  const headerWidth = Math.max(main.getLastColumn(), 14);
  const headers = main.getRange(1, 1, 1, headerWidth).getDisplayValues()[0];
  let openingCol = headers.indexOf('WonderfulVF Opening Balance') + 1;
  const needsMigration = !openingCol;
  if (needsMigration) {
    const legacyOpeningCol = headers.indexOf('FreshTrack Opening Balance') + 1;
    if (legacyOpeningCol) {
      openingCol = legacyOpeningCol;
    } else {
      openingCol = headerWidth + 1;
    }
    main.getRange(1, openingCol).setValue('WonderfulVF Opening Balance');
  }

  const count = main.getLastRow() - 1;
  const rows = main.getRange(2, 1, count, openingCol).getValues();
  const legacy = {};
  if (needsMigration) {
    const oldOpening = ss.getSheetByName('debt_opening_balances');
    if (oldOpening && oldOpening.getLastRow() > 1) {
      oldOpening.getRange(2, 1, oldOpening.getLastRow() - 1, 2).getValues().forEach(r => {
        const code = String(r[0] || '').trim();
        if (code) legacy[code] = parseFloat(r[1]) || 0;
      });
    }
  }

  // If an old helper row is missing, derive its opening amount from the
  // current balance minus all ledger movements so we do not double-count.
  const hasMissing = rows.some(r => r[openingCol - 1] === '' || r[openingCol - 1] == null);
  let netByCode = {};
  if (needsMigration || hasMissing) {
    const ledger = _debtCollectionSheet(ss);
    if (ledger.getLastRow() > 1) {
      ledger.getRange(2, 1, ledger.getLastRow() - 1, 5).getValues().forEach(r => {
        const code = String(r[1] || '').trim();
        if (code) netByCode[code] = (netByCode[code] || 0) + (parseFloat(r[3]) || 0) - (parseFloat(r[4]) || 0);
      });
    }
  }

  const balances = {}, openingValues = [];
  rows.forEach(r => {
    const code = String(r[0] || '').trim();
    const saved = r[openingCol - 1];
    let opening;
    if (saved !== '' && saved != null) opening = parseFloat(saved) || 0;
    else if (Object.prototype.hasOwnProperty.call(legacy, code)) opening = legacy[code];
    else opening = (parseFloat(r[13]) || 0) - (netByCode[code] || 0);
    openingValues.push([opening]);
    if (code) balances[code] = opening;
  });
  if (openingValues.length) main.getRange(2, openingCol, openingValues.length, 1).setValues(openingValues);
  return balances;
}

function _writeCurrentDebtorBalances() {
  const ss = SpreadsheetApp.openById(DEBTOR_SHEET_ID), main = ss.getSheets()[0];
  const opening = _getOpeningDebtBalances(), ledger = _debtCollectionSheet(ss), net = {};
  if (ledger.getLastRow() > 1) ledger.getRange(2, 1, ledger.getLastRow() - 1, 5).getValues().forEach(r => {
    const code = String(r[1] || '').trim();
    if (code) net[code] = (net[code] || 0) + (parseFloat(r[3]) || 0) - (parseFloat(r[4]) || 0);
  });
  if (main && main.getLastRow() > 1) {
    const count = main.getLastRow() - 1;
    const codes = main.getRange(2, 1, count, 1).getValues();
    const current = main.getRange(2, 14, count, 1).getValues();
    const values = codes.map((r, i) => {
      const code = String(r[0] || '').trim();
      return [opening[code] === undefined ? current[i][0] : opening[code] + (net[code] || 0)];
    });
    main.getRange(2, 14, count, 1).setValues(values);
  }
  SpreadsheetApp.flush();
}

function _syncDebtSalesForDate(date) {
  if (!date) return;
  const cashCodes = getDebtorData().cashCodes, orders = ordersSheet().getSheetByName('customer_orders');
  const sales = {}, names = {};
  if (orders && orders.getLastRow() > 1) orders.getDataRange().getDisplayValues().slice(1).forEach(r => {
    if (String(r[1] || '').trim() !== date) return;
    const code = String(r[5] || '').trim();
    if (!code || cashCodes[code] !== true) return;
    sales[code] = (sales[code] || 0) + (parseFloat(r[14]) || 0);
    names[code] = String(r[6] || '').trim();
  });
  const ss = SpreadsheetApp.openById(DEBTOR_SHEET_ID), sh = _debtCollectionSheet(ss);
  const data = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues() : [];
  const found = {};
  data.forEach((r, i) => {
    const cell = r[0];
    const rowDate = cell instanceof Date ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(cell || '').trim().split(' ')[0];
    const code = String(r[1] || '').trim();
    if (rowDate !== date || !code) return;
    sh.getRange(i + 2, 1, 1, 5).setValues([[date, code, names[code] || r[2], sales[code] || 0, parseFloat(r[4]) || 0]]);
    found[code] = true;
  });
  Object.keys(sales).forEach(code => { if (!found[code]) sh.appendRow([date, code, names[code] || '', sales[code], 0]); });
  _writeCurrentDebtorBalances();
}

function _getDebtCollectionData(date, openingBalances) {
  const sh = _debtCollectionSheet(SpreadsheetApp.openById(DEBTOR_SHEET_ID));
  const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues() : [];
  const netBefore = {}, today = {};
  rows.forEach(r => {
    const rowDate = r[0] instanceof Date
      ? Utilities.formatDate(r[0], Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(r[0] || '').trim().split(' ')[0];
    const code = String(r[1] || '').trim();
    if (!code) return;
    const sales = parseFloat(r[3]) || 0, collected = parseFloat(r[4]) || 0;
    if (rowDate === date) today[code] = { collected };
    if (rowDate < date) netBefore[code] = (netBefore[code] || 0) + sales - collected;
  });
  const balances = {};
  Object.keys(openingBalances || {}).forEach(code => balances[code] = (parseFloat(openingBalances[code]) || 0) + (netBefore[code] || 0));
  Object.keys(netBefore).forEach(code => { if (balances[code] === undefined) balances[code] = netBefore[code]; });
  return { balances, today };
}

function saveDebtCollected(p) {
  const date = String(p.date || '').trim(), code = String(p.customerCode || '').trim();
  const name = String(p.customerName || '').trim();
  const collected = Math.max(0, parseFloat(p.collected) || 0);
  if (!date || !code) return { error: 'Missing date or customerCode' };
  _syncDebtSalesForDate(date);
  const sh = _debtCollectionSheet(SpreadsheetApp.openById(DEBTOR_SHEET_ID));
  const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues() : [];
  for (let i = 0; i < rows.length; i++) {
    const cell = rows[i][0];
    const rowDate = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim().split(' ')[0];
    if (rowDate === date && String(rows[i][1] || '').trim() === code) {
      sh.getRange(i + 2, 1, 1, 5).setValues([[date, code, name, parseFloat(rows[i][3]) || 0, collected]]);
      _writeCurrentDebtorBalances();
      return { ok: true };
    }
  }
  sh.appendRow([date, code, name, 0, collected]);
  _writeCurrentDebtorBalances();
  return { ok: true };
}

function getDriverOverrides(p, _cache) {
  const date = String(p.date || '').trim();
  const planningSS = (_cache && _cache._pss) ? _cache._pss : planningSheet();

  // Load driver_location (area → driver mapping)
  const locSh = planningSS.getSheetByName('driver_location');
  const locations = {}, driverSet = new Set();
  if (locSh) {
    locSh.getDataRange().getValues().slice(1).forEach(r => {
      const loc = String(r[0]).trim(), drv = String(r[1]).trim();
      if (loc && drv) { locations[loc] = drv; driverSet.add(drv); }
    });
  }

  // Load driver_list tab as master driver list (col A = driver name, row 1 = header)
  const driverListSh = planningSS.getSheetByName('driver_list');
  if (driverListSh && driverListSh.getLastRow() > 1) {
    driverListSh.getDataRange().getValues().slice(1).forEach(r => {
      const drv = String(r[0] || '').trim();
      if (drv) driverSet.add(drv);
    });
  }
  const drivers = [...driverSet].sort();

  // Load lorry_plate_num
  const lorrySh = planningSS.getSheetByName('lorry_plate_num');
  const lorryPlates = [];
  if (lorrySh) {
    lorrySh.getDataRange().getValues().slice(1).forEach(r => {
      const p = String(r[0]).trim(); if (p) lorryPlates.push(p);
    });
  }

  // Load kelantan_order delivery sequence from price sheet
  const kelantanOrder = {};
  try {
    const pss = (_cache && _cache._prSS) ? _cache._prSS : priceSheet();
    const kelSh = pss.getSheetByName('kelantan_order');
    if (kelSh) {
      kelSh.getDataRange().getValues().slice(2).forEach(r => { // skip 2 header rows
        const seq  = parseFloat(r[0]);
        const code = String(r[1] || '').trim();
        if (!isNaN(seq) && code) kelantanOrder[code] = seq;
      });
    }
  } catch(e) {}

  if (!date) return { overrides: {}, locations, drivers, lorryPlates, lorryAssign: {}, kelantanOrder };

  // Load driver overrides
  const sh = _driverOverridesSheet(), data = sh.getDataRange().getValues();
  const overrides = {};
  for (let i = 1; i < data.length; i++) {
    const cell = data[i][0];
    const rowDate = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim();
    if (rowDate === date) overrides[String(data[i][1])] = String(data[i][2]);
  }

  // Load lorry assignments for this date
  const lorryAssign = _getLorryAssignments(date);
  return { overrides, locations, drivers, lorryPlates, lorryAssign, kelantanOrder };
}

function _lorryAssignSheet() {
  const ss = planningSheet();
  let sh = ss.getSheetByName('lorry_assignments');
  if (!sh) {
    sh = ss.insertSheet('lorry_assignments');
    sh.appendRow(['Driver', 'LorryPlate']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function _getLorryAssignments(date) {
  // Date-specific: col 0=Date, col 1=Driver, col 2=LorryPlate
  const sh = _lorryAssignSheet(), data = sh.getDataRange().getValues();
  const assign = {};
  for (let i = 1; i < data.length; i++) {
    const cell = data[i][0];
    const rowDate = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim();
    const driver = String(data[i][1] || '').trim();
    const plate  = String(data[i][2] || '').trim();
    if (rowDate === date && driver && plate) assign[driver] = plate;
  }
  return assign;
}

function saveLorryAssignment(p) {
  const date   = String(p.date   || '').trim();
  const driver = String(p.driver || '').trim();
  const plate  = p.plate ? String(p.plate).trim() : null;
  if (!date || !driver) return { error: 'Missing date or driver' };
  const sh = _lorryAssignSheet(), data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const cell = data[i][0];
    const rowDate = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim();
    const rowDriver = String(data[i][1] || '').trim();
    if (rowDate === date && rowDriver === driver) {
      if (plate === null) sh.deleteRow(i + 1);
      else sh.getRange(i + 1, 3).setValue(plate);
      return { ok: true };
    }
  }
  if (plate !== null) sh.appendRow([date, driver, plate]);
  return { ok: true };
}

function saveDriverOverride(p) {
  const date         = String(p.date         || '').trim();
  const customerCode = String(p.customerCode || '').trim();
  const driver       = p.driver ? String(p.driver).trim() : null;
  if (!date || !customerCode) return { error: 'Missing date or customerCode' };

  const sh   = _driverOverridesSheet();
  const data = sh.getDataRange().getValues();

  // Find existing row for this date + customerCode
  for (let i = 1; i < data.length; i++) {
    const cell = data[i][0];
    const rowDate = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim();
    if (rowDate === date && String(data[i][1]) === customerCode) {
      if (driver === null) {
        sh.deleteRow(i + 1); // reset to default — remove row
      } else {
        sh.getRange(i + 1, 3).setValue(driver);
      }
      return { ok: true };
    }
  }

  // No existing row — append if setting a driver
  if (driver !== null) {
    sh.appendRow([date, customerCode, driver]);
  }
  return { ok: true };
}

// ── Rack tracking ────────────────────────────────────────────

function getRackData(p, _cache) {
  const date = String(p.date || '').trim();
  const rss  = (_cache && _cache._rss) ? _cache._rss : rackSheet();
  const sh = rss.getSheetByName('rack_balance');
  if (!sh || sh.getLastRow() < 2) return { balances: {}, todayRows: {} };
  const data = sh.getDataRange().getValues();
  // Cols: 0=Date, 1=CustCode, 2=CustName, 3=RackBalance, 4=Sales, 5=ToCollect, 6=Collected, 7=NewRackBalance
  const latestBalance = {}; // customerCode → newRackBalance from most recent row (any date)
  const todayRows = {};     // customerCode → { collected, newRackBalance } for today
  for (let i = 1; i < data.length; i++) {
    const cell = data[i][0];
    const rowDate = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim().split(' ')[0];
    const code    = String(data[i][1] || '').trim();
    if (!code) continue;
    // No-date rows are opening balance setup rows — col 3 is the initial RackBalance
    if (!rowDate) {
      if (latestBalance[code] === undefined) latestBalance[code] = parseFloat(data[i][3]) || 0;
      continue;
    }
    const newBal    = parseFloat(data[i][7]) || 0;
    const collected = parseFloat(data[i][6]) || 0;
    if (rowDate === date) {
      todayRows[code] = { collected, newRackBalance: newBal };
    } else {
      latestBalance[code] = newBal;
    }
  }
  return { balances: latestBalance, todayRows };
}

function saveRackCollected(p) {
  const date      = String(p.date         || '').trim();
  const code      = String(p.customerCode || '').trim();
  const name      = String(p.customerName || '').trim();
  const prevBal   = parseFloat(p.prevBalance) || 0;
  const sales     = parseFloat(p.sales)       || 0;
  const toCollect = prevBal + sales;
  const collected = parseFloat(p.collected)   || 0;
  const newBal    = toCollect - collected;
  if (!date || !code) return { error: 'Missing date or customerCode' };
  const sh   = rackSheet().getSheetByName('rack_balance');
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const cell = data[i][0];
    const rowDate = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim().split(' ')[0];
    if (rowDate === date && String(data[i][1]).trim() === code) {
      sh.getRange(i + 1, 4, 1, 5).setValues([[prevBal, sales, toCollect, collected, newBal]]);
      return { ok: true, newRackBalance: newBal };
    }
  }
  sh.appendRow([date, code, name, prevBal, sales, toCollect, collected, newBal]);
  return { ok: true, newRackBalance: newBal };
}

function getRackHistory(p) {
  const code = String(p.customerCode || '').trim();
  const sh = rackSheet().getSheetByName('rack_balance');
  if (!sh || sh.getLastRow() < 2) return { history: [] };
  const data = sh.getDataRange().getValues();
  const history = [];
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][1] || '').trim() !== code) continue;
    const cell = data[i][0];
    if (!cell) continue; // skip setup rows with no date
    const d = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim().split(' ')[0];
    if (!d) continue;
    history.push({
      date:        d,
      prevBalance: parseFloat(data[i][3]) || 0,
      sales:       parseFloat(data[i][4]) || 0,
      toCollect:   parseFloat(data[i][5]) || 0,
      collected:   parseFloat(data[i][6]) || 0,
      newBalance:  parseFloat(data[i][7]) || 0,
    });
  }
  // newest first
  history.reverse();
  return { history };
}

function getAllCustomerRack() {
  const sh = rackSheet().getSheetByName('rack_balance');
  if (!sh || sh.getLastRow() < 2) return { customers: [] };
  const data = sh.getDataRange().getValues();
  // Cols: 0=Date, 1=Code, 2=Name, 3=RackBalance(setup)/prevBal, 7=NewRackBalance
  const latestBalance = {}; // code → balance
  const nameMap       = {}; // code → name
  for (let i = 1; i < data.length; i++) {
    const code = String(data[i][1] || '').trim();
    const name = String(data[i][2] || '').trim();
    if (!code) continue;
    if (!nameMap[code]) nameMap[code] = name;
    const cell = data[i][0];
    const hasDate = cell instanceof Date ? true : !!String(cell || '').trim();
    if (!hasDate) {
      // setup row — only use if no dated row seen yet
      if (latestBalance[code] === undefined) latestBalance[code] = parseFloat(data[i][3]) || 0;
    } else {
      const newBal = parseFloat(data[i][7]);
      if (!isNaN(newBal)) latestBalance[code] = newBal;
    }
  }
  const customers = Object.keys(latestBalance).map(code => ({
    code, name: nameMap[code] || code, balance: latestBalance[code]
  })).sort((a, b) => a.name.localeCompare(b.name));
  return { customers };
}

function getAllSupplierRack() {
  const sh = rackSheet().getSheetByName('purchase_rack_bal');
  if (!sh || sh.getLastRow() < 2) return { suppliers: [] };
  const data = sh.getDataRange().getValues();
  // Cols: 0=Date, 1=SupplierCode, 2=SupplierName, 3=RackBalance(setup), 4=PurchaseRack, 5=GivenBack, 6=NewRackBalance
  const latestBalance  = {};
  const latestDate     = {};
  const nameMap        = {};
  for (let i = 1; i < data.length; i++) {
    const code = String(data[i][1] || '').trim();
    const name = String(data[i][2] || '').trim();
    if (!code) continue;
    if (!nameMap[code]) nameMap[code] = name;
    const cell = data[i][0];
    const hasDate = cell instanceof Date ? true : !!String(cell || '').trim();
    if (!hasDate) {
      if (latestBalance[code] === undefined) latestBalance[code] = parseFloat(data[i][3]) || 0;
    } else {
      const dateStr = cell instanceof Date
        ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(cell).trim().split(' ')[0];
      const newBal = parseFloat(data[i][6]);
      if (!isNaN(newBal)) { latestBalance[code] = newBal; latestDate[code] = dateStr; }
    }
  }
  const suppliers = Object.keys(latestBalance).map(code => ({
    code, name: nameMap[code] || code, balance: latestBalance[code], latestDate: latestDate[code] || ''
  })).sort((a, b) => a.name.localeCompare(b.name));
  return { suppliers };
}

function getSupplierRackHistory(p) {
  const code = String(p.supplierCode || '').trim();
  const sh = rackSheet().getSheetByName('purchase_rack_bal');
  if (!sh || sh.getLastRow() < 2) return { history: [] };
  const data = sh.getDataRange().getValues();
  const history = [];
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][1] || '').trim() !== code) continue;
    const cell = data[i][0];
    if (!cell) continue;
    const d = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell).trim().split(' ')[0];
    if (!d) continue;
    history.push({
      date:        d,
      prevBalance: parseFloat(data[i][3]) || 0,
      purchaseRack: parseFloat(data[i][4]) || 0,
      givenBack:   parseFloat(data[i][5]) || 0,
      newBalance:  parseFloat(data[i][6]) || 0,
    });
  }
  history.reverse();
  return { history };
}

function getShopRack() {
  const sh = rackSheet().getSheetByName('shop_rack');
  if (!sh || sh.getLastRow() < 2) return { rows: [] };
  const data = sh.getDataRange().getValues();
  // Cols: 0=Date,1=PrevBalance,2=SalesRack,3=CollectedRack,4=PurchaseRack,5=GivenBack,6=Thrown,7=NewBalance
  const startRow = String(data[0][0]).trim() === 'Date' ? 1 : 0;
  const rows = [];
  for (let i = startRow; i < data.length; i++) {
    const cell = data[i][0];
    if (!cell) continue;
    const d = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell).trim().split(' ')[0];
    if (!d) continue;
    rows.push({
      date:      d,
      prev:      parseFloat(data[i][1]) || 0,
      sales:     parseFloat(data[i][2]) || 0,
      collected: parseFloat(data[i][3]) || 0,
      purchase:  parseFloat(data[i][4]) || 0,
      givenBack: parseFloat(data[i][5]) || 0,
      thrown:    parseFloat(data[i][6]) || 0,
      newBal:    parseFloat(data[i][7]) || 0,
    });
  }
  rows.sort((a, b) => b.date.localeCompare(a.date));
  return { rows };
}

function loadShopRackDay(p) {
  const date = String(p.date || '').trim();
  if (!date) return { error: 'No date provided' };
  const rss = rackSheet();

  // Sum sales rack + collected rack for this date from rack_balance
  const rbSh = rss.getSheetByName('rack_balance');
  let totalSales = 0, totalCollected = 0;
  if (rbSh && rbSh.getLastRow() > 1) {
    const rbData = rbSh.getDataRange().getValues();
    for (let i = 1; i < rbData.length; i++) {
      const cell = rbData[i][0];
      const d = cell instanceof Date
        ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(cell || '').trim().split(' ')[0];
      if (d !== date) continue;
      totalSales     += parseFloat(rbData[i][4]) || 0; // Sales col
      totalCollected += parseFloat(rbData[i][6]) || 0; // Collected col
    }
  }

  // Sum purchase rack + given back for this date from purchase_rack_bal
  const prbSh = rss.getSheetByName('purchase_rack_bal');
  let totalPurchase = 0, totalGivenBack = 0;
  if (prbSh && prbSh.getLastRow() > 1) {
    const prbData = prbSh.getDataRange().getValues();
    for (let i = 1; i < prbData.length; i++) {
      const cell = prbData[i][0];
      const d = cell instanceof Date
        ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(cell || '').trim().split(' ')[0];
      if (d !== date) continue;
      totalPurchase  += parseFloat(prbData[i][4]) || 0; // Purchase Rack col
      totalGivenBack += parseFloat(prbData[i][5]) || 0; // Given back col
    }
  }

  // Find previous day's balance + preserve existing Thrown value for this date
  const shopSh = _ensureShopRackTab(rss);
  const shopData = shopSh.getLastRow() > 1 ? shopSh.getDataRange().getValues() : [];
  const startRow = shopData.length > 0 && String(shopData[0][0]).trim() === 'Date' ? 1 : 0;
  let prevBal = 0, prevDate = '', thisRowIdx = -1, existingThrown = 0;
  for (let i = startRow; i < shopData.length; i++) {
    const cell = shopData[i][0];
    const d = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim().split(' ')[0];
    if (!d) continue;
    if (d === date) { thisRowIdx = i; existingThrown = parseFloat(shopData[i][6]) || 0; continue; }
    if (d < date && d > prevDate) { prevDate = d; prevBal = parseFloat(shopData[i][7]) || 0; }
  }

  const newBal = prevBal - totalSales + totalCollected + totalPurchase - totalGivenBack - existingThrown;
  const rowData = [date, prevBal, totalSales, totalCollected, totalPurchase, totalGivenBack, existingThrown, newBal];

  if (thisRowIdx >= 0) {
    shopSh.getRange(thisRowIdx + 1, 1, 1, 8).setValues([rowData]);
  } else {
    shopSh.appendRow(rowData);
  }
  SpreadsheetApp.flush();
  return getShopRack();
}

function saveShopRackThrown(p) {
  const date   = String(p.date   || '').trim();
  const thrown = parseFloat(p.thrown) || 0;
  if (!date) return { error: 'No date' };
  const shopSh = _ensureShopRackTab(rackSheet());
  const shopData = shopSh.getLastRow() > 1 ? shopSh.getDataRange().getValues() : [];
  const startRow = shopData.length > 0 && String(shopData[0][0]).trim() === 'Date' ? 1 : 0;
  for (let i = startRow; i < shopData.length; i++) {
    const cell = shopData[i][0];
    const d = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim().split(' ')[0];
    if (d !== date) continue;
    const prev      = parseFloat(shopData[i][1]) || 0;
    const sales     = parseFloat(shopData[i][2]) || 0;
    const collected = parseFloat(shopData[i][3]) || 0;
    const purchase  = parseFloat(shopData[i][4]) || 0;
    const givenBack = parseFloat(shopData[i][5]) || 0;
    const newBal    = prev - sales + collected + purchase - givenBack - thrown;
    shopSh.getRange(i + 1, 7, 1, 2).setValues([[thrown, newBal]]);
    SpreadsheetApp.flush();
    return getShopRack();
  }
  return { error: 'Row not found for date ' + date + '. Load this date first.' };
}

function _ensureShopRackTab(rss) {
  let sh = rss.getSheetByName('shop_rack');
  if (!sh) sh = rss.insertSheet('shop_rack');
  if (sh.getLastRow() === 0) {
    sh.appendRow(['Date','Prev Balance','Sales Rack','Collected Rack','Purchase Rack','Given Back','Thrown','New Balance']);
  }
  return sh;
}

function getAccountData(p) {
  const date = String(p.date || '').trim();
  if (!date) return { error: 'No date provided.' };

  // Open spreadsheets once and cache — pass pre-opened sheets into getOperationData
  const _oss = ordersSheet();
  const _css = closingStockSheet();
  const _pss = PURCHASES_SHEET_ID ? purchasesSheet() : null;

  // Reuse getOperationData but with cached sheets to avoid re-opening
  const opResult = getOperationData(p, { _oss, _css, _pss });

  // Build driver location map and date override map
  const locationMap  = {};
  const overridesMap = {};
  let   lorryAssign  = {};
  try {
    const planningSS = planningSheet();
    const locSh = planningSS.getSheetByName('driver_location');
    if (locSh) {
      locSh.getDataRange().getValues().slice(1).forEach(r => {
        const area   = String(r[0] || '').trim();
        const driver = String(r[1] || '').trim();
        if (area && driver) locationMap[area] = driver;
      });
    }
    const overSh   = _driverOverridesSheet();
    const overData = overSh.getDataRange().getValues();
    for (let i = 1; i < overData.length; i++) {
      const cell    = overData[i][0];
      const rowDate = cell instanceof Date
        ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(cell || '').trim();
      if (rowDate === date) overridesMap[String(overData[i][1]).trim()] = String(overData[i][2]).trim();
    }
    lorryAssign = _getLorryAssignments(date);
  } catch(e) {}

  // Scan afternoon orders for gunny products, grouped by driver (reuse cached _oss)
  const GUNNY_KEYS = new Set([
    'Sweet Corn A (gunny)','Sweet Corn B (gunny)','Sweet Corn C (gunny)',
    'Sweet Corn D (gunny)','Sweet Corn DD (gunny)',
    'Pearl Corn A (gunny)','Pearl Corn B (gunny)','Pearl Corn D (gunny)','Pearl Corn DD (gunny)'
  ]);
  const afternoonByDriver = {};
  try {
    const ordTab = _oss.getSheetByName('customer_orders');
    if (ordTab && ordTab.getLastRow() > 1) {
      ordTab.getDataRange().getValues().slice(1).forEach(r => {
        if (_dateStr(r[1]) !== date) return;
        if (String(r[3] || '').trim() !== 'Afternoon') return;
        const key = String(r[9] || '').trim();
        if (!GUNNY_KEYS.has(key)) return;
        const qty = parseFloat(r[12]) || 0;
        if (!qty) return;
        const custCode = String(r[5] || '').trim();
        const area     = String(r[8] || '').trim();
        const driver   = overridesMap[custCode] || locationMap[area] || 'Unassigned';
        if (!afternoonByDriver[driver]) afternoonByDriver[driver] = {};
        afternoonByDriver[driver][key] = (afternoonByDriver[driver][key] || 0) + qty;
      });
    }
  } catch(e) {}

  // Today's closing stock (reuse cached _css)
  const closingToday = {};
  try {
    const csTab = _css.getSheetByName('closing_stock');
    if (csTab && csTab.getLastRow() > 2) {
      const csData   = csTab.getDataRange().getDisplayValues();
      const csHeader = csData[0];
      const csUOM    = csData[1] || [];
      csData.slice(2).filter(r => _dateStr(r[1]) === date).forEach(r => {
        for (let i = 3; i < csHeader.length - 1; i++) {
          const prod = String(csHeader[i] || '').trim();
          const uom  = String(csUOM[i] || '').trim().toLowerCase();
          const qty  = String(r[i] || '').trim();
          if (prod && qty !== '') {
            const key = uom === 'gny' ? prod + ' (gunny)' : prod;
            closingToday[key] = parseFloat(qty) || 0;
          }
        }
      });
    }
  } catch(e) {}

  return { ...opResult, afternoonByDriver, lorryAssign, closingToday };
}

function getPurchaseRackData(p) {
  const date = String(p.date || '').trim();
  const sh   = rackSheet().getSheetByName('purchase_rack_bal');
  if (!sh || sh.getLastRow() < 2) return { balances: {} };
  const data = sh.getDataRange().getValues();
  // Cols: 0=Date, 1=SupplierCode, 2=SupplierName, 3=RackBalance, 4=PurchaseRack, 5=GivenBack, 6=NewRackBalance
  const latestBalance = {}; // suppCode → newRackBalance (from most recent row before today)
  const todayGiven    = {}; // suppCode → givenBack (for today's date)
  for (let i = 1; i < data.length; i++) {
    const cell = data[i][0];
    const rowDate = cell instanceof Date
      ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
      : String(cell || '').trim();
    const code = String(data[i][1] || '').trim();
    if (!code) continue;
    if (!rowDate) {
      // Opening balance row
      if (latestBalance[code] === undefined) latestBalance[code] = parseFloat(data[i][3]) || 0;
      continue;
    }
    const newBal  = parseFloat(data[i][6]) || 0;
    const given   = parseFloat(data[i][5]) || 0;
    if (rowDate === date) {
      todayGiven[code] = given;
    } else {
      latestBalance[code] = newBal;
    }
  }
  return { balances: latestBalance, todayGiven };
}

function savePurchaseRack(p) {
  const date  = String(p.date || '').trim();
  const items = JSON.parse(p.items || '[]');
  if (!date || !items.length) return { error: 'Missing date or items.' };
  const sh   = rackSheet().getSheetByName('purchase_rack_bal');
  if (!sh) return { error: 'purchase_rack_bal sheet not found.' };
  const data = sh.getDataRange().getValues();
  items.forEach(item => {
    const code    = String(item.suppCode  || '').trim();
    const name    = String(item.suppName  || '').trim();
    const prev    = parseFloat(item.prevBalance)  || 0;
    const purRack = parseFloat(item.purchaseRack) || 0;
    const given   = parseFloat(item.givenBack)    || 0;
    const newBal  = prev - purRack + given;
    // Find existing row for same date + suppCode
    let found = false;
    for (let i = 1; i < data.length; i++) {
      const cell = data[i][0];
      const rowDate = cell instanceof Date
        ? Utilities.formatDate(cell, Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : String(cell || '').trim();
      if (rowDate === date && String(data[i][1] || '').trim() === code) {
        sh.getRange(i + 1, 1, 1, 7).setValues([[date, code, name, prev, purRack, given, newBal]]);
        data[i] = [date, code, name, prev, purRack, given, newBal];
        found = true;
        break;
      }
    }
    if (!found) {
      sh.appendRow([date, code, name, prev, purRack, given, newBal]);
      data.push([date, code, name, prev, purRack, given, newBal]);
    }
  });
  SpreadsheetApp.flush();
  return { success: true };
}

function getDebtorData(_cache) {
  // Read cash customers from customer_list tab in PRICE sheet (col 0=code, col 5=payment method)
  const cashCodes = {};
  try {
    const pss    = (_cache && _cache._prSS) ? _cache._prSS : priceSheet();
    const custSh = pss.getSheetByName('customer_list');
    if (custSh && custSh.getLastRow() > 1) {
      const custData = custSh.getDataRange().getValues();
      for (let i = 1; i < custData.length; i++) {
        const code   = String(custData[i][0] || '').trim();
        const method = String(custData[i][5] || '').trim().toLowerCase();
        if (code) cashCodes[code] = method === 'cash';
      }
    }
  } catch(e) { Logger.log('getDebtorData customer_list error: ' + e); }

  // Opening amounts and live balances are stored on the main debtor tab.
  const balances = _getOpeningDebtBalances();

  return { balances, cashCodes };
}

// CONFIGURATION — edit these two lines only
// ============================================================
const PLANNING_SHEET_ID  = '1o0wjVd0GsdUcgqAAJMdTXyyF6L861AfLTtqfeLeIdJo';
const RACK_SHEET_ID      = '1BdiPQRz6WFu-sKnMNVIXHsQBdFJkkRDGgrWYwZPT6Bk';
const DEBTOR_SHEET_ID    = '1AXv4N64B9_Z9BacezSxwVUqf3EtWIOVtyb7RMkSFILE';
const EXPORT_SHEET_ID = "1mhxooQ7XmEIsr3e47jPZsxiyYOMk2Lhififg7bRg_OU"; // the other Google Sheet
const NOTIFY_EMAIL    = "wonderfulvf.it@gmail.com";
// ============================================================

function generateAndExport() {
  const ss       = SpreadsheetApp.getActiveSpreadsheet();
  const srcSheet = ss.getSheetByName("customer_price");
  const destSheet = ss.getSheetByName("autocount_price_book");

  // --- 1. Read customer_price ---
  const srcData    = srcSheet.getDataRange().getValues();
  const itemCodeRow = srcData[2]; // Row 3
  const uomRow      = srcData[3]; // Row 4

  // Valid product columns (must have both ItemCode AND UOM)
  const productCols = [];
  for (let c = 4; c < itemCodeRow.length; c++) {
    if (itemCodeRow[c] && uomRow[c]) productCols.push(c);
  }

  // Customer rows (row 5 onwards, col A = AccNo)
  const customerRows = [];
  for (let r = 4; r < srcData.length; r++) {
    if (srcData[r][0]) customerRows.push(r);
  }

  // --- 2. Build output rows ---
  const outputRows = [];
  for (const custIdx of customerRows) {
    const accNo = srcData[custIdx][0];
    for (const colIdx of productCols) {
      const price = srcData[custIdx][colIdx];
      if (price === "" || price === null || price === undefined) continue;
      outputRows.push([
        "",                  // col A: blank
        itemCodeRow[colIdx], // col B: ItemCode
        uomRow[colIdx],      // col C: UOM
        accNo,               // col D: AccNo
        "",                  // col E: PriceCategory
        "",                  // col F: SuppCustItemCode
        "",                  // col G: Ref
        "T",                 // col H: UseFixedPrice
        price,               // col I: FixedPrice
      ]);
    }
  }

  // --- 3. Write to autocount_price_book (keep rows 1-4 as header) ---
  const lastRow = destSheet.getLastRow();
  if (lastRow >= 5) {
    destSheet.getRange(5, 1, lastRow - 4, destSheet.getLastColumn()).clearContent();
  }
  if (outputRows.length > 0) {
    destSheet.getRange(5, 1, outputRows.length, outputRows[0].length).setValues(outputRows);
  }

  // --- 4. Export to the other Google Sheet ---
  try {
    const exportSS    = SpreadsheetApp.openById(EXPORT_SHEET_ID);
    let exportSheet   = exportSS.getSheetByName("autocount_price_book");

    // Create the sheet if it doesn't exist yet
    if (!exportSheet) {
      exportSheet = exportSS.insertSheet("autocount_price_book");
    }

    // Copy header rows 1-4 from source
    const headerData = destSheet.getRange(1, 1, 4, destSheet.getLastColumn()).getValues();
    exportSheet.clearContents();
    exportSheet.getRange(1, 1, headerData.length, headerData[0].length).setValues(headerData);

    // Write data rows
    if (outputRows.length > 0) {
      exportSheet.getRange(5, 1, outputRows.length, outputRows[0].length).setValues(outputRows);
    }

  } catch (e) {
    MailApp.sendEmail(
      NOTIFY_EMAIL,
      "⚠️ AutoCount Export — Export Sheet Error",
      `Price book was updated (${outputRows.length} rows) but export to the other sheet failed.\n\nError: ${e.message}`
    );
    return;
  }

  // --- 5. Email notification ---
  const now = new Date().toLocaleString("en-MY", { timeZone: "Asia/Kuala_Lumpur" });
  MailApp.sendEmail(
    NOTIFY_EMAIL,
    "✅ AutoCount Price Book Updated",
    `Hi,\n\nThe AutoCount price book was successfully updated at ${now}.\n\n` +
    `• Rows generated: ${outputRows.length}\n` +
    `• Products: ${productCols.length}\n` +
    `• Customers: ${customerRows.length}\n\n` +
    `Both the main sheet and the export sheet have been updated.\n\nRegards,\nPrice System`
  );
}

// ============================================================
// Set up the 11:50am daily trigger — run this ONCE manually
// ============================================================
function setupDailyTrigger() {
  // Delete any existing triggers for generateAndExport to avoid duplicates
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === "generateAndExport") {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger("generateAndExport")
    .timeBased()
    .atHour(11)
    .nearMinute(50)
    .everyDays(1)
    .inTimezone("Asia/Kuala_Lumpur")
    .create();

  Logger.log("✅ Daily trigger set! Will run every day at 11:50am KL time.");
}

// Adds a menu so staff can manually trigger if needed
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("AutoCount")
    .addItem("▶ Run Now (Manual)", "generateAndExport")
    .addItem("⏰ Setup Daily 11:50am Trigger", "setupDailyTrigger")
    .addToUi();
}
