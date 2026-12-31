// Unpaid bills that are overdue or due within the next 7 days.
import { iso, today } from './format.js';
import { view } from './views.js';
import { unpaid } from './calculations.js';
import { billRow } from './bill-row/bill-row.js';
import { state } from './state.js';

export function dueSoon(title) {
  const [y, m, d] = today().split('-').map(Number);
  const end = new Date(y, m - 1, d + 7);
  const last = iso(end.getFullYear(), end.getMonth() + 1, end.getDate());
  const rows = state.accounts.flatMap(account => unpaid(account).filter(i => i.due <= last).map(i => ({ account, ...i })))
    .sort((a, b) => a.due.localeCompare(b.due) || a.account.name.localeCompare(b.account.name));
  const [root, part] = view('due-soon');
  part.title.textContent = title;
  if (rows.length) {
    part.list.append(...rows.map(billRow));
    part.none.remove();
  } else {
    part.list.remove();
  }
  return root;
}
