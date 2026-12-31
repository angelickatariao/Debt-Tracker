// The Monthly due list, by month or by a date range.
import { sum, iso, today, money } from '../../shared/format.js';
import { el, dateBox } from '../../shared/ui.js';
import { view } from '../../shared/views.js';
import { schedule } from '../../shared/calculations.js';
import { searchBox, nameMatches, searching } from '../../shared/search.js';
import { billRow } from '../../shared/bill-row/bill-row.js';
import { state, render } from '../../shared/state.js';

let dueMonth = null;      // month picked under Monthly due, like '2027-01'; null means this month
let dueRange = null;      // { from, to } when Monthly due shows a date range instead
let dueStatus = 'unpaid'; // Monthly due filter: 'all', 'unpaid' or 'paid'

const monthName = number => new Date(2000, number - 1, 1).toLocaleDateString('en-PH', { month: 'short' });

export function monthlyDue() {
  const current = today().slice(0, 7);
  const selected = dueMonth || current;
  const all = state.accounts.flatMap(account => schedule(account).map(i => ({ account, ...i })));

  // Every year from the first due date to the last, always including this one.
  const known = [current, selected, ...all.map(i => i.due)].map(date => Number(date.slice(0, 4)));
  const lastYear = Math.max(...known);
  const years = Array.from({ length: lastYear - Math.min(...known) + 1 }, (_, i) => String(lastYear - i)); // newest first
  const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));

  const [root, part] = view('monthly-due');
  const [year, month] = selected.split('-');
  const pick = (y, m) => { dueMonth = y + '-' + m; render(); };
  part.month.append(...months.map(m => el('option', { value: m, selected: m === month }, monthName(Number(m)))));
  part.month.onchange = event => pick(year, event.target.value);
  part.year.append(...years.map(y => el('option', { value: y, selected: y === year }, y)));
  part.year.onchange = event => pick(event.target.value, month);

  // Only the results are redrawn when a date changes, so typing a date isn't interrupted.
  const results = part.results;
  const showResults = () => {
    const { from, to } = dueRange || {};
    let problem = null;
    if (dueRange && !(from && to)) problem = 'Pick both dates.';
    else if (dueRange && from > to) problem = 'The “From” date is after the “To” date.';
    const matches = dueRange ? i => i.due >= from && i.due <= to : i => i.due.slice(0, 7) === selected;
    const empty = dueRange ? 'Nothing is due between these dates.' : 'Nothing is due this month.';
    const rows = problem ? [] : all.filter(i => matches(i) && nameMatches(i.account) && (dueStatus === 'all' || (dueStatus === 'paid') === !i.left))
      .sort((a, b) => a.due.localeCompare(b.due) || a.account.name.localeCompare(b.account.name));

    const [found, result] = view('monthly-due-results');
    result.total.textContent = money(sum(rows.map(i => i.account.monthly)));
    result.left.textContent = money(sum(rows.map(i => i.left)));
    if (rows.length) {
      result.list.append(...rows.map(billRow));
      result.none.remove();
    } else {
      result.message.textContent = problem || (searching() || dueStatus !== 'all' ? 'No bill matches your search or filter.' : empty);
      result.list.remove();
    }
    results.replaceChildren(found);
  };

  // A date range starts out covering the month that was picked.
  part.mode.value = dueRange ? 'range' : 'month';
  part.mode.onchange = event => {
    const [y, m] = selected.split('-').map(Number);
    dueRange = event.target.value === 'range' ? { from: selected + '-01', to: iso(y, m, new Date(y, m, 0).getDate()) } : null;
    render();
  };

  if (dueRange) {
    part.monthField.remove();
    part.yearField.remove();
    for (const key of ['from', 'to']) {
      const picker = part[key];
      picker.value = dueRange[key];
      const box = dateBox(picker);
      box.oninput = () => { dueRange[key] = picker.value; showResults(); };
    }
  } else {
    part.fromField.remove();
    part.toField.remove();
  }

  part.status.value = dueStatus;
  part.status.onchange = event => { dueStatus = event.target.value; showResults(); };

  part.search.replaceWith(searchBox(showResults));
  showResults();
  return root;
}
