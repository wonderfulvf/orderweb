// ============================================================
// js/constants.js — Shared data, state, and utilities
// ============================================================

const SECTIONS = [
  {
    label: 'Corn Products', emoji: '🌽', products: [
      { name: 'Sweet Corn Gunny A', unit: 'bag' },  { name: 'Sweet Corn Gunny B', unit: 'bag' },
      { name: 'Sweet Corn Gunny C', unit: 'bag' },  { name: 'Sweet Corn Gunny DD', unit: 'bag' },
      { name: 'Pearl Corn Gunny A', unit: 'bag' },  { name: 'Pearl Corn Gunny B', unit: 'bag' },
      { name: 'Pearl Corn Gunny D', unit: 'bag' },  { name: 'Pearl Corn Gunny DD', unit: 'bag' },
      { name: 'Kernel Corn 2kg', unit: 'pack' },    { name: 'Kernel Corn 500g', unit: 'pack' },
      { name: 'Sweet Corn 2in1', unit: 'pack' },    { name: 'Sweet Corn 3in1', unit: 'pack' },
      { name: 'Pearl Corn 2in1', unit: 'pack' },    { name: 'Pearl Corn 3in1', unit: 'pack' },
      { name: 'Cut Corn 2kg', unit: 'pack' },
    ],
  },
  {
    label: 'Root Crops', emoji: '🥔', products: [
      { name: 'Ubi A (Rack)', unit: 'rack' },       { name: 'Ubi A (Kg)', unit: 'kg' },
      { name: 'Ubi B (Rack)', unit: 'rack' },       { name: 'Ubi B (Kg)', unit: 'kg' },
      { name: 'Ubi Kayu A (Rack)', unit: 'rack' },  { name: 'Ubi Kayu A (Kg)', unit: 'kg' },
      { name: 'Ubi Kayu B (Rack)', unit: 'rack' },  { name: 'Ubi Kayu B (Kg)', unit: 'kg' },
      { name: 'Sengkuang A (Rack)', unit: 'rack' }, { name: 'Sengkuang B (Rack)', unit: 'rack' },
      { name: 'Pumpkin A (Rack)', unit: 'rack' },   { name: 'Pumpkin A (Kg)', unit: 'kg' },
      { name: 'Pumpkin B (Rack)', unit: 'rack' },   { name: 'Pumpkin B (Kg)', unit: 'kg' },
    ],
  },
  {
    label: 'Vegetables', emoji: '🥬', products: [
      { name: 'Yam Local (Rack)', unit: 'rack' },   { name: 'Yam Local (Kg)', unit: 'kg' },
      { name: 'Yam Thai (10kg bag)', unit: 'bag' },
      { name: 'Cabbage', unit: 'rack' },            { name: 'Ginger', unit: 'rack' },
      { name: 'Chilli A', unit: 'kg' },             { name: 'Chilli B', unit: 'kg' },
    ],
  },
  {
    label: 'Fruits', emoji: '🍐', products: [
      { name: 'Pineapple MD2', unit: 'kg' },
      { name: 'Pineapple Morris A', unit: 'piece' }, { name: 'Pineapple Morris B', unit: 'piece' },
      { name: 'Wintermelon Round', unit: 'kg' },     { name: 'Wintermelon Long', unit: 'kg' },
      { name: 'Amra', unit: 'kg' },
      { name: 'Guava (Rack)', unit: 'rack' },        { name: 'Guava (Kg)', unit: 'kg' },
    ],
  },
  {
    label: 'Dry Goods', emoji: '🥜', products: [
      { name: 'Chickpea 300g', unit: 'pack' },  { name: 'Chickpea 15kg', unit: 'bag' },
      { name: 'Peanut 300g', unit: 'pack' },   { name: 'Peanut 15kg', unit: 'bag' },
    ],
  },
];

// ── Shared state ─────────────────────────────────────────────
let customers   = [];
let allOrders   = [];
let selCust     = null;
let ddCursor    = -1;
let customId    = 0;
let sheetUrl    = '';
let currentMonth = ''; // 'YYYY-MM'
let scriptUrl   = localStorage.getItem('scriptUrl') || '';

// ── Shared utilities ──────────────────────────────────────────
function today() {
  const d  = new Date();
  const my = new Date(d.getTime() + 8 * 60 * 60 * 1000); // UTC+8
  return my.toISOString().slice(0, 10);
}

/** Escape HTML to prevent XSS in innerHTML */
function x(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Show a temporary toast message */
function toast(msg, type) {
  const w  = document.getElementById('toast-wrap');
  const el = document.createElement('div');
  el.className  = `toast ${type}`;
  el.textContent = msg;
  w.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/** Open / close a modal by ID */
function openModal(id) {
  document.getElementById(id).classList.remove('hidden');
  if (id === 'cfgModal') document.getElementById('urlInput').value = scriptUrl;
}
function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}
