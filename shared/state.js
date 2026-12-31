// Values that several files read and change.

export const state = {
  accounts: [],
  budget: [],          // income and expenses
  categories: null,    // own category lists, or null for the starting ones
  budgetStatus: 'loading', // then 'ready' or 'error'
  tab: 'dashboard',    // or 'debts' or 'budget'
  openId: null,        // account shown on the details screen
  fb: null,            // Firebase functions, plus our auth and db
  user: undefined,     // undefined while checking, null when signed out
  loaded: false,       // true once the accounts have arrived
  stopListening: null,
  stopBudget: null
};

let draw = () => {};
// main.js says how to draw the screen, so other files don't have to import it.
export const onRender = handler => { draw = handler; };
export const render = () => draw();
