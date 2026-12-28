// The footer and its "Contact us" panel. Nothing is requested from Google until the panel is opened.
import { el, icon, button } from './ui.js';

const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSchj50hM4H7yZL91LAJzvnL_f1G10PQollVhdW679X53GdwqQ/viewform';

function openContact() {
  const dialog = el('dialog', { class: 'contact', 'aria-label': 'Contact us' });
  const body = navigator.onLine
    ? el('iframe', { src: `${FORM}?embedded=true`, title: 'Contact us form', referrerpolicy: 'no-referrer' })
    : el('p', { class: 'notice', role: 'alert' }, 'You are offline. Connect to the internet to send us a message.');
  dialog.append(
    el('div', { class: 'contact-head' },
      el('strong', {}, 'Contact us'),
      el('a', { href: FORM, target: '_blank', rel: 'noopener noreferrer' }, 'Open in a new tab ', icon('external-link', 14)),
      button('', { iconName: 'x', 'aria-label': 'Close', onclick: () => dialog.close() })),
    body);
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

export const footer = () => el('footer', { class: 'site-footer' },
  el('span', {}, 'EnglishFlow'),
  button('Contact us', { iconName: 'mail', kind: 'link', onclick: openContact }));
