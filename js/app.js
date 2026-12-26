// ============================================================
// js/app.js — App init and tab navigation
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  // Set today's date on the order form
  document.getElementById('dateField').value = today();

  // Initialise current month and update the label in the Orders tab
  currentMonth = today().slice(0, 7);
  updateMonthLabel();

  // Build the product grid
  buildProducts();

  // Auto-load customers if a script URL is already configured
  if (scriptUrl) loadCustomers();
});

/** Switch between the four tab pages */
function showPage(id, btn) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.getElementById('page-' + id).classList.add('active');
  btn.classList.add('active');

  if (id === 'orders')    loadOrders();
  if (id === 'customers') renderCustTable();
  if (id === 'stock')     loadTotalStock();
}
