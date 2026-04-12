# Order Entry System — Setup Guide

## What you have

| File | Purpose |
|------|---------|
| `order-entry-system.html` | The full web app (open this in any browser) |
| `Code.gs` | Google Apps Script backend (paste into Apps Script) |

---

## Step 1 — Create a Google Sheet

1. Go to [sheets.google.com](https://sheets.google.com) and create a **new blank spreadsheet**
2. Copy the **Spreadsheet ID** from the URL:
   ```
   https://docs.google.com/spreadsheets/d/  ←YOUR_ID_HERE→  /edit
   ```

---

## Step 2 — Set Up Apps Script

1. Go to [script.google.com](https://script.google.com) → **New Project**
2. Delete the default `myFunction()` code
3. Paste the entire contents of `Code.gs`
4. On **line 6**, replace `YOUR_SPREADSHEET_ID_HERE` with your actual Sheet ID:
   ```js
   const SPREADSHEET_ID = '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms';
   //                       ↑ your ID goes here
   ```
5. Save the project (Ctrl/Cmd + S), give it any name e.g. `OrderSystem`

---

## Step 3 — Deploy as Web App

1. Click **Deploy → New Deployment**
2. Click the ⚙ gear icon next to "Select type" → choose **Web app**
3. Fill in:
   - **Description**: `Order System v1`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
4. Click **Deploy**
5. **Authorize** the permissions when prompted (click "Advanced" → "Go to … (unsafe)" if needed)
6. Copy the **Web App URL** — it looks like:
   ```
   https://script.google.com/macros/s/AKfycb.../exec
   ```

---

## Step 4 — Connect the Web App

1. Open `order-entry-system.html` in your browser (double-click the file)
2. Click **⚙ Setup** in the top-right corner
3. Paste the Web App URL into the field
4. Click **Save & Connect**
5. Your customers will load automatically ✓

---

## Day-to-Day Use

| Action | How |
|--------|-----|
| **Enter an order** | New Order tab → pick customer → enter quantities → Submit |
| **View all orders** | Orders tab → click Refresh |
| **Add a customer** | Customers tab → Add Customer button |
| **Bulk import customers** | Customers tab → Upload .xlsx (needs columns: `Customer Name`, `Delivery Area`) |
| **Export customers** | Customers tab → Download .xlsx |

---

## Google Sheets Structure (auto-created)

The script will automatically create two sheets:

- **Customers** — `Customer Name`, `Delivery Area`
- **Orders** — `Date`, `Customer Name`, `Area`, [one column per product], `Custom Products`

> ⚠️ **Re-deploy after any code change!**  
> If you ever edit `Code.gs`, go to Deploy → Manage Deployments → Edit → bump the version → Deploy again.
