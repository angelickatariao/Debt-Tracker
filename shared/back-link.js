// The link from a section back to the dashboard.
import { el, button } from './ui.js';

export const backLink = () => el('div', { class: 'topbar' }, button('‹ Dashboard', 'link', () => history.back()));
