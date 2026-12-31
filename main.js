// Starts the app and picks which screen to show.
import { today } from './shared/format.js';
import { $, button, showMessage } from './shared/ui.js';
import { loadViews } from './shared/views.js';
import { loadFirebase } from './shared/database.js';
import { signOutNow } from './shared/auth.js';
import { findAccount } from './shared/calculations.js';
import { listen } from './shared/store.js';
import { listenBudget } from './shared/budget-store.js';
import { state, render, onRender } from './shared/state.js';
import { signInScreen } from './pages/sign-in/sign-in.js';
import { homeScreen } from './pages/home/home.js';
import { detailsScreen } from './pages/account-details/account-details.js';
import { setupAccountForm } from './pages/account-form/account-form.js';
import { setupPaymentForm } from './pages/payment-form/payment-form.js';
import { setupBackup } from './pages/backup/backup.js';
import { dashboardScreen } from './pages/dashboard/dashboard.js';
import { budgetScreen } from './pages/budget/budget.js';
import { setupCategories } from './pages/categories/categories.js';
import { setupBudgetForm } from './pages/budget-form/budget-form.js';

let renderedOn = null; // date the screen was last drawn, or null before the first time

function draw() {
  if (state.user === undefined) return showMessage('Loading…', '');
  if (!state.user) return $('#app').replaceChildren(signInScreen());
  if (!state.loaded) {
    return showMessage('Loading your debts…', 'If this stays, check your internet connection.',
      button('Sign out', 'btn', signOutNow));
  }
  const account = state.openId && findAccount(state.openId);
  $('#app').replaceChildren(...(account ? detailsScreen(account) : state.tab === 'budget' ? budgetScreen() : state.tab === 'debts' ? homeScreen() : dashboardScreen()));
  renderedOn = today();
}

// The app can stay open for days, so update the due dates when it is reopened.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && renderedOn && renderedOn !== today()) render();
});

addEventListener('popstate', event => {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  state.openId = event.state?.id ?? null;
  state.tab = event.state?.tab ?? 'dashboard';
  render();
  scrollTo(0, 0);
});

async function start() {
  history.replaceState(null, '');
  try {
    await loadViews();
  } catch (error) {
    console.error(error);
    showMessage('The app couldn’t start', 'Connect to the internet, then open it again.');
    return;
  }
  setupAccountForm();
  setupPaymentForm();
  setupBackup();
  setupBudgetForm();
  setupCategories();
  document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
  render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(console.error);
  }
  try {
    state.fb = await loadFirebase();
  } catch (error) {
    console.error(error);
    showMessage('The app couldn’t start', 'Connect to the internet, then open it again.');
    return;
  }
  state.fb.onAuthStateChanged(state.fb.auth, current => {
    if (state.stopListening) state.stopListening();
    state.stopListening = null;
    if (state.stopBudget) state.stopBudget();
    state.stopBudget = null;
    state.budget = [];
    state.categories = null;
    state.budgetStatus = 'loading';
    state.tab = 'dashboard';
    state.user = current;
    state.accounts = [];
    state.loaded = false;
    state.openId = null;
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    render();
    if (state.user) {
      listen();
      state.stopBudget = listenBudget();
    }
  });
  // Ask the browser not to clear the saved copy when space runs low.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

onRender(draw);
start();
