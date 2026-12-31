// Loads the screens' HTML files once, when the app starts.
const FILES = [
  'pages/sign-in/sign-in.html',
  'pages/home/home.html',
  'pages/monthly-due/monthly-due.html',
  'pages/account-details/account-details.html',
  'pages/account-form/account-form.html',
  'pages/payment-form/payment-form.html',
  'pages/backup/backup.html',
  'pages/budget/budget.html',
  'pages/budget-form/budget-form.html',
  'pages/categories/categories.html',
  'pages/dashboard/dashboard.html',
  'shared/bill-row/bill-row.html',
  'shared/confirm/confirm.html',
  'shared/period-filter/period-filter.html'
];
const ROOT = new URL('../', import.meta.url);
const templates = new Map();

// <template> blocks are kept for later. Anything else, like a dialog, goes on the page.
export async function loadViews() {
  const texts = await Promise.all(FILES.map(async file => {
    const response = await fetch(new URL(file, ROOT));
    if (!response.ok) throw new Error('Could not load ' + file);
    return response.text();
  }));
  for (const text of texts) {
    const holder = document.createElement('template');
    holder.innerHTML = text;
    for (const node of [...holder.content.children]) {
      if (node.tagName === 'TEMPLATE') templates.set(node.id, node);
      else document.body.append(node);
    }
  }
}

// A fresh copy of a template, and its elements that have a data-part name.
export function view(id) {
  const root = templates.get(id).content.cloneNode(true);
  const parts = {};
  root.querySelectorAll('[data-part]').forEach(node => { parts[node.dataset.part] = node; });
  return [root, parts];
}
