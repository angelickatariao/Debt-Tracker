// The Monthly due list, by month or by a date range.
import { sum, today, money } from '../../shared/format.js';
import { view } from '../../shared/views.js';
import { periodFilter, rangeProblem } from '../../shared/period-filter/period-filter.js';
import { schedule } from '../../shared/calculations.js';
import { searchBox, nameMatches, searching } from '../../shared/search.js';
import { billRow } from '../../shared/bill-row/bill-row.js';
import { state, render } from '../../shared/state.js';

let dueMonth = null;      // month picked under Monthly due, like '2027-01'; null means this month
let dueRange = null;      // { from, to } when Monthly due shows a date range instead
let dueStatus = 'unpaid'; // Monthly due filter: 'all', 'unpaid' or 'paid'

export function monthlyDue() {
  const current = today().slice(0, 7);
  const selected = dueMonth || current;
  const all = state.accounts.flatMap(account => schedule(account).map(i => ({ account, ...i })));

  // Every year from the first due date to the last, always including this one.
  const years = [current, ...all.map(i => i.due)].map(date => Number(date.slice(0, 4)));

  const [root, part] = view('monthly-due');

  // Only the results are redrawn when a date changes, so typing a date isn't interrupted.
  const results = part.results;
  const showResults = () => {
    const { from, to } = dueRange || {};
    const problem = rangeProblem(dueRange);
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

  const filter = periodFilter({
    month: selected, range: dueRange, years,
    onPick: (month, range) => { dueMonth = month; dueRange = range; render(); },
    onDates: () => showResults()
  });
  const [status, statusPart] = view('monthly-due-status');
  filter.card.append(status);
  part.filter.replaceWith(filter.root);

  statusPart.status.value = dueStatus;
  statusPart.status.onchange = event => { dueStatus = event.target.value; showResults(); };

  part.search.replaceWith(searchBox(showResults));
  showResults();
  return root;
}
