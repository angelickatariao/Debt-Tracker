// Saving and restoring a backup file, and signing out.
import { plural, today } from '../../shared/format.js';
import { $ } from '../../shared/ui.js';
import { save } from '../../shared/database.js';
import { signOutNow } from '../../shared/auth.js';
import { isAccount } from '../../shared/calculations.js';
import { writeMany } from '../../shared/store.js';
import { isBudgetItem } from '../../shared/budget-calculations.js';
import { writeItems } from '../../shared/budget-store.js';
import { shareFile } from '../../shared/share-file.js';
import { state } from '../../shared/state.js';

// Runs once, after the HTML has been loaded.
export function setupBackup() {
  // The budget is left out if it couldn't be loaded, so restoring won't erase it.
  $('#export').onclick = () => {
    const budget = state.budgetStatus === 'ready' ? state.budget : undefined;
    shareFile('debt-backup-' + today() + '.json', 'application/json', JSON.stringify({ app: 'debt-tracker', version: 2, accounts: state.accounts, budget }, null, 2));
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
      (data.budget !== undefined && !(Array.isArray(data.budget) && data.budget.every(isBudgetItem)))) {
      error.textContent = 'That file isn’t a Debt Tracker backup. Nothing was changed.';
      return;
    }
    // Older backups have no budget, so the current one is kept.
    const withBudget = data.budget !== undefined && state.budgetStatus === 'ready';
    if (!confirm('Replace the ' + plural(state.accounts.length, 'account') + ' you have now with the ' + plural(data.accounts.length, 'account') + ' in this backup?' +
      (withBudget ? ' Your budget will be replaced too.' : ' Your budget won’t change.'))) return;
    const keep = new Set(data.accounts.map(a => a.id));
    const remove = state.accounts.map(a => a.id).filter(id => !keep.has(id));
    if (!save(() => writeMany(remove, data.accounts))) return;
    if (withBudget) {
      const kept = new Set(data.budget.map(i => i.id));
      if (!writeItems(state.budget.map(i => i.id).filter(id => !kept.has(id)), data.budget)) return;
    }
    $('#backup-dialog').close();
  };

  $('#sign-out').onclick = () => {
    $('#backup-dialog').close();
    signOutNow();
  };
}
