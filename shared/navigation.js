// Moving from a list to one account.
import { state, render } from './state.js';

// Uses browser history so the back gesture returns to the home screen.
export function openAccount(id) {
  state.openId = id;
  history.pushState({ id }, '');
  render();
  scrollTo(0, 0);
}
