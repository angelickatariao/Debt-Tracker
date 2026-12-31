// Hiding amounts. Remembered on this device, so they stay hidden the next time.
import { money } from './format.js';
import { render } from './state.js';

let hidden = localStorage.getItem('hideTotal') === '1';
export const shown = centavos => (hidden ? '₱ ••••••' : money(centavos));
export const amountsHidden = () => hidden;

// Sets up an eye button: an open eye, or a crossed out one while amounts are hidden.
export function eyeButton(button, slash) {
  slash.style.display = hidden ? '' : 'none';
  button.setAttribute('aria-label', hidden ? 'Show amounts' : 'Hide amounts');
  button.onclick = () => {
    hidden = !hidden;
    localStorage.setItem('hideTotal', hidden ? '1' : '0');
    render();
  };
}
