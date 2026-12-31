// Saving and restoring a backup file.
import { plural, today } from '../../shared/format.js';
import { $ } from '../../shared/ui.js';
import { ask } from '../../shared/confirm/confirm.js';
import { save } from '../../shared/database.js';
import { isAccount } from '../../shared/calculations.js';
import { writeMany } from '../../shared/store.js';
import { isBudgetItem } from '../../shared/budget-calculations.js';
import { writeItems, categoriesDoc, areCategories } from '../../shared/budget-store.js';
import { shareFile } from '../../shared/share-file.js';
import { state } from '../../shared/state.js';

// Runs once, after the HTML has been loaded.
export function setupBackup() {
  // The budget is left out if it couldn't be loaded, so restoring won't erase it.
  $('#export').onclick = () => {
    const budget = state.budgetStatus === 'ready' ? state.budget : undefined;
    shareFile('debt-backup-' + today() + '.json', 'application/json', JSON.stringify({ app: 'debt-tracker', version: 2, accounts: state.accounts, budget, categories: budget && state.categories || undefined }, null, 2));
  };

  $('#import').onclick = () => $('#import-file').click();

  $('#import-file').onchange = async event => {
    const file = event.target.files[0];
    const error = $('#backup-dialog .error');
    error.textContent = '';
    if (!file) return;
    let data = null;
    try { data = JSON.parse(await file.text()); } catch { /* reported below */ }
    event.target.value = '';
    if (!data || data.app !== 'debt-tracker' || !Array.isArray(data.accounts) || !data.accounts.every(isAccount) ||
      (data.budget !== undefined && !(Array.isArray(data.budget) && data.budget.every(isBudgetItem))) ||
      (data.categories !== undefined && !areCategories(data.categories))) {
      error.textContent = 'That file isn’t a Debt Tracker backup. Nothing was changed.';
      return;
    }
    // Older backups have no budget, so the current one is kept.
    const withBudget = data.budget !== undefined && state.budgetStatus === 'ready';
    const message = 'Replace the ' + plural(state.accounts.length, 'account') + ' you have now with the ' + plural(data.accounts.length, 'account') + ' in this backup.' +
      (withBudget ? ' Your budget will be replaced too.' : ' Your budget won’t change.');
    if (!await ask({ title: 'Restore backup?', message, action: 'Restore', danger: true })) return;
    const keep = new Set(data.accounts.map(a => a.id));
    const remove = state.accounts.map(a => a.id).filter(id => !keep.has(id));
    if (!save(() => writeMany(remove, data.accounts))) return;
    if (withBudget) {
      const kept = new Set(data.budget.map(i => i.id));
      if (!writeItems(state.budget.map(i => i.id).filter(id => !kept.has(id)), [...data.budget, ...(data.categories ? [categoriesDoc(data.categories)] : [])])) return;
    }
    $('#backup-dialog').close();
  };
}
