import './style.css';
import { mountCar } from './car3d';

type State = 'idle' | 'compact' | 'expanded';
const ORDER: State[] = ['idle', 'compact', 'expanded'];

const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T;
const island = $('#island');
const screen = $('.screen');
screen.dataset.island = 'idle';
const car = mountCar(document.querySelector('#car3d') as HTMLCanvasElement);
let carOff = 0;
const wrap = $('#deviceWrap');
const segThumb = $('#segThumb');
const playBtn = $('#play');
const segButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-go]')];

/* ---------------------------------------------------------------
   Spring easing → CSS linear(). Real spring physics, so the island
   overshoots and settles the way the hardware one does.
---------------------------------------------------------------- */
function spring(stiffness: number, damping: number, mass = 1) {
  const dt = 1 / 120;
  let x = 0;
  let v = 0;
  const pts: number[] = [];
  let t = 0;
  let still = 0;
  while (t < 3) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt;
    x += v * dt;
    t += dt;
    pts.push(x);
    still = Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01 ? still + 1 : 0;
    if (still > 6) break;
  }
  // thin to ~60 stops, always keep the final 1
  const step = Math.max(1, Math.floor(pts.length / 60));
  const out = pts.filter((_, i) => i % step === 0).map((p) => +p.toFixed(4));
  out.push(1);
  return { easing: `linear(0, ${out.join(', ')})`, duration: t };
}

const SPRINGS = {
  grow: spring(260, 20), // snappy, visible overshoot
  shrink: spring(300, 28), // tighter on the way back
  soft: spring(180, 18),
};
document.documentElement.style.setProperty('--spring-soft', SPRINGS.soft.easing);

/* ---------------------------------------------------------------
   Charge data
---------------------------------------------------------------- */
const LEVEL = 0.78;
const KM_PER_PCT = 5.45;
island.style.setProperty('--level', String(LEVEL));
const pctEls = document.querySelectorAll<HTMLElement>('[data-pct]');
const rangeEl = $('[data-range]');

let countRaf = 0;
function countUp(from: number, to: number, ms: number) {
  cancelAnimationFrame(countRaf);
  const t0 = performance.now();
  const tick = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    const pct = Math.round(from + (to - from) * e);
    pctEls.forEach((el) => (el.textContent = String(pct)));
    rangeEl.textContent = String(Math.round(pct * KM_PER_PCT));
    if (k < 1) countRaf = requestAnimationFrame(tick);
  };
  countRaf = requestAnimationFrame(tick);
}

/* ---------------------------------------------------------------
   State machine
---------------------------------------------------------------- */
let state: State = 'idle';

function setState(next: State) {
  if (next === state) return;
  const grows = ORDER.indexOf(next) > ORDER.indexOf(state);
  const s = grows ? SPRINGS.grow : SPRINGS.shrink;
  // set on the screen so the island and the status-bar ears share one spring
  screen.style.setProperty('--spring', s.easing);
  screen.style.setProperty('--dur', `${s.duration.toFixed(3)}s`);
  state = next;
  island.dataset.state = next;
  screen.dataset.island = next;

  const i = ORDER.indexOf(next);
  segThumb.style.setProperty('--i', String(i));
  segButtons.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.go === next)));

  // the 3D car only renders while the card is (or is leaving) expanded
  clearTimeout(carOff);
  if (next === 'expanded') car.setActive(true);
  else carOff = window.setTimeout(() => car.setActive(false), 500);

  if (next === 'expanded') countUp(Math.round(LEVEL * 100) - 9, Math.round(LEVEL * 100), 1200);
  else if (next === 'compact') countUp(Math.round(LEVEL * 100), Math.round(LEVEL * 100), 1);
}

/* ---------------------------------------------------------------
   Autoplay loop: idle → compact → expanded → compact → idle
---------------------------------------------------------------- */
const SCRIPT: [State, number][] = [
  ['idle', 1400],
  ['compact', 2200],
  ['expanded', 3800],
  ['compact', 1600],
];
let step = 0;
let timer = 0;
let playing = true;

function run() {
  const [s, hold] = SCRIPT[step];
  setState(s);
  timer = window.setTimeout(() => {
    step = (step + 1) % SCRIPT.length;
    run();
  }, hold);
}
function setPlaying(on: boolean) {
  playing = on;
  playBtn.classList.toggle('paused', !on);
  clearTimeout(timer);
  if (on) {
    step = Math.max(0, SCRIPT.findIndex(([s]) => s === state));
    // continue from the step after the one we're showing
    step = (step + 1) % SCRIPT.length;
    run();
  }
}

function manual(next: State) {
  setPlaying(false);
  setState(next);
}

island.addEventListener('click', () => {
  manual(state === 'idle' ? 'compact' : state === 'compact' ? 'expanded' : 'compact');
});
island.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') island.click();
});
segButtons.forEach((b) => b.addEventListener('click', () => manual(b.dataset.go as State)));
playBtn.addEventListener('click', () => setPlaying(!playing));
// tap outside the island on the screen collapses it, like iOS
$('.home').addEventListener('click', () => {
  if (state === 'expanded') manual('compact');
});

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return;
  if (e.key === '1') manual('idle');
  else if (e.key === '2') manual('compact');
  else if (e.key === '3') manual('expanded');
  else if (e.key === ' ') {
    e.preventDefault();
    setPlaying(!playing);
  } else if (e.key.toLowerCase() === 'h') document.body.classList.toggle('clean');
});

/* ---------------------------------------------------------------
   Home screen icons (simple, hand-drawn glyphs)
---------------------------------------------------------------- */
type App = { name: string; bg: string; svg: string };
const W = 'fill="#fff"';
const APPS: App[] = [
  { name: 'Photos', bg: '#fff', svg: `<g transform="translate(12 12)">${[0, 45, 90, 135, 180, 225, 270, 315].map((r, i) => `<ellipse rx="3.4" ry="6.5" cy="-5.5" transform="rotate(${r})" fill="${['#ff9f0a', '#ffd60a', '#a4d84a', '#34c759', '#32ade6', '#5856d6', '#af52de', '#ff375f'][i]}" opacity=".85"/>`).join('')}</g>` },
  { name: 'Camera', bg: 'linear-gradient(#e5e5ea,#a1a1a6)', svg: `<rect x="2" y="6" width="20" height="14" rx="3.5" fill="#1c1c1e"/><rect x="8" y="3.5" width="8" height="4" rx="1.5" fill="#1c1c1e"/><circle cx="12" cy="13" r="4.6" fill="#48484a"/><circle cx="12" cy="13" r="2.6" fill="#1c1c1e"/>` },
  { name: 'Mail', bg: 'linear-gradient(#5ac8fa,#007aff)', svg: `<rect x="2.5" y="5.5" width="19" height="13" rx="2.5" ${W}/><path d="m3.5 7 8.5 6.2L20.5 7" fill="none" stroke="#2b8cf6" stroke-width="1.6"/>` },
  { name: 'Notes', bg: '#fff', svg: `<rect x="-2" y="-2" width="28" height="8" fill="#ffd60a"/><path d="M4 11h16M4 15h16M4 19h11" stroke="#d1d1d6" stroke-width="1.2"/>` },
  { name: 'Maps', bg: 'linear-gradient(135deg,#a8e063 0%,#e9f3da 45%,#f6f0e2 100%)', svg: `<path d="M-2 16 26 6" stroke="#fff" stroke-width="4"/><path d="M-2 16 26 6" stroke="#ffcc00" stroke-width="1.4"/><path d="M15 -2v28" stroke="#fff" stroke-width="3"/><circle cx="9" cy="10" r="3.5" fill="#007aff" stroke="#fff" stroke-width="1.5"/>` },
  { name: 'Clock', bg: '#1c1c1e', svg: `<circle cx="12" cy="12" r="10" fill="#fff"/><path d="M12 12V5.5M12 12l4.5 2.5" stroke="#1c1c1e" stroke-width="1.6" stroke-linecap="round"/><path d="M12 12 7 17" stroke="#ff9500" stroke-width="1"/><circle cx="12" cy="12" r="1.2" fill="#ff9500"/>` },
  { name: 'Wallet', bg: '#1c1c1e', svg: `<rect x="3" y="4" width="18" height="6" rx="1.5" fill="#34c759"/><rect x="3" y="7" width="18" height="6" rx="1.5" fill="#ffcc00"/><rect x="3" y="10" width="18" height="6" rx="1.5" fill="#ff9500"/><path d="M2.5 13.5h6.5a3 3 0 0 0 6 0h6.5V20a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 20Z" fill="#e5e5ea"/>` },
  { name: 'Settings', bg: 'linear-gradient(#8e8e93,#636366)', svg: `<g transform="translate(12 12)">${Array.from({ length: 12 }, (_, i) => `<rect x="-1.4" y="-10" width="2.8" height="5" rx=".8" fill="#d1d1d6" transform="rotate(${i * 30})"/>`).join('')}<circle r="6.6" fill="#d1d1d6"/><circle r="4.4" fill="#636366"/><circle r="2" fill="#d1d1d6"/></g>` },
  { name: 'Podcasts', bg: 'linear-gradient(#d56efc,#8a2be2)', svg: `<circle cx="12" cy="10" r="2.6" ${W}/><rect x="10.6" y="13.5" width="2.8" height="7" rx="1.4" ${W}/><path d="M7.4 15a6.5 6.5 0 1 1 9.2 0M4.6 17.6a10 10 0 1 1 14.8 0" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>` },
  { name: 'Fitness', bg: '#000', svg: `<circle cx="12" cy="12" r="9" fill="none" stroke="#fa114f" stroke-width="2.6" stroke-dasharray="44 60" transform="rotate(-90 12 12)" stroke-linecap="round"/><circle cx="12" cy="12" r="6" fill="none" stroke="#a6ff00" stroke-width="2.6" stroke-dasharray="26 60" transform="rotate(-90 12 12)" stroke-linecap="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="#00d8ff" stroke-width="2.6" stroke-dasharray="15 60" transform="rotate(-90 12 12)" stroke-linecap="round"/>` },
  { name: 'Home', bg: '#fff', svg: `<path d="M12 3.5 2.8 11.4h2.7V20h13V11.4h2.7Z" fill="#ff9500"/><rect x="10" y="14" width="4" height="6" rx="1" fill="#fff"/>` },
  { name: 'BE 6', bg: 'radial-gradient(120% 90% at 50% 110%, #0f3d27, #050506 70%)', svg: `<path d="M3 15.5h18" stroke="#7cffb2" stroke-width="1.4" stroke-linecap="round"/><path d="M5 15.5 7 12l4-1.6h5l3 2.6 1.5 2.5" fill="none" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/><text x="12" y="8.6" text-anchor="middle" font-family="-apple-system,Helvetica,Arial" font-weight="800" font-size="5.4" letter-spacing="1" fill="#fff">BE 6</text>` },
];
const DOCK: App[] = [
  { name: 'Phone', bg: 'linear-gradient(#65e06b,#30c04a)', svg: `<path d="M7.2 3.5c.7-.3 1.4 0 1.8.7l1.4 2.9c.3.6.1 1.4-.4 1.8l-1.3 1c.9 2 2.6 3.7 4.5 4.6l1-1.3c.4-.6 1.2-.7 1.8-.4l2.9 1.4c.7.3 1 1.1.7 1.8l-.6 1.6c-.4 1.1-1.6 1.8-2.8 1.6C9.6 18 5.9 14.3 5 8.8c-.2-1.2.4-2.4 1.6-2.8Z" ${W}/>` },
  { name: 'Messages', bg: 'linear-gradient(#65e06b,#30c04a)', svg: `<ellipse cx="12" cy="11.5" rx="9" ry="7.4" ${W}/><path d="M5.5 16.5c-.3 1.6-1.2 2.8-2.3 3.5 2.3.2 4.2-.6 5.3-1.6Z" ${W}/>` },
  { name: 'Browser', bg: '#fff', svg: `<circle cx="12" cy="12" r="10" fill="url(#bgrad)"/><defs><linearGradient id="bgrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5ac8fa"/><stop offset="1" stop-color="#0a64e6"/></linearGradient></defs>${Array.from({ length: 24 }, (_, i) => `<rect x="11.75" y="2.6" width=".5" height="${i % 2 ? 1.2 : 2}" fill="#fff" transform="rotate(${i * 15} 12 12)"/>`).join('')}<path d="M12 12 17.5 6.5 13.4 13.4Z" fill="#ff3b30"/><path d="M12 12 6.5 17.5 10.6 10.6Z" ${W}/>` },
  { name: 'Music', bg: 'linear-gradient(#ff6584,#fa2d48)', svg: `<path d="M9 17.2V6.6l10-2.2v10.4" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><ellipse cx="7" cy="17.4" rx="2.6" ry="2.1" ${W}/><ellipse cx="17" cy="15" rx="2.6" ry="2.1" ${W}/>` },
];

function renderApps(list: App[], into: HTMLElement) {
  into.innerHTML = list
    .map(
      (a) => `<div class="app"><div class="app-icon" style="background:${a.bg}"><svg viewBox="0 0 24 24">${a.svg}</svg></div><span class="app-label">${a.name}</span></div>`,
    )
    .join('');
}
renderApps(APPS, $('#grid'));
renderApps(DOCK, $('#dock'));

/* ---------------------------------------------------------------
   Fit the 852pt-tall phone into any window
---------------------------------------------------------------- */
function fit() {
  const reserved = document.body.classList.contains('clean') ? 48 : 130;
  const s = Math.min(1, (innerHeight - reserved) / 880, (innerWidth - 32) / 421);
  wrap.style.setProperty('--fit', String(Math.max(0.3, s)));
}
fit();
addEventListener('resize', fit);
new MutationObserver(fit).observe(document.body, { attributes: true, attributeFilter: ['class'] });

/* ---------------------------------------------------------------
   Go
---------------------------------------------------------------- */
segButtons.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.go === 'idle')));
if (navigator.webdriver) {
  // gallery thumbnail: show the headline state, no motion
  document.body.classList.add('still');
  setPlaying(false);
  setState('expanded');
  countUp(78, 78, 1);
  car.setActive(false);
  requestAnimationFrame(() => car.renderStill());
} else {
  run();
}
