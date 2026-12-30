// SavAccount — phones and tablets: which screen this is, the bar at the top of a screen and the steps of a flow, which the back gesture undoes one at a time.
import { t } from './i18n.js';
import { html, render, $, act } from './core.js';

/** A phone, also on its side: the same query as the phones of app.css. */
export const phone = matchMedia('(max-width: 760px), (max-width: 960px) and (max-height: 500px) and (pointer: coarse)');
/** Phones and tablets: large controls, one menu instead of the boxes of the header, the account in rows. The same query is in app.css. */
export const touch = matchMedia('(max-width: 760px), (pointer: coarse)');
/** Inside the app of a service, on a phone or a tablet (see theme.js). */
export const inApp = 'inApp' in document.documentElement.dataset;
/** Inside the app of SavAccount: the sign-in is its first screen, with nothing before it. */
export const ownApp = /\bSavAccountApp\//.test(navigator.userAgent);
/** In an app of ours, or SavAccount itself installed on the home screen: no credit, and Privacy and Terms only in the menus. */
export const installed = inApp || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

// ---------- the start of the bar

let start = ['', null];
/** What the bar starts with: 'back' (an arrow), 'cancel' (the word) or '' (nothing), and what it does. */
export function lead(kind = '', run = null) { start = [kind, run]; drawLead(); }
export function drawLead() {
  const box = $('[data-lead]'), [kind, run] = start;
  if (!box) return;
  render(box, kind === 'cancel' ? html`<sav-button appearance="ghost" variant="neutral" class="bar-cancel">${t('cancel')}</sav-button>`
    : kind === 'back' ? html`<sav-button square appearance="ghost" variant="neutral" label="${t('back')}"><sav-icon name="arrow-left"></sav-icon></sav-button>` : '');
  $('sav-button', box)?.addEventListener('click', (e) => act(e.currentTarget, async () => run()));
}

// ---------- steps: the second step of the sign-in, the QR code, the second half of a form… They have the address of their
// page, so each one is an entry of the history: the arrow of the bar and the back gesture of the phone do the same thing.

const undo = [];
const at = () => history.state?.step || 0;
let leaving = false;
if (at()) history.replaceState({ ...history.state, step: 0 }, ''); // a page loaded again starts from its first step

/** From here on, going back runs `back` instead of leaving the page. Only on phones and tablets: with a mouse the page has its own link. */
export function step(back) {
  if (!touch.matches) return;
  undo.push(back);
  history.pushState({ ...history.state, step: at() + 1 }, '');
  lead('back', () => history.back());
}

/** The next screen of a flow, drawn by `draw` inside `el`; going back finds the one before as it was left. */
export function next(el, draw) {
  const before = el.firstElementChild, was = start;
  step(() => { el.replaceChildren(before); lead(...was); });
  draw();
}

/** For the popstate of the router: true when going back only undid a step. */
export function stepBack() {
  if (leaving) return true;
  if (undo.length <= at()) return false;
  const back = undo[at()];
  undo.length = at();
  back();
  return true;
}

export const forgetSteps = () => { undo.length = 0; };

/** Before leaving a page for good its steps leave the history, so going back later does not land on them. */
export const unwind = () => new Promise((ok) => {
  const n = at();
  forgetSteps();
  if (!n) return ok();
  leaving = true;
  let late = 0;
  const end = () => { clearTimeout(late); removeEventListener('popstate', end); leaving = false; ok(); };
  addEventListener('popstate', end);
  late = setTimeout(end, 500);
  history.go(-n);
});

/** The bar is part of the page until something slides under it; the buttons at the bottom show that there is more to read. */
export function edges() {
  const r = document.scrollingElement;
  $('.bar')?.toggleAttribute('data-over', r.scrollTop > 4);
  const dock = $('.dock');
  dock?.toggleAttribute('data-over', r.scrollHeight - innerHeight - r.scrollTop > 4 && dock.getBoundingClientRect().bottom > innerHeight - 2);
}
addEventListener('scroll', edges, { passive: true });

// ---------- the keyboard

/** Android makes the page shorter when the keyboard opens: the field being written and the button of its form stay in sight. */
export function showField() {
  const field = document.activeElement, form = field?.closest?.('form');
  if (!touch.matches || !form || field.closest('sav-dialog')) return;
  const button = [...form.querySelectorAll('sav-button[type="submit"], sav-button[data-next]')].find((b) => b.offsetHeight);
  const top = field.getBoundingClientRect().top - ($('.bar')?.offsetHeight || 0) - 10, end = (button || field).getBoundingClientRect().bottom + 12 - innerHeight;
  if (top < 0) scrollBy(0, top); else if (end > 0) scrollBy(0, Math.min(end, top));
}
addEventListener('resize', () => requestAnimationFrame(() => { showField(); edges(); }));

// iPhones leave the page as it is and lay the keyboard over it: the sheets stand on top of the keyboard (--keyboard in app.css)
const view = window.visualViewport;
const lift = () => {
  const h = view.scale > 1.05 ? 0 : Math.round(innerHeight - view.height - view.offsetTop);
  document.documentElement.style.setProperty('--keyboard', `${h > 80 ? h : 0}px`);
};
if (view) { view.addEventListener('resize', lift); view.addEventListener('scroll', lift); }
