// Adding, renaming and deleting the categories of expenses, income or debts.
import { $, showDialog, onSubmit } from '../../shared/ui.js';
import { view } from '../../shared/views.js';
import { ask } from '../../shared/confirm/confirm.js';
import { categoryList, categoryOf, OTHER, LIST_KEY } from '../../shared/budget-calculations.js';
import { writeItems, categoriesDoc, listsOf } from '../../shared/budget-store.js';
import { state, render } from '../../shared/state.js';
import { updateAccount } from '../../shared/store.js';
import { plural } from '../../shared/format.js';

const KINDS = {
  expense: { title: 'Expense categories', thing: 'expense', example: 'Pets' },
  income: { title: 'Income categories', thing: 'income', example: 'Bonus' },
  debt: { title: 'Debt categories', thing: 'account', example: 'Gadget' }
};

let kind = 'expense';  // whose list is open
let renaming = null;   // the category being renamed, or null when adding

const list = () => categoryList(state.categories, kind);
const usedBy = name => (kind === 'debt' ? state.accounts : state.budget.filter(i => i.kind === kind))
  .filter(i => categoryOf(i) === name);

// Saves the list, and moves whatever used the old name `from` to the name `to`.
function save(names, from, to) {
  const used = from ? usedBy(from) : [];
  const lists = { ...state.categories, [LIST_KEY[kind]]: names };
  const items = kind === 'debt' ? [] : used.map(i => ({ ...i, category: to }));
  if (!writeItems([], [categoriesDoc(lists), ...items])) return false;
  if (kind === 'debt') used.forEach(a => updateAccount(a.id, { category: to }));
  state.categories = listsOf(lists);
  draw();
  render();
  return true;
}

function startRename(name) {
  renaming = name;
  const form = $('#category-form');
  form.elements.name.value = name || '';
  $('.error', form).textContent = '';
  $('#category-label').textContent = name ? 'Rename “' + name + '”' : 'New category';
  $('#category-cancel').hidden = !name;
  if (name) form.elements.name.focus();
}

async function remove(name) {
  const used = usedBy(name).length;
  const message = '“' + name + '” will be removed.' + (used ? ' ' + plural(used, KINDS[kind].thing) + ' using it will move to ' + OTHER + '.' : '');
  if (!await ask({ title: 'Delete category?', message, action: 'Delete', danger: true })) return;
  if (renaming === name) startRename(null);
  save(list().filter(n => n !== name), name, OTHER);
}

function draw() {
  $('#category-list').replaceChildren(...list().map(name => {
    const [row, part] = view('managed-category');
    part.name.textContent = name;
    // Other stays, because it takes the expenses of a deleted category.
    if (name === OTHER) part.buttons.remove();
    else {
      part.edit.setAttribute('aria-label', 'Rename ' + name);
      part.edit.onclick = () => startRename(name);
      part.remove.setAttribute('aria-label', 'Delete ' + name);
      part.remove.onclick = () => remove(name);
    }
    return row;
  }));
}

// What the form's dropdown should show after the list was open: a newly added
// category, else the one chosen before if it is still there.
export function pickAfter(select, listed, fallback) {
  const before = [...select.options].map(o => o.value);
  const added = listed.filter(n => !before.includes(n));
  if (added.length && before.every(n => listed.includes(n))) return added[added.length - 1];
  return listed.includes(select.value) ? select.value : fallback;
}

export function openCategories(which) {
  kind = which;
  $('#categories-title').textContent = KINDS[kind].title;
  $('#category-form').elements.name.placeholder = KINDS[kind].example;
  draw();
  startRename(null);
  showDialog($('#category-form').closest('dialog'));
}

// Runs once, after the HTML has been loaded.
export function setupCategories() {
  $('#category-cancel').onclick = () => startRename(null);
  onSubmit($('#category-form'), async fields => {
    const name = fields.name.value.trim();
    const names = list();
    if (!name) return 'Enter a category name.';
    if (names.some(n => n !== renaming && n.toLowerCase() === name.toLowerCase())) return 'That category is already in the list.';
    const saved = renaming
      ? save(names.map(n => n === renaming ? name : n), renaming, name)
      : save([...names.filter(n => n !== OTHER), name, OTHER]);
    if (saved) startRename(null);
  });
}
