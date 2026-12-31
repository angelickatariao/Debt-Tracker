// The app's own "Are you sure?" dialog.
import { $ } from '../ui.js';

// Resolves to true only if the action button is tapped. Cancel, Esc and Back give false.
export function ask({ title, message, action, danger = false }) {
  const dialog = $('#confirm-dialog');
  if (dialog.open) return Promise.resolve(false);
  $('#confirm-title').textContent = title;
  $('#confirm-message').textContent = message;
  const yes = $('#confirm-yes');
  yes.textContent = action;
  yes.classList.toggle('danger', danger);
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise(resolve => dialog.addEventListener('close', () => resolve(dialog.returnValue === 'yes'), { once: true }));
}
