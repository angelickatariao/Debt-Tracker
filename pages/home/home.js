// The dashboard: totals, due soon and the account list.
import { sum, plural, iso, today, money, formatDate } from '../../shared/format.js';
import { $, el, showDialog } from '../../shared/ui.js';
import { view } from '../../shared/views.js';
import { total, paid, remaining, schedule, unpaid } from '../../shared/calculations.js';
import { searchBox, nameMatches, clearSearch } from '../../shared/search.js';
import { openAccount } from '../../shared/navigation.js';
import { billRow } from '../../shared/bill-row/bill-row.js';
import { openAccountForm } from '../account-form/account-form.js';
import { monthlyDue } from '../monthly-due/monthly-due.js';
import { state, render } from '../../shared/state.js';

let panel = null; // what's open on the dashboard: 'accounts', 'due' or nothing

// Remembered on this device, so amounts stay hidden the next time the app is opened.
let hideTotal = localStorage.getItem('hideTotal') === '1';
const shown = centavos => (hideTotal ? '₱ ••••••' : money(centavos));

function dueText(due) {
  if (due < today()) return el('span', { class: 'late' }, 'Overdue since ' + formatDate(due));
  if (due === today()) return el('span', { class: 'late' }, 'Due today');
  return el('span', { class: 'muted' }, 'Due ' + formatDate(due));
}

function accountRow(account) {
  const next = unpaid(account);
  const [root, part] = view('account-row');
  part.open.onclick = () => openAccount(account.id);
  part.name.textContent = account.name;
  part.balance.textContent = next.length ? money(remaining(account)) : 'Paid off';
  if (next.length) {
    part.monthly.textContent = money(account.monthly);
    part.next.replaceWith(dueText(next[0].due));
    part.monthsLeft.textContent = plural(next.length, 'month') + ' left';
    part.paidTotal.remove();
  } else {
    part.monthlyLine.remove();
    part.nextLine.remove();
    part.paidTotal.textContent = money(total(account)) + ' paid';
  }
  return root;
}

// Only the lists are redrawn while typing, so the search box keeps the cursor.
function accountLists(active, done) {
  const [root, part] = view('account-list');
  const results = part.results;
  const showResults = () => {
    const found = active.filter(nameMatches);
    const foundDone = done.filter(nameMatches);
    results.replaceChildren(
      ...(found.length ? [el('ul', { class: 'list' }, ...found.map(accountRow))] : []),
      ...(foundDone.length ? [el('h2', { class: 'section' }, 'Paid off'), el('ul', { class: 'list' }, ...foundDone.map(accountRow))] : []),
      ...(found.length || foundDone.length ? [] : [el('div', { class: 'empty' }, el('p', { class: 'muted' }, 'No account matches your search.'))]));
  };
  part.search.replaceWith(searchBox(showResults));
  showResults();
  return root;
}

// Unpaid bills that are overdue or due within the next 7 days.
function dueSoon() {
  const [y, m, d] = today().split('-').map(Number);
  const end = new Date(y, m - 1, d + 7);
  const last = iso(end.getFullYear(), end.getMonth() + 1, end.getDate());
  const rows = state.accounts.flatMap(account => unpaid(account).filter(i => i.due <= last).map(i => ({ account, ...i })))
    .sort((a, b) => a.due.localeCompare(b.due) || a.account.name.localeCompare(b.account.name));
  const [root, part] = view('due-soon');
  if (rows.length) {
    part.list.append(...rows.map(billRow));
    part.none.remove();
  } else {
    part.list.remove();
  }
  return root;
}

export function homeScreen() {
  const active = state.accounts.filter(a => remaining(a) > 0)
    .sort((a, b) => unpaid(a)[0].due.localeCompare(unpaid(b)[0].due) || a.name.localeCompare(b.name));
  const done = state.accounts.filter(a => remaining(a) === 0).sort((a, b) => a.name.localeCompare(b.name));
  const installments = active.flatMap(unpaid);
  const now = today();
  const overdue = sum(installments.filter(i => i.due < now).map(i => i.left));
  const dueThisMonth = sum(installments.filter(i => i.due >= now && i.due.slice(0, 7) === now.slice(0, 7)).map(i => i.left));
  // Every monthly payment that falls in this month, whether or not it has been paid.
  const totalThisMonth = sum(state.accounts.flatMap(a =>
    schedule(a).filter(i => i.due.slice(0, 7) === now.slice(0, 7)).map(() => a.monthly)));
  const allPaid = sum(state.accounts.map(paid));
  const allTotal = sum(state.accounts.map(total));
  const any = state.accounts.length > 0;

  const [root, part] = view('dashboard');
  part.add.onclick = () => openAccountForm();

  part.slash.style.display = hideTotal ? '' : 'none';
  part.eye.setAttribute('aria-label', hideTotal ? 'Show amounts' : 'Hide amounts');
  part.eye.onclick = () => {
    hideTotal = !hideTotal;
    localStorage.setItem('hideTotal', hideTotal ? '1' : '0');
    render();
  };

  part.balance.textContent = shown(sum(state.accounts.map(remaining)));
  if (any) {
    part.paidOf.textContent = shown(allPaid) + ' paid of ' + shown(allTotal);
    part.progress.max = allTotal;
    part.progress.value = allPaid;
    if (overdue) part.overdue.textContent = shown(overdue);
    else part.overdueLine.remove();
    part.totalThisMonth.textContent = shown(totalThisMonth);
    part.dueThisMonth.textContent = shown(dueThisMonth);
    part.activeCount.textContent = String(active.length);
  } else {
    part.paidOf.remove();
    part.progress.remove();
    part.facts.remove();
  }

  if (active.length) {
    part.empty.remove();
    part.dueSoon.replaceWith(dueSoon());
  } else {
    part.emptyTitle.textContent = done.length ? 'Everything is paid off' : 'No accounts yet';
    part.dueSoon.remove();
  }

  const toggle = (button, name) => {
    button.setAttribute('aria-expanded', panel === name);
    button.onclick = () => { panel = panel === name ? null : name; clearSearch(); render(); };
  };
  toggle(part.accountsTab, 'accounts');
  toggle(part.dueTab, 'due');
  if (!any) part.tabs.remove();

  if (panel === 'due' && any) part.panel.replaceWith(monthlyDue());
  else if (panel === 'accounts' && any) part.panel.replaceWith(accountLists(active, done));
  else part.panel.remove();

  part.backup.onclick = () => showDialog($('#backup-dialog'));
  return [root];
}
