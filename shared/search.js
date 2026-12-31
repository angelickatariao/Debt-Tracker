// The account name search, used by the account list and by Monthly due.
import { el } from './ui.js';

let search = ''; // text typed in the list's search box

export const clearSearch = () => { search = ''; };
export const searching = () => !!search.trim();
export const nameMatches = account => account.name.toLowerCase().includes(search.trim().toLowerCase());

export function searchBox(onSearch) {
  return el('input', {
    type: 'search', class: 'search', value: search, placeholder: 'Search account name', 'aria-label': 'Search account name',
    oninput: event => { search = event.target.value; onSearch(); }
  });
}
