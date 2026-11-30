// Fluid motion for Dayline.
//
// Screens are updated in place by morph.js, so elements that stay on screen keep
// their state and CSS transitions do most of the work (switches slide, ticks draw,
// progress bars grow, the tab pill glides). This module adds what CSS can't:
//   • list items glide from their old place to their new one (FLIP),
//   • new content fades in; when you switch Past / Today / Future it slides in
//     from the side you're moving towards,
//   • a different screen from the bottom bar cross-fades in,
//   • items being removed shrink away,
//   • a soft light follows your finger on glass.
// Everything is skipped when the phone asks for reduced motion.

import { morph } from './morph.js';

const reduce = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const GLIDE = 'cubic-bezier(0.25, 1, 0.3, 1)'; // smooth, no overshoot
const TASK_TABS = ['past', 'today', 'future'];

let lastRoute = null;
let rects = new Map(); // data-key → position before the update
let marks = new Map(); // data-key → class to play once after the next update

// Ask for a one-off effect on an item after the next update.
export function mark(key, cls) {
  marks.set(key, cls);
}

// Shrinks an element away; resolves when it's gone.
export function leave(el) {
  if (!el || reduce()) return Promise.resolve();
  el.style.height = el.getBoundingClientRect().height + 'px';
  el.classList.add('is-leaving');
  requestAnimationFrame(() => {
    el.style.height = '0px';
  });
  return new Promise((r) => setTimeout(r, 300));
}

// Draw `html` into `root` in place, animating the difference.
export function update(root, html, route) {
  const pageChanged = lastRoute !== null && route !== lastRoute;
  const from = lastRoute;
  lastRoute = route;

  if (reduce()) {
    morph(root, html);
    placePills();
    marks.clear();
    return;
  }

  rects = new Map();
  for (const el of root.querySelectorAll('[data-key]')) rects.set(el.dataset.key, el.getBoundingClientRect());

  const inserted = morph(root, html);
  placePills();

  if (pageChanged && !(TASK_TABS.includes(from) && TASK_TABS.includes(route))) {
    // a different screen: soft cross-fade of the whole page
    root.getAnimations().forEach((a) => a.cancel());
    root.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], {
      duration: 320,
      easing: GLIDE,
    });
  } else {
    // same screen, or switching Past / Today / Future: move what stayed, fade in what's new
    const dir = pageChanged ? Math.sign(TASK_TABS.indexOf(route) - TASK_TABS.indexOf(from)) : 0;
    glide(root);
    for (const el of inserted) {
      if (!el.isConnected) continue;
      el.animate(
        dir
          ? [{ opacity: 0, transform: `translateX(${dir * 24}px)` }, { opacity: 1, transform: 'none' }]
          : [{ opacity: 0, transform: 'translateY(-6px) scale(0.98)' }, { opacity: 1, transform: 'none' }],
        { duration: dir ? 380 : 420, easing: GLIDE }
      );
    }
  }

  for (const [key, cls] of marks) {
    const el = root.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (!el) continue;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 900);
  }
  marks.clear();
}

// FLIP: items that moved slide from where they were.
function glide(root) {
  for (const el of root.querySelectorAll('[data-key]')) {
    const old = rects.get(el.dataset.key);
    if (!old) continue;
    const now = el.getBoundingClientRect();
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 480, easing: GLIDE });
  }
}

// A glass pill under the selected option. It stays in the page, so CSS moves it smoothly.
export function placePills() {
  // A pill whose box was reused for something else (after a screen change) goes away.
  for (const stray of document.querySelectorAll('.pill')) {
    if (!stray.parentElement?.hasAttribute('data-pill')) stray.remove();
  }
  for (const box of document.querySelectorAll('[data-pill]')) {
    const active = box.querySelector('[aria-current="page"], [aria-pressed="true"]');
    let pill = box.querySelector(':scope > .pill');
    if (!active) {
      pill?.remove();
      continue;
    }
    const fresh = !pill;
    if (fresh) {
      pill = document.createElement('span');
      pill.className = 'pill';
      pill.setAttribute('aria-hidden', 'true');
      pill.setAttribute('data-keep', '');
      pill.style.transition = 'none';
      box.prepend(pill);
    }
    Object.assign(pill.style, {
      left: active.offsetLeft + 'px',
      top: active.offsetTop + 'px',
      width: active.offsetWidth + 'px',
      height: active.offsetHeight + 'px',
    });
    if (fresh) {
      void pill.offsetWidth;
      pill.style.transition = '';
    }
  }
}
window.addEventListener('resize', () => placePills());

// Light that follows your finger or pointer on glass, like a reflection.
const SHINE = '.btn, .btn-icon, .glass, .chip-btn, .step, .tab, .seg button, .task, .day-item, .tabbar a';
function shine(e) {
  const el = e.target.closest?.(SHINE);
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--mx', `${e.clientX - r.left}px`);
  el.style.setProperty('--my', `${e.clientY - r.top}px`);
}
document.addEventListener('pointermove', shine, { passive: true });
document.addEventListener('pointerdown', shine, { passive: true });
