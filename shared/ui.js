// Pieces used to build the screens.

import { numericDate, parseDate, withCommas } from './format.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key.startsWith('aria-')) node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children.filter(c => c !== null));
  return node;
}

export const button = (label, className, onclick) => el('button', { type: 'button', class: className, onclick }, label);
export const line = (left, right, className = '') => el('div', { class: 'line ' + className }, el('span', {}, left), el('span', { class: 'money' }, right));

// A date you can type as MM/dd/yyyy or pick from the calendar. The date input keeps the value;
// it sits invisibly over the calendar icon, because it can't be told which format to show.
export function dateBox(picker) {
  const text = el('input', { type: 'text', class: 'datetext', inputMode: 'numeric', autocomplete: 'off', placeholder: 'mm/dd/yyyy', maxLength: 10 });
  const box = el('span', { class: 'datebox' });
  if (picker.parentNode) picker.before(box);
  box.append(text, el('span', { class: 'calendar' }, picker));

  picker.setAttribute('aria-label', 'Open calendar');
  picker.sync = () => { text.value = picker.value ? numericDate(picker.value) : ''; };
  picker.sync();
  picker.addEventListener('input', picker.sync);
  picker.onclick = () => {
    try { picker.showPicker(); } catch {} // older browsers open the picker by themselves
  };
  text.oninput = event => {
    // Phone number pads have no "/", so add it while typing.
    if (!(event.inputType || '').startsWith('delete')) {
      text.value = text.value.replace(/\/\/+/g, '/').replace(/^(\d\d|\d\d\/\d\d)$/, '$1/');
    }
    picker.value = parseDate(text.value);
  };
  return box;
}

export function progressBar(done, all) {
  return el('progress', { max: all, value: done, 'aria-label': 'Amount paid' });
}
export function showMessage(title, text, ...extra) {
  $('#app').replaceChildren(el('div', { class: 'empty' },
    el('p', { class: 'name' }, title), el('p', { class: 'muted' }, text), ...extra));
}
// ---------- Forms ----------

export function showDialog(dialog) {
  $('.error', dialog).textContent = '';
  dialog.showModal();
}
// Blocks a second submit while the first is still being saved.
export function onSubmit(form, handler) {
  let busy = false;
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    try {
      const problem = await handler(form.elements);
      $('.error', form).textContent = problem || '';
    } finally {
      busy = false;
    }
  };
}

// An amount box that adds the commas while you type.
export function moneyBox(input) {
  input.addEventListener('input', event => {
    const text = input.value;
    const formatted = withCommas(text);
    if (formatted === text) return;
    // Keep the cursor after the same digit, though commas moved around it.
    let digits = text.slice(0, input.selectionStart).replace(/[^\d.]/g, '').length;
    let cursor = 0;
    while (digits > 0 && cursor < formatted.length) if (formatted[cursor++] !== ',') digits--;
    if (event.inputType === 'deleteContentForward' && formatted[cursor] === ',') cursor++;
    input.value = formatted;
    input.setSelectionRange(cursor, cursor);
  });
}

// A title that opens and closes what is under it. Each one is remembered on this device.
export function collapsible(toggle, body, key) {
  const show = open => {
    body.hidden = !open;
    toggle.setAttribute('aria-expanded', open);
  };
  show(localStorage.getItem(key) !== '1');
  toggle.onclick = () => {
    show(body.hidden);
    localStorage.setItem(key, body.hidden ? '1' : '0');
  };
}
