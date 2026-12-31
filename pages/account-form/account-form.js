// Adding and editing an account.
import { newId, plural, today, addMonths, money, numericDate, parseMoney, parseCount, amountText } from '../../shared/format.js';
import { $, dateBox, moneyBox, showDialog, onSubmit } from '../../shared/ui.js';
import { paid, findAccount } from '../../shared/calculations.js';
import { saveAccount, updateAccount } from '../../shared/store.js';
import { ask } from '../../shared/confirm/confirm.js';

let editingId = null; // account being edited, or null when adding

export function openAccountForm(account) {
  const accountForm = $('#account-form');
  const fields = accountForm.elements;
  accountForm.reset();
  editingId = account ? account.id : null;
  $('#account-title').textContent = account ? 'Edit account' : 'Add account';
  $('#already-field').hidden = !!account;
  if (account) {
    fields.name.value = account.name;
    fields.monthly.value = amountText(account.monthly);
    fields.first.value = account.first;
    fields.months.value = account.months;
    fields.note.value = account.note || '';
  }
  fields.first.sync();
  updatePreview();
  showDialog($('#account-dialog'));
}

function updatePreview() {
  const accountForm = $('#account-form');
  const fields = accountForm.elements;
  const monthly = parseMoney(fields.monthly.value);
  const months = parseCount(fields.months.value);
  const first = fields.first.value;
  $('#preview-total').textContent = monthly && months ? money(monthly * months) : '–';
  $('#preview-last').textContent = first && months ? numericDate(addMonths(first, months - 1)) : '–';
}

// Runs once, after the HTML has been loaded.
export function setupAccountForm() {
  const accountForm = $('#account-form');
  accountForm.oninput = updatePreview;
  dateBox(accountForm.elements.first);
  moneyBox(accountForm.elements.monthly);
  onSubmit(accountForm, async fields => {
    const name = fields.name.value.trim();
    const monthly = parseMoney(fields.monthly.value);
    const first = fields.first.value;
    const months = parseCount(fields.months.value);
    const already = fields.already.value.trim() ? parseCount(fields.already.value) : 0;
    if (!name) return 'Enter an account name.';
    if (!monthly) return 'Enter the monthly amortization, like 2500 or 2,500.50.';
    if (!first) return 'Enter the first payment date as mm/dd/yyyy.';
    if (!months) return 'Enter the number of months to pay, from 1 to 999.';
    const note = fields.note.value.trim();
    const details = { name, monthly, first, months, note };
    const existing = editingId && findAccount(editingId);
    if (editingId && !existing) return 'This account was deleted on another device.';
    if (existing) {
      if (monthly * months < paid(existing)) {
        return 'The total can’t be less than the ' + money(paid(existing)) + ' you’ve already paid.';
      }
      if (monthly !== existing.monthly && paid(existing) > 0) {
        const covers = amount => plural(Math.floor(paid(existing) / amount), 'full month');
        const message = 'The new monthly amount applies to every month, including past ones. The ' + money(paid(existing)) +
          ' you’ve paid will cover ' + covers(monthly) + ' (now ' + covers(existing.monthly) + ').';
        if (!await ask({ title: 'Save this change?', message, action: 'Save' })) return;
      }
      if (updateAccount(existing.id, details)) $('#account-dialog').close();
      return;
    }
    if (already === null || already > months) return 'Months already paid must be from 0 to ' + months + '.';
    // Months paid ahead of their due date are recorded as paid today, not in the future.
    const paidOn = due => due > today() ? today() : due;
    const payments = Array.from({ length: already }, (_, i) => ({ id: newId() + i, amount: monthly, date: paidOn(addMonths(first, i)) }));
    if (saveAccount({ id: newId(), ...details, payments })) $('#account-dialog').close();
  });
}
