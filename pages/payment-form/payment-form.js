// Recording a payment of any amount.
import { today, money, parseMoney, amountText } from '../../shared/format.js';
import { $, dateBox, moneyBox, showDialog, onSubmit } from '../../shared/ui.js';
import { remaining, findAccount } from '../../shared/calculations.js';
import { addPayment } from '../../shared/store.js';
import { state } from '../../shared/state.js';

export function openPayForm(amount) {
  const payForm = $('#pay-form');
  payForm.elements.amount.value = amountText(amount);
  payForm.elements.date.max = today();
  payForm.elements.date.value = today();
  payForm.elements.date.sync();
  showDialog($('#pay-dialog'));
}

// Runs once, after the HTML has been loaded.
export function setupPaymentForm() {
  const payForm = $('#pay-form');
  dateBox(payForm.elements.date);
  moneyBox(payForm.elements.amount);
  onSubmit(payForm, async fields => {
    const account = findAccount(state.openId);
    const amount = parseMoney(fields.amount.value);
    if (!account) return 'This account was deleted on another device.';
    if (!amount) return 'Enter the amount you paid, like 2500 or 2,500.50.';
    if (amount > remaining(account)) return 'Only ' + money(remaining(account)) + ' is left on this account.';
    if (!fields.date.value) return 'Enter the date you paid as mm/dd/yyyy.';
    if (fields.date.value > today()) return 'The date paid can’t be in the future.';
    if (addPayment(account, amount, fields.date.value)) $('#pay-dialog').close();
  });
}
