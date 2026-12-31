// Adding, editing and deleting one income or expense.
import { newId, today, parseMoney, amountText } from '../../shared/format.js';
import { $, el, moneyBox, showDialog, onSubmit } from '../../shared/ui.js';
import { shiftMonth, categoryList, categoryOf } from '../../shared/budget-calculations.js';
import { openCategories, pickAfter } from '../categories/categories.js';
import { saveItem, deleteItem, writeItems } from '../../shared/budget-store.js';
import { ask } from '../../shared/confirm/confirm.js';
import { state } from '../../shared/state.js';

let editing = null; // { id, kind, viewed } while the form is open; id is null when adding

const monthLabel = month => new Date(month.slice(0, 4), month.slice(5) - 1, 1)
  .toLocaleDateString('en-PH', { month: 'long', year: 'numeric' });
const findItem = id => state.budget.find(i => i.id === id);

// A category that another device removed is still listed, so it isn't changed by accident.
function fillCategories(selected) {
  const select = $('#budget-form').elements.category;
  const names = categoryList(state.categories, editing.kind);
  if (!names.includes(selected)) names.unshift(selected);
  select.replaceChildren(...names.map(c => el('option', { value: c }, c)));
  select.value = selected;
}

function updateLabels() {
  const every = $('#budget-form').elements.often.value === 'every';
  $('#budget-month-label').textContent = every ? (editing.id ? 'From month' : 'Starting month') : 'Month';
  // Tell what happens to the months before and after, when changing a monthly item.
  const item = editing.id && findItem(editing.id);
  const hint = $('#budget-hint');
  hint.hidden = !(item && item.every);
  hint.textContent = every
    ? 'A change applies from the chosen month onward. Earlier months stay as they were.'
    : 'This ends the monthly repeat: it will count in the chosen month, and not after.';
}

// `viewed` is the month on screen when the form was opened.
// `draft` fills in the form ahead, and can give a new item its id.
export function openBudgetForm(kind, viewed, item, draft) {
  const form = $('#budget-form');
  const fields = form.elements;
  form.reset();
  editing = { id: item ? item.id : null, newId: draft && draft.id, kind, viewed };
  $('#budget-title').textContent = (item ? 'Edit ' : 'Add ') + kind;
  fields.name.placeholder = kind === 'income' ? 'Salary' : 'Electricity and water';

  const years = [viewed, today()].map(date => Number(date.slice(0, 4)));
  const first = Math.min(...years) - 2;
  const last = Math.max(...years) + 5;
  fields.month.replaceChildren(...Array.from({ length: 12 }, (_, i) => el('option', { value: String(i + 1).padStart(2, '0') },
    new Date(2000, i, 1).toLocaleDateString('en-PH', { month: 'short' }))));
  fields.year.replaceChildren(...Array.from({ length: last - first + 1 }, (_, i) => el('option', { value: String(first + i) }, String(first + i))));
  [fields.year.value, fields.month.value] = viewed.split('-');

  fillCategories(item ? categoryOf(item) : 'Other');
  const values = { ...item, ...draft };
  if (values.name) fields.name.value = values.name;
  if (values.amount) fields.amount.value = amountText(values.amount);
  if (values.every === false) fields.often.value = 'once';
  $('#budget-remove').hidden = !item;
  updateLabels();
  showDialog($('#budget-dialog'));
}

async function removeItem() {
  const item = findItem(editing.id);
  if (!item) return $('#budget-dialog').close();
  // A monthly item that started earlier is only stopped, so past months keep it.
  if (item.every && editing.viewed > item.month) {
    const message = '“' + item.name + '” will stop from ' + monthLabel(editing.viewed) + ' onward. Earlier months keep it.';
    if (!await ask({ title: 'Stop repeating?', message, action: 'Stop', danger: true })) return;
    if (saveItem({ ...item, end: shiftMonth(editing.viewed, -1) })) $('#budget-dialog').close();
    return;
  }
  const message = '“' + item.name + '” will be deleted. This can’t be undone.';
  if (!await ask({ title: 'Delete ' + item.kind + '?', message, action: 'Delete', danger: true })) return;
  if (deleteItem(item.id)) $('#budget-dialog').close();
}

// Runs once, after the HTML has been loaded.
export function setupBudgetForm() {
  const form = $('#budget-form');
  moneyBox(form.elements.amount);
  form.elements.often.onchange = updateLabels;
  $('#budget-delete').onclick = removeItem;
  $('#budget-manage').onclick = () => openCategories(editing.kind);
  // Coming back from the categories, the list may have changed.
  $('#categories-dialog').addEventListener('close', () => {
    if (!$('#budget-dialog').open) return;
    const item = editing.id && findItem(editing.id);
    const listed = categoryList(state.categories, editing.kind);
    fillCategories(pickAfter(form.elements.category, listed, item ? categoryOf(item) : 'Other'));
  });

  onSubmit(form, async fields => {
    const name = fields.name.value.trim();
    const amount = parseMoney(fields.amount.value);
    const month = fields.year.value + '-' + fields.month.value;
    const every = fields.often.value === 'every';
    if (!name) return 'Enter a name.';
    if (!amount) return 'Enter the amount, like 2500 or 2,500.50.';

    const existing = editing.id && findItem(editing.id);
    if (editing.id && !existing) return 'This was deleted on another device.';

    const item = { id: existing ? existing.id : editing.newId || newId(), kind: editing.kind, name, amount, month, every };
    if (every && existing && existing.end && existing.end >= month) item.end = existing.end;

    item.category = fields.category.value;

    // Saving keeps the months already marked as paid.
    if (existing?.paid) item.paid = existing.paid;

    let saved;
    if (existing && existing.every && month > existing.month) {
      // Keep the old values for the months before the change.
      const before = { ...existing, end: shiftMonth(month, -1) };
      if (existing.end && existing.end < before.end) before.end = existing.end;
      const after = { ...item, id: newId() };
      if (existing.paid) {
        before.paid = existing.paid.filter(m => m < month);
        after.paid = existing.paid.filter(m => m >= month);
      }
      saved = writeItems([], [before, after]);
    } else {
      saved = saveItem(item);
    }
    if (saved) $('#budget-dialog').close();
  });
}
