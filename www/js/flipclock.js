// Flip clock: the Pomodoro countdown full screen, as two big flipping cards: minutes left,
// then seconds in the last minute. The screen stays on and the phone's bars hide
// (timer.keepAwake), so the phone can stand on the desk as a clock. Power saving: pure
// black, dim grey digits, nothing else lit until you tap. Tap to show the controls; they
// fade again after a few seconds. Back or ✕ closes it.
// Its buttons use the app's own actions (data-act="pomo-pause" and so on, see app.js).
import * as timer from './timer.js';
import * as pomo from './pomodoro.js';

let el = null; // the overlay while open
let tick = null;
let hideTimer = null;
let shiftTimer = null;
let shown = ['', '']; // digits on the cards now
let lastKey = '';

export const isOpen = () => !!el;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const card = (i) => `<div class="fc-card" data-fc="${i}">
    <span class="fc-half fc-top"><b></b></span><span class="fc-half fc-bot"><b></b></span>
  </div>`;

export function open() {
  if (el) return;
  el = document.createElement('div');
  el.className = 'flip';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Pomodoro flip clock');
  el.innerHTML = `
    <header class="fc-head">
      <span class="fc-now" data-fc-now></span>
      <button class="fc-x" data-act="flip-close" aria-label="Close flip clock">✕</button>
    </header>
    <div class="fc-stage" data-fc-stage>
      <div class="fc-clock" role="timer">${card(0)}${card(1)}</div>
      <span class="fc-unit" data-fc-unit></span>
      <p class="fc-label" data-fc-label></p>
      <span class="fc-dots" data-fc-dots></span>
    </div>
    <footer class="fc-ctrls" data-fc-ctrls></footer>`;
  document.body.appendChild(el);
  shown = ['', ''];
  lastKey = '';
  el.addEventListener('click', (e) => {
    if (!e.target.closest('button')) showControls();
  });
  draw(true);
  showControls();
  tick = setInterval(() => draw(false), 250);
  // Every minute the clock moves a few pixels, so nothing burns into an OLED screen.
  shiftTimer = setInterval(() => {
    const s = el?.querySelector('[data-fc-stage]');
    if (s) s.style.transform = `translate(${Math.round(Math.random() * 16 - 8)}px, ${Math.round(Math.random() * 16 - 8)}px)`;
  }, 60000);
  timer.keepAwake(true);
  fullScreen(true);
  document.addEventListener('visibilitychange', onVisible);
  // Android's back button goes back in history: one entry for the clock, so back closes it.
  history.pushState({ flip: true }, '');
  window.addEventListener('popstate', onBack);
  requestAnimationFrame(() => el?.classList.add('in'));
}

export function close(fromBack = false) {
  if (!el) return;
  clearInterval(tick);
  clearInterval(shiftTimer);
  clearTimeout(hideTimer);
  window.removeEventListener('popstate', onBack);
  document.removeEventListener('visibilitychange', onVisible);
  timer.keepAwake(false);
  fullScreen(false);
  const gone = el;
  el = null;
  gone.classList.remove('in');
  setTimeout(() => gone.remove(), 250);
  if (!fromBack && history.state?.flip) history.back();
}

const onBack = () => close(true);

// Full screen: no status bar (time, notifications) and no navigation bar. Inside the app
// Capacitor's own SystemBars plugin hides them (it's in every APK since Capacitor 8); a
// swipe from the edge shows them, and they hide again when the controls fade. In a browser
// (the website on a phone) the page itself goes full screen.
function systemBars() {
  const C = window.Capacitor;
  if (!C?.isNativePlatform?.()) return null;
  return (C.registerPlugin ? C.registerPlugin('SystemBars') : C.Plugins?.SystemBars) || null;
}
function fullScreen(on) {
  const bars = systemBars();
  if (bars) {
    (on ? bars.hide({}) : bars.show({}))?.catch?.(() => {});
    return;
  }
  try {
    if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {});
    else if (!on && document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {});
  } catch {}
}
// The browser lets go of its wake lock when the page hides; take it again on return.
const onVisible = () => {
  if (document.visibilityState !== 'visible' || !el) return;
  timer.keepAwake(true);
  fullScreen(true);
};

function showControls() {
  if (!el) return;
  el.classList.add('show-ctrls');
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    // A finished phase keeps its button on screen.
    if (el && !timer.current()?.finished) el.classList.remove('show-ctrls');
    if (el) fullScreen(true); // bars a swipe brought back go away again
  }, 4000);
}

// Moves one card to a new digit: the top half folds down over the old one.
function flipTo(i, d, instant) {
  const c = el.querySelector(`[data-fc="${i}"]`);
  const old = shown[i];
  shown[i] = d;
  const top = c.querySelector('.fc-top b');
  const bot = c.querySelector('.fc-bot b');
  if (instant || old === '' || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    top.textContent = bot.textContent = d;
    return;
  }
  c.querySelectorAll('.fc-flap').forEach((f) => f.remove());
  top.textContent = d; // new top waits behind the falling flap
  bot.textContent = old; // old bottom stays until the flap lands on it
  const down = document.createElement('span');
  down.className = 'fc-half fc-top fc-flap fc-fall';
  down.innerHTML = `<b>${old}</b>`;
  const up = document.createElement('span');
  up.className = 'fc-half fc-bot fc-flap fc-land';
  up.innerHTML = `<b>${d}</b>`;
  c.append(down, up);
  up.addEventListener('animationend', () => {
    bot.textContent = shown[i];
    down.remove();
    up.remove();
  });
}

function draw(instant) {
  if (!el) return;
  const t = timer.current();
  // The Pomodoro was ended (here, from the notification or the widget): nothing to show.
  if (!t || t.taskId !== pomo.ID) return close();

  // Minutes left, rounded up (25 at the start); in the last minute the seconds count down.
  const s = Math.ceil(timer.remaining() / 1000);
  const lastMinute = s <= 60 && !t.finished;
  const n = t.finished ? 0 : lastMinute ? s : Math.min(99, Math.ceil(s / 60));
  String(n).padStart(2, '0').split('').forEach((d, i) => d !== shown[i] && flipTo(i, d, instant));
  el.classList.toggle('secs', lastMinute);
  el.querySelector('[data-fc-unit]').textContent = lastMinute ? 'seconds' : n === 1 ? 'minute' : 'minutes';

  el.querySelector('[data-fc-now]').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  const p = pomo.state() || {};
  const phase = p.phase || 'focus';
  const paused = timer.isPaused();
  const ended = !!t.finished;
  // Only rebuild the words and buttons when something about them changed.
  const key = `${phase}|${p.round}|${paused}|${ended}|${p.subject}`;
  if (key === lastKey) return;
  lastKey = key;

  const onBreak = phase !== 'focus';
  el.classList.toggle('break', onBreak);
  el.classList.toggle('paused', paused);
  el.classList.toggle('ended', ended);
  el.querySelector('[data-fc-label]').innerHTML = ended
    ? phase === 'focus' ? 'Focus done · time for a break' : 'Break over · back to focus'
    : paused ? 'Paused'
    : phase === 'focus' ? `Focus ${p.round || 1}/${pomo.ROUNDS} · <em>${esc(p.subject || 'Study')}</em>`
    : phase === 'long' ? 'Long break · well done' : 'Break · stand up, drink water';
  const round = p.round || 1;
  const lit = phase === 'focus' && !ended ? round - 1 : round;
  el.querySelector('[data-fc-dots]').innerHTML = Array.from({ length: pomo.ROUNDS }, (_, i) => `<i class="${i < lit ? 'on' : ''} ${i === round - 1 && phase === 'focus' ? 'now' : ''}"></i>`).join('');
  el.querySelector('[data-fc-ctrls]').innerHTML = ended
    ? `<button class="fc-btn main" data-act="pomo-next">${phase === 'focus' ? 'Start break' : 'Start focus'}</button>`
    : `<button class="fc-btn main" data-act="${paused ? 'pomo-resume' : 'pomo-pause'}">${paused ? 'Resume' : 'Pause'}</button>
       <button class="fc-btn" data-act="pomo-next">${onBreak ? 'Skip break' : 'Skip'}</button>`;
  if (ended) showControls();
}
