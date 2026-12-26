// ============================================================
// js/api.js — Google Apps Script fetch wrapper & config
// ============================================================

/**
 * Call the Apps Script backend.
 * GET actions: getCustomers, getOrders, getTotalStock
 * POST actions: everything else
 */
async function api(params) {
  if (!scriptUrl) {
    toast('Set up Google Sheets URL first (⚙ Setup)', 'err');
    throw new Error('No URL');
  }

  const GET_ACTIONS = ['getCustomers', 'getOrders', 'getTotalStock'];
  const isGet = GET_ACTIONS.includes(params.action);

  let url = isGet ? scriptUrl + '?action=' + params.action : scriptUrl;
  if (isGet && params.month) url += '&month=' + encodeURIComponent(params.month);

  // Use text/plain to avoid CORS preflight — GAS doesn't handle OPTIONS.
  // redirect:'follow' handles the 302 GAS sends on POST.
  const opts = isGet ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(params),
    redirect: 'follow',
  };

  const r = await fetch(url, opts);
  let d;
  try { d = await r.json(); } catch (_) { d = {}; } // GAS may return empty on redirect
  if (d.error) throw new Error(d.error);
  return d;
}

/** Save the Apps Script URL and reload customers */
function saveConfig() {
  scriptUrl = document.getElementById('urlInput').value.trim();
  localStorage.setItem('scriptUrl', scriptUrl);
  closeModal('cfgModal');
  toast('Connected! Loading customers…', 'ok');
  loadCustomers();
}
