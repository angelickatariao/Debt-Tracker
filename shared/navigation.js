// Moving between screens. Browser history is used, so the back gesture works.
import { state, render } from './state.js';

function go() {
  history.pushState({ tab: state.tab, id: state.openId }, '');
  render();
  scrollTo(0, 0);
}

export function openSection(tab) {
  state.tab = tab;
  go();
}

export function openAccount(id) {
  state.openId = id;
  go();
}
