// The month or date range filter.
import { iso } from '../format.js';
import { el, dateBox } from '../ui.js';
import { view } from '../views.js';

const monthName = number => new Date(2000, number - 1, 1).toLocaleDateString('en-PH', { month: 'short' });

// What is wrong with the dates picked, or '' if nothing is.
export function rangeProblem(range) {
  if (!range) return '';
  if (!(range.from && range.to)) return 'Pick both dates.';
  return range.from > range.to ? 'The “From” date is after the “To” date.' : '';
}

// month: '2027-01'. range: { from, to } when showing dates, else null. years: numbers that must be listed.
// onPick(month, range) is for a new month or way of showing, onDates() for a changed date.
export function periodFilter({ month, range, years, onPick, onDates }) {
  const [root, part] = view('period-filter');
  const [year, monthNumber] = month.split('-');
  const known = [...years, Number(year)];
  const last = Math.max(...known);
  const list = Array.from({ length: last - Math.min(...known) + 1 }, (_, i) => String(last - i)); // newest first

  part.month.append(...Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
    .map(m => el('option', { value: m, selected: m === monthNumber }, monthName(Number(m)))));
  part.month.onchange = event => onPick(year + '-' + event.target.value, range);
  part.year.append(...list.map(y => el('option', { value: y, selected: y === year }, y)));
  part.year.onchange = event => onPick(event.target.value + '-' + monthNumber, range);

  // A date range starts out covering the month that was picked.
  part.mode.value = range ? 'range' : 'month';
  part.mode.onchange = event => onPick(month, event.target.value === 'range'
    ? { from: month + '-01', to: iso(Number(year), Number(monthNumber), new Date(year, monthNumber, 0).getDate()) }
    : null);

  if (range) {
    part.monthField.remove();
    part.yearField.remove();
    for (const key of ['from', 'to']) {
      const picker = part[key];
      picker.value = range[key];
      const box = dateBox(picker);
      box.oninput = () => { range[key] = picker.value; onDates(); };
    }
  } else {
    part.fromField.remove();
    part.toField.remove();
  }
  return { root, card: part.card };
}
