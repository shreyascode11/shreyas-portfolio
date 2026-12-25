// =====================================================================
// MAIN — orchestrates the whole experience.
//
// Boot order:
//   1. Detect capabilities (touch / reduced motion / WebGL)
//   2. Render project rows from /src/data/projects.js
//   3. Start the preloader; init WebGL behind it after first paint
//   4. On preloader exit: reveals, smooth scroll, cursor, transitions
//   5. Single gsap.ticker loop drives Lenis + both GL scenes + cursor
// =====================================================================
// NOTE: three is never imported at the top level — it's lazy-loaded in
// initGL() so the initial chunk (preloader, styles, UI) stays tiny.
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

import { projects } from './data/projects.js';
import { experience, education, certifications, languages, now } from './data/profile.js';
import { stack } from './data/stack.js';
import { Preloader } from './modules/Preloader.js';
import { Theme } from './modules/Theme.js';
import { Menu } from './modules/Menu.js';
import { SmoothScroll } from './modules/SmoothScroll.js';
import { Cursor } from './modules/Cursor.js';
import { PageTransition } from './modules/PageTransition.js';
import { Reveal } from './modules/Reveal.js';
import { Nav } from './modules/Nav.js';
import { CommandPalette } from './modules/CommandPalette.js';
import { initScramble } from './modules/TextScramble.js';
import { toast, copyText } from './modules/Toast.js';

gsap.registerPlugin(ScrollTrigger);

// Web fonts are off for the very first frame (see index.html); switch
// them on now and load the faces we use explicitly, so "ready" means
// ready rather than "nothing pending yet".
document.documentElement.classList.add('fonts-on');
const fontsReady = document.fonts
  ? Promise.all(
      ['400 1em "Space Grotesk"', '700 1em "Space Grotesk"', '400 1em "Space Mono"', '700 1em "Space Mono"']
        .map((f) => document.fonts.load(f))
    ).catch(() => {})
  : Promise.resolve();

// ---------------------------------------------------------------------
// Capability flags — decide how heavy the experience gets.
// ---------------------------------------------------------------------
const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas');
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

// The hero scene runs everywhere WebGL exists (phones get a lighter
// quality tier). Hover-driven extras (image distortion, custom cursor)
// stay desktop-only since touch has no hover.
const useHeroGL = !reducedMotion && supportsWebGL();
const useDistortion = useHeroGL && !isTouch;

// Phones: the address bar sliding in/out (it reappears as you scroll up)
// fires height-only "resize" events many times a second. Recomputing
// every scroll animation and rebuilding the WebGL canvas on each one is
// what made scrolling judder and stick. Ignore those: ScrollTrigger is
// told to, and our own resize work only runs when the width changes.
ScrollTrigger.config({ ignoreMobileResize: true });
/** Run `fn` on real resizes only — not for a phone's toolbar showing or
 *  hiding (height-only changes on touch). Each caller keeps its own width. */
function onRealResize(fn) {
  let width = window.innerWidth;
  window.addEventListener('resize', () => {
    if (isTouch && window.innerWidth === width) return;
    width = window.innerWidth;
    fn();
  });
}

// Touch devices: skip the GPU-heavy extras that cost every scroll frame
// on a phone — backdrop blur on fixed bars and the full-page grain layer.
// Injected here (not inlined) so first-load HTML stays small.
if (isTouch) {
  document.head.insertAdjacentHTML('beforeend', `<style>
body::after{display:none}
.nav.is-scrolled{backdrop-filter:none;-webkit-backdrop-filter:none;background:color-mix(in srgb,var(--bg) 96%,transparent)}
.totop,.hero__cta .btn{backdrop-filter:none;-webkit-backdrop-filter:none}
.totop{background:var(--bg)}
</style>`);
}

// Longest the preloader will hold for WebGL, measured from boot. The
// preloader's own intro runs about 1.2s.
const GL_WAIT_MS = 700;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Resolves after the page has loaded its critical resources and painted
// a frame. Capped, so one stalled request can't hold everything back.
function afterFirstPaint() {
  const loaded =
    document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise((r) => window.addEventListener('load', r, { once: true }));
  return Promise.race([loaded, wait(2500)]).then(
    () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)))
  );
}

// Resolves when `el` comes within `rootMargin` of the viewport, or a few
// seconds after first paint once the browser is idle, whichever is first.
function whenNear(el, rootMargin, { idleFallback = true } = {}) {
  return new Promise((resolve) => {
    const io = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && done(),
      { rootMargin }
    );
    const done = () => {
      io.disconnect();
      resolve();
    };
    io.observe(el);
    const idle = (cb) =>
      'requestIdleCallback' in window ? requestIdleCallback(cb) : setTimeout(cb, 0);
    if (idleFallback) afterFirstPaint().then(() => wait(3000)).then(() => idle(done));
  });
}

// ---------------------------------------------------------------------
// Render the Work section from data.
// ---------------------------------------------------------------------
// Responsive thumbnails: each project JPEG ships with AVIF and WebP
// siblings at these widths (name-480.avif …). The media column is at
// most 30rem wide on desktop and spans the container under 900px.
const THUMB_WIDTHS = [480, 800, 1200];
const THUMB_SIZES = '(max-width: 900px) 92vw, 480px';

function thumbnail(p) {
  const alt = `${p.name} — project preview`;
  const base = p.image.replace(/\.jpe?g$/i, '');
  const attrs = `alt="${alt}" loading="lazy" decoding="async" width="1200" height="900"`;
  if (base === p.image) return `<img src="${p.image}" ${attrs} />`;
  const srcset = (ext) => THUMB_WIDTHS.map((w) => `${base}-${w}.${ext} ${w}w`).join(', ');
  return `<picture>
      <source type="image/avif" srcset="${srcset('avif')}" sizes="${THUMB_SIZES}" />
      <source type="image/webp" srcset="${srcset('webp')}" sizes="${THUMB_SIZES}" />
      <img src="${p.image}" data-gl-src="${base}-1200.webp" ${attrs} />
    </picture>`;
}

const slugOf = (p) =>
  p.slug || p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const KIND_LABELS = { ai: 'AI', web: 'Web', '3d': '3D' };

// ---------------------------------------------------------------------
// Games: achievements, the side quests and three games (Break the Agent,
// Least Privilege, Bridge for Pip). All load on demand; unlocks that
// happen before the hub arrives are queued.
// ---------------------------------------------------------------------
const BADGE_TOTAL = 12; // keep in step with BADGES in games/hub.js
const achQueue = [];
let gamesHub = null;
let gamesLoading = null;
const games = {};
const achieve = (id) => (gamesHub ? gamesHub.unlock(id) : achQueue.push(id));
let gamesCtx = {}; // filled in boot(): goTo, smoothScroll
function loadGames() {
  gamesLoading ??= import('./games/hub.js').then(({ GamesHub }) => {
    gamesHub = new GamesHub({
      queue: achQueue.splice(0),
      toast,
      pipSay: (kind) => pipSay(kind),
      openGame: (id) => openGame(id),
      onOpen: lockPage,
      onClose: unlockPage
    });
    return gamesHub;
  });
  return gamesLoading;
}
// While a game window is open the page behind stays put: smooth scroll
// paused and native scroll locked, so the wheel / finger only ever moves
// the window's own content
function lockPage() {
  gamesCtx.smoothScroll?.stop();
  document.documentElement.classList.add('modal-open');
}
function unlockPage() {
  if (document.querySelector('dialog.gd[open]')) return; // another one still open
  document.documentElement.classList.remove('modal-open');
  gamesCtx.smoothScroll?.start();
}
const seeProject = (slug) => () => revealProject(document.getElementById(`project-${slug}`), gamesCtx.goTo);
const GAMES = {
  agent: () => import('./games/break-agent.js').then(({ BreakAgent }) => new BreakAgent({
    reducedMotion, onWin: () => achieve('breaker'), onSeeAegis: seeProject('aegis')
  })),
  least: () => import('./games/least.js').then(({ LeastPrivilege }) => new LeastPrivilege({
    onWin: () => achieve('least'), onSeeAegis: seeProject('aegis')
  })),
  bridge: () => import('./games/bridge.js').then(({ PipBridge }) => new PipBridge({
    reducedMotion, onWin: () => achieve('bridge'), onSeeDomain: seeProject('domain')
  }))
};
/** Open one of the games by id ('agent' | 'least' | 'bridge'). */
function openGame(id) {
  if (!GAMES[id]) return;
  games[id] ??= GAMES[id]().then((g) => {
    Object.assign(g, {
      onOpen: lockPage,
      onClose: unlockPage,
      onProgress: () => gamesHub?.refreshQuests()
    });
    return g;
  });
  games[id].then((g) => g.open()).catch((err) => {
    delete games[id];
    console.error('Game failed to load:', err);
    toast('That game didn’t load — check your connection and try again.');
  });
}

/** Trophy counter in the nav — created at boot (behind the intro) from
 *  saved progress, so the header never shifts when the games load. */
function mountTrophy() {
  const actions = document.querySelector('.nav__actions');
  if (!actions) return;
  let n = 0;
  try { n = JSON.parse(localStorage.getItem('achievements') || '[]').length; } catch { /* private mode */ }
  actions.insertAdjacentHTML('afterbegin',
    `<button class="nav__cmd nav__trophy mono" type="button" data-ach-open aria-haspopup="dialog" aria-label="Achievements: ${n} of ${BADGE_TOTAL} found">` +
    '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>' +
    `<span data-ach-count>${n}/${BADGE_TOTAL}</span></button>`);
  actions.querySelector('[data-ach-open]').addEventListener('click', () => loadGames().then((h) => h.openPanel()));
}

/** Tell Pip something happened (no-op until Pip has loaded). */
const pipSay = (kind, detail) => window.dispatchEvent(new CustomEvent('pip', { detail: { kind, detail } }));

/** Before → after strip, e.g. Lighthouse scores vs. the site it replaced. */
function metricsStrip(metrics) {
  if (!metrics?.length) return '';
  return `
    <dl class="metrics" aria-label="Before and after">
      ${metrics.map((m) => `
        <div class="metric">
          <dt class="metric__label mono">${m.label}</dt>
          <dd class="metric__vals">
            <span class="metric__after">${m.after}</span>
            <span class="metric__before mono">was <s>${m.before}</s></span>
          </dd>
        </div>`).join('')}
    </dl>`;
}

function renderProjects() {
  const list = document.querySelector('[data-work-list]');

  list.innerHTML = projects
    .map((p, i) => {
      const index = String(i + 1).padStart(2, '0');
      const tags = p.tech
        .map((t) => `<span class="project__tag">${t}</span>`)
        .join('');
      const ext = (href, label) =>
        `<a class="mono" href="${href}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`;
      const links = [
        p.links.live && ext(p.links.live, 'Live'),
        p.links.github && ext(p.links.github, 'GitHub'),
        ...(p.links.extra ?? []).map((l) => ext(l.url, l.label)),
        `<button class="mono project__share" type="button" data-share aria-label="Copy link to ${p.name}">Copy link #</button>`,
        p.game && `<button class="mono project__share project__play" type="button" data-game="${p.game.id}">Play: ${p.game.label} ▸</button>`
      ]
        .filter(Boolean)
        .join('');

      // Expandable "why & what" panel, sourced from the project's README
      const details =
        p.why || p.features
          ? `
        <div class="project__more">
          <button class="project__more-toggle mono" aria-expanded="false">More +</button>
          <div class="project__details">
            <div class="project__details-inner">
              ${p.why ? `
                <h4 class="project__dlabel mono">Why it exists</h4>
                <p class="project__dtext">${p.why}</p>` : ''}
              ${p.features ? `
                <h4 class="project__dlabel mono">What it does</h4>
                <ul class="project__dlist">
                  ${p.features.map((f) => `<li>${f}</li>`).join('')}
                </ul>` : ''}
            </div>
          </div>
        </div>`
          : '';

      return `
        <li class="project" id="project-${slugOf(p)}" data-kind="${(p.kind ?? []).join(' ')}">
          <div class="project__link">
            <span class="project__index mono">${index}</span>
            <div class="project__body">
              <h3 class="project__title">${p.name}</h3>
              ${p.award ? `<p class="project__award mono">★ ${p.award}</p>` : ''}
              <p class="project__blurb">${p.blurb}</p>
              <p class="project__meta mono">
                <span class="project__year">${p.year}</span>
                <span>${p.role}</span>
              </p>
              ${metricsStrip(p.metrics)}
              <div class="project__tags">${tags}</div>
              <div class="project__links">${links}</div>
              ${details}
            </div>
            ${(() => {
              // Thumbnails link out (they read as clickable), lazy-load
              // since the Work section sits below the fold
              const media = p.video
                ? `<video src="${p.video}" muted loop playsinline preload="auto"
                     ${reducedMotion ? '' : 'autoplay'}
                     aria-label="${p.name} — project preview"></video>`
                : thumbnail(p);
              const href = p.links.live || p.links.github;
              return href
                ? `<a class="project__media" href="${href}" target="_blank" rel="noopener noreferrer" data-hover data-cursor-label="View" data-name="${p.name}" aria-label="Open ${p.name}">${media}</a>`
                : `<div class="project__media" data-name="${p.name}">${media}</div>`;
            })()}
          </div>
        </li>`;
    })
    .join('');

  // Expand/collapse the "why & what" panels (pure CSS grid-rows animation;
  // ScrollTrigger re-measures after the height settles)
  list.addEventListener('click', (e) => {
    const toggle = e.target.closest('.project__more-toggle');
    if (toggle) setProjectOpen(toggle.closest('.project'));

    const game = e.target.closest('[data-game]');
    if (game) openGame(game.dataset.game);

    const share = e.target.closest('[data-share]');
    if (share) {
      const url = new URL(location.href);
      url.search = '';
      url.hash = share.closest('.project').id;
      copyText(url.href).then((ok) => {
        toast(ok ? 'Project link copied' : url.href);
        if (ok) pipSay('copied');
      });
    }
  });

  renderWorkFilters(list);
}

/** Open (or toggle) a project's "why & what" panel. */
function setProjectOpen(row, open) {
  const more = row?.querySelector('.project__more');
  if (!more) return;
  const isOpen = more.classList.toggle('is-open', open);
  const toggle = more.querySelector('.project__more-toggle');
  toggle.setAttribute('aria-expanded', String(isOpen));
  toggle.textContent = isOpen ? 'Less −' : 'More +';
  setTimeout(() => ScrollTrigger.refresh(), 650);
}

/**
 * Filter pills above the Work list (All · AI · Web · 3D), built from each
 * project's `kind`. Hidden rows use the `hidden` attribute, so they drop
 * out of layout, the a11y tree and the WebGL distortion (zero rect).
 * The choice persists in the URL as ?work=ai so it can be shared.
 */
function renderWorkFilters(list) {
  const bar = document.querySelector('[data-work-filters]');
  if (!bar) return;
  const rows = [...list.querySelectorAll('.project')];
  const kinds = Object.keys(KIND_LABELS).filter((k) => projects.some((p) => p.kind?.includes(k)));
  const count = (k) => (k === 'all' ? projects.length : projects.filter((p) => p.kind?.includes(k)).length);

  bar.innerHTML = ['all', ...kinds]
    .map((k) => `
      <button class="filter mono" type="button" data-filter="${k}" aria-pressed="false">
        ${k === 'all' ? 'All' : KIND_LABELS[k]}<sup class="filter__count">${String(count(k)).padStart(2, '0')}</sup>
      </button>`)
    .join('');

  const status = document.querySelector('[data-work-status]');
  const apply = (kind, { animate = true } = {}) => {
    if (kind !== 'all' && !kinds.includes(kind)) kind = 'all';
    bar.querySelectorAll('.filter').forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.filter === kind))
    );
    const shown = [];
    rows.forEach((row) => {
      const match = kind === 'all' || row.dataset.kind.split(' ').includes(kind);
      row.hidden = !match;
      if (match) shown.push(row);
    });
    if (status) {
      status.textContent = kind === 'all'
        ? `${shown.length} projects`
        : `${shown.length} of ${rows.length} · ${KIND_LABELS[kind]}`;
    }
    // Renumber visible rows so the index column stays 01, 02, 03…
    shown.forEach((row, i) => {
      row.querySelector('.project__index').textContent = String(i + 1).padStart(2, '0');
    });
    // Let the 3D orbit dim cards outside the filter
    window.dispatchEvent(new CustomEvent('workfilter', { detail: { kind } }));
    if (animate && !reducedMotion) {
      gsap.fromTo(shown, { opacity: 0, y: 24 }, {
        opacity: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.06, overwrite: true
      });
    }
    ScrollTrigger.refresh();

    const url = new URL(location.href);
    if (kind === 'all') url.searchParams.delete('work');
    else url.searchParams.set('work', kind);
    history.replaceState(null, '', url);
  };

  bar.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (btn && btn.getAttribute('aria-pressed') !== 'true') apply(btn.dataset.filter);
  });
  apply(new URLSearchParams(location.search).get('work') || 'all', { animate: false });
}

/**
 * Shareable project links: #project-<slug> scrolls to that row (after
 * the preloader) and opens its details. Clears any filter hiding it.
 */
function revealProject(row, goTo) {
  if (!row) return;
  if (row.hidden) document.querySelector('[data-filter="all"]')?.click();
  goTo(row);
  setTimeout(() => setProjectOpen(row, true), 900);
}

// ---------------------------------------------------------------------
// Experience layer: hero scroll-exit, statement mouse-parallax and
// magnetic buttons. Desktop + full-motion only (guarded at call site).
// ---------------------------------------------------------------------
// `getHero` is a getter because the GL scene may arrive after this runs.
function initHeroScroll(getHero) {
  const scrollTrigger = {
    trigger: '#hero',
    start: 'top top',
    end: 'bottom top',
    scrub: true,
    onUpdate: (self) => getHero()?.setScrollProgress(self.progress)
  };
  // Statement exits slower than the scroll (classic depth trick);
  // the aside drifts faster, like a nearer layer.
  gsap.to('.hero__inner', { yPercent: 30, ease: 'none', scrollTrigger });
  gsap.to('.hero__aside', {
    yPercent: 80,
    ease: 'none',
    scrollTrigger: { ...scrollTrigger, onUpdate: undefined }
  });
}

/** Statement + aside lean gently away from the cursor. */
function createHeroParallax() {
  const statement = document.querySelector('.hero__statement');
  const aside = document.querySelector('.hero__aside');
  if (!statement) return () => {};

  const setSX = gsap.quickSetter(statement, 'x', 'px');
  const setSY = gsap.quickSetter(statement, 'y', 'px');
  const setAX = aside ? gsap.quickSetter(aside, 'x', 'px') : () => {};

  const target = { x: 0, y: 0 };
  const pos = { x: 0, y: 0 };
  window.addEventListener('pointermove', (e) => {
    target.x = (e.clientX / window.innerWidth) * 2 - 1;
    target.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  return () => {
    pos.x += (target.x - pos.x) * 0.05;
    pos.y += (target.y - pos.y) * 0.05;
    setSX(pos.x * -16);
    setSY(pos.y * -10);
    setAX(pos.x * -28);
  };
}

/** Pills gently pull toward the cursor and spring back on leave. */
function initMagnetic() {
  document
    .querySelectorAll('.btn, .nav__theme, .nav__burger, .footer__top')
    .forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - (r.left + r.width / 2);
        const y = e.clientY - (r.top + r.height / 2);
        gsap.to(el, { x: x * 0.35, y: y * 0.35, duration: 0.4, ease: 'power3.out' });
      });
      el.addEventListener('pointerleave', () => {
        gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)' });
      });
    });
}

/** Stats count up from zero the first time they scroll into view. */
function initStats() {
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = parseFloat(el.dataset.count);
    const decimals = Number(el.dataset.decimals || 0);
    const pad = Number(el.dataset.pad || 0);
    const format = (v) => {
      const s = v.toFixed(decimals);
      return pad ? s.padStart(pad, '0') : s;
    };
    const state = { v: 0 };
    el.textContent = format(0); // hidden by the reveal until it enters
    gsap.to(state, {
      v: target,
      duration: 1.6,
      ease: 'power3.out',
      onUpdate: () => (el.textContent = format(state.v)),
      scrollTrigger: { trigger: el, start: 'top 88%', once: true }
    });
  });
}

/**
 * Closing "SHREYAS" wordmark: font-size is solved so the word spans the
 * container exactly (real text, so the font's kerning is kept), then it
 * rises out of its mask when scrolled to.
 */
function initWordmark() {
  const el = document.querySelector('[data-wordmark]');
  if (!el) return;
  const fit = () => {
    el.style.fontSize = '100px';
    const measured = el.getBoundingClientRect().width;
    const available = el.parentElement.clientWidth;
    if (measured > 0) el.style.fontSize = `${Math.floor((100 * available / measured) * 99) / 100}px`;
  };
  fit();
  document.fonts?.ready.then(fit);
  onRealResize(fit);
  if (!reducedMotion) {
    gsap.from(el, {
      yPercent: 102,
      duration: 1.5,
      ease: 'power4.out',
      scrollTrigger: { trigger: el.parentElement, start: 'top 92%' }
    });
  }
}

/** 2px accent bar across the top that fills as you read. */
function initProgress() {
  const bar = document.querySelector('[data-progress]');
  if (!bar) return;
  const setScale = gsap.quickSetter(bar, 'scaleX');
  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    setScale(max > 0 ? Math.min(scrollY / max, 1) : 0);
  };
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}

/**
 * Marquee reacts to scrolling: it speeds up with scroll velocity, runs
 * in the direction you scroll, and the words lean into the motion.
 * Drives the existing CSS animation through its playbackRate (no
 * position jumps). Returns a per-frame update for the shared ticker.
 */
function createMarqueeVelocity(smoothScroll) {
  const track = document.querySelector('.marquee__track');
  if (!track?.getAnimations) return null;
  let anim = null;

  let lastY = scrollY;
  let direction = 1;
  let rate = 1;
  let skew = 0;
  return () => {
    anim ??= track.getAnimations()[0];
    if (!anim) return; // reduced motion → no CSS animation to drive
    const v = smoothScroll ? smoothScroll.lenis.velocity : scrollY - lastY;
    lastY = scrollY;
    if (Math.abs(v) > 0.5) direction = Math.sign(v);
    const targetRate = direction * (1 + Math.min(Math.abs(v) / 10, 4));
    rate += (targetRate - rate) * 0.08;
    skew += (Math.max(-8, Math.min(8, v * 0.25)) - skew) * 0.12;
    anim.playbackRate = rate;
    track.style.setProperty('--marquee-skew', `${skew.toFixed(2)}deg`);
  };
}

/** Everything the ⌘K palette can do. */
function buildCommands({ goTo, theme, smoothScroll, companion }) {
  const section = (id) => () => goTo(document.querySelector(id));
  const open = (url) => () => window.open(url, '_blank', 'noopener');
  const commands = [
    { group: 'Navigate', label: 'Work', hint: '02', keywords: ['projects', 'portfolio'], run: section('#work') },
    { group: 'Navigate', label: 'Stack', hint: '03', keywords: ['skills', 'tech', 'tools'], run: section('#stack') },
    { group: 'Navigate', label: 'Journey', hint: '04', keywords: ['experience', 'education', 'career', 'timeline'], run: section('#journey') },
    { group: 'Navigate', label: 'Freelance', hint: '05', keywords: ['services', 'hire', 'client'], run: section('#freelance') },
    { group: 'Navigate', label: 'Certifications', hint: '06', keywords: ['awards', 'hackathon', 'achievements'], run: section('#certifications') },
    { group: 'Navigate', label: 'Contact', hint: '07', keywords: ['message', 'reach', 'hire'], run: section('#contact') },
    {
      group: 'Navigate', label: 'Back to top', hint: '↑', keywords: ['home', 'hero', 'start'],
      run: () => (smoothScroll ? smoothScroll.scrollTo(0, { duration: 1.6 }) : scrollTo({ top: 0 }))
    },
    {
      group: 'Actions', label: 'Copy email address', hint: CONTACT_EMAIL, keywords: ['mail', 'contact'],
      run: async () => {
        const ok = await copyText(CONTACT_EMAIL);
        toast(ok ? 'Email copied to clipboard' : CONTACT_EMAIL);
        if (ok) pipSay('email');
      }
    },
    {
      group: 'Actions', label: 'Send a message', hint: 'form', keywords: ['contact', 'hire', 'email'],
      run: () => {
        goTo(document.querySelector('[data-contact-form]'));
        setTimeout(() => document.querySelector('[data-contact-form] input[name="name"]')?.focus({ preventScroll: true }), 1300);
      }
    },
    {
      group: 'Actions', label: 'Download CV', hint: 'PDF', keywords: ['resume', 'cv', 'pdf'],
      run: () => {
        const a = document.createElement('a');
        a.href = '/Shreyas_Resume.pdf';
        a.download = 'Shreyas_Resume.pdf';
        a.click();
      }
    },
    {
      group: 'Actions',
      label: () => (theme.current === 'dark' ? 'Switch to day view' : 'Switch to night view'),
      hint: 'theme', keywords: ['theme', 'dark', 'light', 'mode'],
      run: () => theme.toggle()
    },
    // Projects jump to their row (and open its details) — the live link
    // is one click away there; the visitor stays on the page
    ...projects.flatMap((p) => [
      {
        group: 'Projects',
        label: p.name,
        hint: 'details',
        keywords: [...p.tech, ...(p.kind ?? []), slugOf(p), p.award ? 'award' : ''],
        run: () => revealProject(document.getElementById(`project-${slugOf(p)}`), goTo)
      },
      ...(p.links.live ? [{
        group: 'Projects', label: `Open ${p.name} live`, hint: '↗',
        keywords: [slugOf(p), 'demo', 'site'], run: open(p.links.live)
      }] : []),
      ...(p.links.extra ?? []).map((l) => ({
        group: 'Projects', label: l.label, hint: '↗',
        keywords: [p.name, slugOf(p)], run: open(l.url)
      }))
    ]),
    {
      group: 'Actions',
      label: () => (companion.current?.enabled === false ? 'Wake Pip up' : 'Put Pip to bed'),
      hint: 'companion', keywords: ['pip', 'doodle', 'companion', 'buddy', 'mascot'],
      run: () => companion.current?.toggle()
    },
    {
      group: 'Play', label: 'Break the Agent', hint: 'game', keywords: ['game', 'puzzle', 'prompt injection', 'hack', 'ctf', 'play', 'password'],
      run: () => openGame('agent')
    },
    {
      group: 'Play', label: 'Least Privilege', hint: 'game', keywords: ['game', 'puzzle', 'permissions', 'security', 'aegis', 'scopes', 'play'],
      run: () => openGame('least')
    },
    {
      group: 'Play', label: 'Bridge for Pip', hint: 'game', keywords: ['game', 'puzzle', 'css', 'domain', 'flexbox', 'pip', 'play'],
      run: () => openGame('bridge')
    },
    {
      group: 'Play', label: 'Side quests', hint: 'all games', keywords: ['games', 'arcade', 'play', 'quests'],
      run: () => loadGames().then((h) => h.quests && gamesCtx.goTo?.(h.quests))
    },
    {
      group: 'Play', label: 'Achievements', hint: 'trophies', keywords: ['trophy', 'badges', 'progress', 'game'],
      run: () => loadGames().then((h) => h.openPanel())
    },
    {
      group: 'Actions', label: 'Copy link to this page', hint: 'share', keywords: ['url', 'share', 'link'],
      run: async () => {
        const ok = await copyText(location.href);
        toast(ok ? 'Link copied' : location.href);
        if (ok) pipSay('copied');
      }
    },
    { group: 'Elsewhere', label: 'GitHub', hint: '↗', keywords: ['code', 'repos'], run: open('https://github.com/shreyascode11') },
    { group: 'Elsewhere', label: 'LinkedIn', hint: '↗', keywords: ['profile', 'connect'], run: open('https://www.linkedin.com/in/shreyas1102/') },
    { group: 'Elsewhere', label: 'Instagram', hint: '↗', keywords: ['social'], run: open('https://www.instagram.com/_shreyassrivas_/') },
    { group: 'Elsewhere', label: 'View this site’s source', hint: '↗', keywords: ['code', 'repo', 'github'], run: open('https://github.com/shreyascode11/shreyas-portfolio') }
  ];
  return commands;
}

// Console easter egg — developers always look.
function signConsole() {
  try {
    console.log(
      '%cS.%c\n\nNice to see a fellow dev in here.\n' +
        'Hand-written Three.js + GLSL, no frameworks — the code is at\n' +
        'https://github.com/shreyascode11/shreyas-portfolio\n\n' +
        'Every project has its own link, e.g. /#project-srm-redesign\n\n' +
        'Say hi: shreoriginal@gmail.com',
      'font: 700 64px "Space Grotesk", sans-serif; color: #ff4b00;',
      'font: 12px monospace; color: #8a8a82;'
    );
  } catch { /* consoles can be weird; never break the site over a gag */ }
}

// ---------------------------------------------------------------------
// Contact form → a Google Apps Script web app (free, nothing to host or
// keep awake). The script — contact-backend/Code.gs — logs each message
// to a Google Sheet, emails it to me (reply-to = the sender) and sends
// the sender a thank-you. Set CONTACT_ENDPOINT to the deployment's
// /exec URL (see contact-backend/README.md); until then the form offers
// the Gmail / email-app / copy options directly.
//
// The body goes as text/plain, a "simple" CORS request, so there's no
// preflight (Apps Script can't answer one); its redirect to
// script.googleusercontent.com carries the JSON reply back.
// ---------------------------------------------------------------------
const CONTACT_ENDPOINT = '';
const CONTACT_EMAIL = 'shreoriginal@gmail.com';

/** One POST with its own timeout; rejects unless the script says ok. */
async function postContact(data, timeoutMs) {
  if (!CONTACT_ENDPOINT) {
    throw Object.assign(new Error('Contact endpoint not configured'), { name: 'NotConfigured' });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(CONTACT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...data, page: location.origin }),
      signal: controller.signal
    });
    const reply = await res.json().catch(() => ({}));
    if (!res.ok || reply.ok !== true) throw new Error(reply.error || `HTTP ${res.status}`);
  } finally {
    clearTimeout(timer);
  }
}

function draftFor({ name = '', email = '', message = '' }) {
  return {
    subject: `Portfolio message${name ? ` from ${name}` : ''}`,
    body: `${message}\n\n— ${name}${email ? ` (${email})` : ''}`
  };
}
function mailtoFor(data) {
  const { subject, body } = draftFor(data);
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
// Works for anyone without a desktop mail app set up (a bare mailto:
// link silently does nothing for them)
function gmailFor(data) {
  const { subject, body } = draftFor(data);
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(CONTACT_EMAIL)}` +
    `&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// What the visitor typed survives a reload or a failed send (cleared
// once a message goes through). Per-browser only.
const DRAFT_KEY = 'contact-draft';
const draftStore = {
  get() { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch { return null; } },
  set(v) { try { localStorage.setItem(DRAFT_KEY, JSON.stringify(v)); } catch { /* private mode */ } },
  clear() { try { localStorage.removeItem(DRAFT_KEY); } catch { /* private mode */ } }
};

function initContactForm() {
  const form = document.querySelector('[data-contact-form]');
  if (!form) return;
  const status = form.querySelector('[data-form-status]');
  const button = form.querySelector('button[type="submit"]');
  const fallback = form.querySelector('[data-form-fallback]');
  const setStatus = (text, kind = '') => {
    status.className = `cform__status mono${kind ? ` is-${kind}` : ''}`;
    status.textContent = text;
  };
  // Built here rather than shipped in the HTML: it only appears when a
  // send is slow or fails, so it needn't cost first-load bytes
  fallback.innerHTML = `
    <p class="cform__fallback-note mono">Send it another way — everything you typed comes along:</p>
    <div class="cform__fallback-actions">
      <a class="btn" data-fallback-gmail href="https://mail.google.com/" target="_blank" rel="noopener noreferrer">Open in Gmail ↗</a>
      <a class="btn" data-fallback-mailto href="mailto:${CONTACT_EMAIL}">Email app ↗</a>
      <button class="btn" type="button" data-fallback-copy>Copy message</button>
    </div>`;
  const gmail = fallback.querySelector('[data-fallback-gmail]');
  let lastData = null;
  const showFallback = (data, primary = false) => {
    lastData = data;
    gmail.href = gmailFor(data);
    fallback.querySelector('[data-fallback-mailto]').href = mailtoFor(data);
    fallback.hidden = false;
    gmail.classList.toggle('btn--fill', primary);
  };
  fallback.querySelector('[data-fallback-copy]').addEventListener('click', async () => {
    if (!lastData) return;
    const { subject, body } = draftFor(lastData);
    const ok = await copyText(`To: ${CONTACT_EMAIL}\nSubject: ${subject}\n\n${body}`);
    toast(ok ? 'Message copied — paste it into any email' : CONTACT_EMAIL);
  });

  // Restore an unsent draft; keep saving as they type
  const fields = ['name', 'email', 'message'].map((n) => form.elements[n]).filter(Boolean);
  const saved = draftStore.get();
  if (saved) fields.forEach((f) => { if (!f.value && saved[f.name]) f.value = saved[f.name]; });
  form.addEventListener('input', () => {
    draftStore.set(Object.fromEntries(fields.map((f) => [f.name, f.value])));
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;

    const data = Object.fromEntries(new FormData(form).entries());

    // Honeypot filled → it's a bot; pretend everything went fine
    if (data.website) {
      form.reset();
      return;
    }

    button.disabled = true;
    fallback.hidden = true;
    setStatus('Sending…');
    const fallbackHint = setTimeout(() => showFallback(data), 9000);
    const slowHint = setTimeout(() => setStatus('Still sending…'), 5000);

    try {
      try {
        await postContact(data, 25000);
      } catch (err) {
        // one quick retry for a dropped connection; never after a timeout
        // (that request may have gone through) or with no endpoint set
        if (err.name === 'NotConfigured' || err.name === 'AbortError') throw err;
        await new Promise((r) => setTimeout(r, 1500));
        await postContact(data, 25000);
      }
      setStatus('Message sent — I’ll reply soon.', 'ok');
      pipSay('sent');
      fallback.hidden = true;
      form.reset();
      draftStore.clear();
    } catch (err) {
      if (err.name === 'NotConfigured') {
        setStatus('Pick how you’d like to send it — everything you typed comes along.', 'warn');
      } else {
        console.error('Contact form failed:', err);
        setStatus('Couldn’t send just now — your message is safe. One click below sends it.', 'warn');
        pipSay('failed');
      }
      showFallback(data, true);
    } finally {
      clearTimeout(fallbackHint);
      clearTimeout(slowHint);
      button.disabled = false;
    }
  });
}

/** "Start a project" CTAs: drop into the on-site form with a head start. */
const PREFILL = {
  website: 'Hi Shreyas — I’d like to build a website. Here’s what I have in mind: ',
  ai: 'Hi Shreyas — I’m exploring an AI feature or agent for my product. The idea: '
};
function initPrefillCTAs(goTo) {
  const form = document.querySelector('[data-contact-form]');
  const message = form?.querySelector('textarea[name="message"]');
  const name = form?.querySelector('input[name="name"]');
  if (!message) return;
  document.querySelectorAll('[data-prefill]').forEach((cta) => {
    cta.addEventListener('click', (e) => {
      e.preventDefault();
      // Don't clobber something the visitor already wrote
      const isTemplate = !message.value.trim() || Object.values(PREFILL).includes(message.value);
      if (isTemplate) message.value = PREFILL[cta.dataset.prefill] ?? '';
      goTo(form);
      setTimeout(() => (name.value ? message : name).focus({ preventScroll: true }), 1300);
    });
  });
}

// ---------------------------------------------------------------------
// Render the Stack section. Chips render immediately (name + an empty
// icon slot) so reveals and layout are stable; the ~15 KB of brand
// icon paths load in their own chunk and fade in when they arrive.
// ---------------------------------------------------------------------
function renderStack() {
  const list = document.querySelector('[data-stack-list]');
  if (!list) return;
  list.innerHTML = stack
    .map((pillar, i) => `
      <li class="pillar" data-reveal>
        <span class="pillar__index mono">${String(i + 1).padStart(2, '0')}</span>
        <div class="pillar__head">
          <h3 class="pillar__title">${pillar.title}</h3>
          <p class="pillar__note mono">${pillar.note} · ${pillar.items.length}</p>
        </div>
        <ul class="pillar__items">
          ${pillar.items.map((item) => `
            <li class="chip">
              <span class="chip__icon" ${item.icon ? `data-icon="${item.icon}"` : ''} aria-hidden="true">${
                item.mono ? `<span class="chip__mono">${item.mono}</span>` : ''
              }</span>
              <span class="chip__name">${item.name}</span>
            </li>`).join('')}
        </ul>
      </li>`)
    .join('');

  // Brand icons aren't needed until the section is close — fetch them
  // then (or when the browser is idle) rather than during first load.
  whenNear(list, '100% 0px')
    .then(() => import('./data/icons.js'))
    .then(({ icons }) => {
      list.querySelectorAll('[data-icon]').forEach((slot) => {
        const d = icons[slot.dataset.icon];
        if (!d) return;
        slot.innerHTML = `<svg viewBox="0 0 24 24" focusable="false"><path d="${d}"/></svg>`;
        slot.classList.add('is-loaded');
      });
    })
    .catch(() => { /* names alone still read fine */ });
}

// ---------------------------------------------------------------------
// Render Journey (experience + education) and Certifications from data.
// ---------------------------------------------------------------------
function renderProfile() {
  // Monogram badge for an organisation: `mark` from the data, else its
  // initials (first letters of the first two capitalised words)
  const MARKS = { 'SRM Insider Community': 'SI', 'InAmigos Foundation (IAF)': 'IAF' };
  const markOf = (item) => item.mark ?? MARKS[item.org ?? item.school] ??
    (item.org ?? item.school ?? '').split(/\s+/).filter((w) => /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0]).join('');
  const badge = (mark) => `<span class="timeline__badge mono" aria-hidden="true">${mark}</span>`;

  const timelineItem = (item) => `
    <li class="timeline__item">
      <div class="timeline__head">
        ${badge(markOf(item))}
        <div>
          <h4 class="timeline__role">${item.role ?? item.degree}</h4>
          <span class="timeline__org mono">${item.org ?? item.school}</span>
          <span class="timeline__period mono">${item.period}</span>
        </div>
      </div>
      <p class="timeline__desc">${item.desc}</p>
    </li>`;

  // Several roles at one org render as a single entry with a nested
  // role track (LinkedIn-style), so a promotion reads as a progression.
  // Groups keep the order of each org's most recent role.
  const groups = [];
  const byOrg = new Map();
  experience.forEach((item) => {
    if (!byOrg.has(item.org)) {
      const group = { org: item.org, roles: [] };
      byOrg.set(item.org, group);
      groups.push(group);
    }
    byOrg.get(item.org).roles.push(item);
  });

  const groupItem = ({ org, roles }) => {
    if (roles.length === 1) return timelineItem(roles[0]);
    const [from] = roles[roles.length - 1].period.split('—');
    const to = roles[0].period.split('—')[1] ?? '';
    return `
      <li class="timeline__item timeline__item--group">
        <div class="timeline__head">
          ${badge(markOf(roles[0]))}
          <div>
            <h4 class="timeline__role">${org}</h4>
            <span class="timeline__period mono">${from.trim()} — ${to.trim()} · ${roles.length} roles</span>
          </div>
        </div>
        <ol class="timeline__roles">
          ${roles.map((r) => `
            <li class="timeline__step${/present$/i.test(r.period.trim()) ? ' is-current' : ''}">
              <span class="timeline__step-role">${r.role}</span>
              <span class="timeline__period mono">${r.period}</span>
              <p class="timeline__desc">${r.desc}</p>
            </li>`).join('')}
        </ol>
      </li>`;
  };

  document.querySelector('[data-experience-list]').innerHTML =
    groups.map(groupItem).join('');
  document.querySelector('[data-education-list]').innerHTML =
    education.map(timelineItem).join('');

  document.querySelector('[data-languages-list]').innerHTML = languages
    .map(
      (l) => `
      <li class="lang">
        <span class="lang__name">${l.name}</span>
        <span class="lang__level mono">${l.level}</span>
      </li>`
    )
    .join('');

  // Cards with a `url` are links that open the certificate itself
  document.querySelector('[data-certs-list]').innerHTML = certifications
    .map((c) => {
      const inner = `
        <span class="cert__issuer mono">${c.issuer}</span>
        <h3 class="cert__name">${c.name}</h3>
        <span class="cert__period mono">${c.period}</span>
        <p class="cert__desc">${c.desc}</p>
        ${c.url ? '<span class="cert__view mono">View certificate ↗</span>' : ''}`;
      return c.url
        ? `<li data-reveal><a class="cert" href="${c.url}" target="_blank" rel="noopener noreferrer" data-cursor-label="Open" aria-label="View certificate: ${c.name}">${inner}</a></li>`
        : `<li class="cert" data-reveal>${inner}</li>`;
    })
    .join('');
}

// If a placeholder image 404s and WebGL isn't handling thumbnails,
// swap the broken <img> for a generated gradient so nothing looks broken.
async function installImageFallbacks() {
  const { makePlaceholder, setPlaceholderSrc } = await import('./gl/placeholder.js');
  const failed = new Set();
  const nameOf = (img) => img.closest('.project__media')?.dataset.name || '';
  const swap = (img, i) => {
    failed.add(i);
    const theme = document.documentElement.dataset.theme || 'light';
    setPlaceholderSrc(img, makePlaceholder(i, theme, nameOf(img)).toDataURL('image/jpeg', 0.85));
  };

  const imgs = document.querySelectorAll('.project__media img');
  imgs.forEach((img, i) => {
    img.addEventListener('error', () => swap(img, i), { once: true });
    // Already failed before the listener attached
    if (img.complete && img.naturalWidth === 0) swap(img, i);
  });

  // Keep synthetic placeholders in sync with the day/night toggle
  window.addEventListener('themechange', (e) => {
    imgs.forEach((img, i) => {
      if (failed.has(i)) {
        img.src = makePlaceholder(i, e.detail.theme, nameOf(img)).toDataURL('image/jpeg', 0.85);
      }
    });
  });
}

// ---------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------
// Live local time in the footer — a small "I'm a real person in a real
// place" touch. Updates every 30s; IST regardless of the visitor's zone.
function startLocalClock() {
  const el = document.querySelector('[data-local-time]');
  if (!el) return;
  const fmt = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata'
  });
  const tick = () => {
    el.textContent = `Chennai, IN — ${fmt.format(new Date())} IST`;
  };
  tick();
  setInterval(tick, 30_000);
}

async function boot() {
  mountTrophy();
  renderProjects();
  renderStack();
  renderProfile();
  // Below-the-fold extras load as their sections approach (or when the
  // browser is idle), keeping startup free of their work
  const nowEl = document.querySelector('[data-now]');
  if (nowEl) {
    whenNear(nowEl, '150% 0px')
      .then(() => import('./modules/Now.js'))
      .then(({ renderNow }) => renderNow(nowEl, now))
      .catch(() => {});
  }
  const journey = document.querySelector('#journey');
  if (journey) {
    whenNear(journey, '200% 0px').then(() => import('./styles/journey.css')).catch(() => {});
  }
  const note = document.querySelector('.contact__note');
  if (note) {
    whenNear(note, '150% 0px')
      .then(() => import('./modules/PingChip.js'))
      .then(({ mountPingChip }) => mountPingChip(note, CONTACT_EMAIL, (kind) => pipSay(kind)))
      .catch(() => {});
  }
  initContactForm();
  startLocalClock();

  let hero = null;
  let distortion = null;
  let orbit = null;
  let holo = null;
  const companion = { current: null };
  let curtainUp = false; // preloader has exited

  // Day/night toggle — applied before GL init so textures pick the
  // right palette; later switches propagate via the themechange event.
  const theme = new Theme();
  window.addEventListener('themechange', (e) => {
    hero?.setTheme(e.detail.theme);
    distortion?.setTheme(e.detail.theme);
  });

  // WebGL (three.js ~175 KB gz + shader compiles) starts only after first
  // paint, so it never competes with the fonts and main chunk. The
  // preloader covers the gap.
  // A GL failure must never strand the preloader — fall back gracefully.
  const glReady = afterFirstPaint()
    .then(initGL)
    .then(
      (gl) => {
        hero = gl.hero;
        distortion = gl.distortion;
        // Slow network: the curtain already lifted without it, so the
        // blob plays its entrance on arrival instead.
        if (curtainUp) hero?.intro();
      },
      (err) => {
        console.error('WebGL init failed, using fallbacks:', err);
        document.querySelector('[data-hero-gl]').classList.add('is-fallback');
        installImageFallbacks();
      }
    );
  // The preloader waits for the fonts, and waits for WebGL only up to
  // GL_WAIT_MS after boot. On a typical connection the blob still rises
  // with the curtain; a slow three.js download never holds the page back.
  const readyPromise = Promise.all([
    fontsReady,
    Promise.race([glReady, wait(GL_WAIT_MS)])
  ]);

  // Reveals are constructed on preloader exit so hero elements animate
  // in as the curtain lifts (their triggers are already in view).
  const preloader = new Preloader({
    readyPromise,
    fontsReady,
    reducedMotion,
    onExit: () => {
      curtainUp = true;
      hero?.intro();
      // Pip arrives once the reveal has settled and the browser is idle
      const whenIdle = (cb) => ('requestIdleCallback' in window ? requestIdleCallback(cb, { timeout: 3000 }) : setTimeout(cb, 1500));
      setTimeout(() => whenIdle(() => loadGames().catch(() => {})), 600);
      setTimeout(() => whenIdle(() => setupCompanion()
        .then((c) => (companion.current = c))
        .catch((err) => console.error('Companion failed:', err))), 1200);
      if (!reducedMotion) {
        new Reveal();
        initStats();
        // Scrub-linked scroll animation adds real per-tick cost — worth it
        // on a trackpad/mouse, but a common source of scroll jank on
        // phones, so touch gets a plain (still smooth) exit instead.
        if (!isTouch) {
          initHeroScroll(() => hero);
          initMagnetic();
        }
      }
    }
  });

  const preloaderDone = preloader.start();

  // Smooth scroll everywhere except reduced motion (native scroll there)
  // Smooth (Lenis) scrolling for wheels and trackpads only: on touch it
  // adds nothing over native momentum scrolling and can fight it
  const smoothScroll = reducedMotion || isTouch ? null : new SmoothScroll();
  const transition = new PageTransition(smoothScroll);
  const nav = new Nav(transition, smoothScroll, reducedMotion);
  new Menu(smoothScroll);
  const goTo = (el) => el && nav.goTo(el);
  gamesCtx = { goTo, smoothScroll };

  // Phones: a bottom navigation pill, loaded only where it's used
  const narrow = window.matchMedia('(max-width: 760px)');
  let dockLoaded = false;
  const loadDock = () => {
    if (dockLoaded || !narrow.matches) return;
    dockLoaded = true;
    // only needed once the visitor scrolls past the hero: wait for idle
    afterFirstPaint()
      .then(() => new Promise((r) => ('requestIdleCallback' in window ? requestIdleCallback(r, { timeout: 2500 }) : setTimeout(r, 1200))))
      .then(() => import('./modules/Dock.js'))
      .then(({ Dock }) => new Dock({ goTo, reducedMotion }))
      .catch((err) => console.error('Dock failed:', err));
  };
  loadDock();
  narrow.addEventListener?.('change', loadDock);

  // ⌘K palette — pauses page scroll while open
  new CommandPalette({
    commands: buildCommands({ goTo, theme, smoothScroll, companion }),
    onOpen: () => { smoothScroll?.stop(); achieve('shortcut'); },
    onClose: () => smoothScroll?.start()
  });
  initPrefillCTAs(goTo);
  initProjectCountStat();
  setupOrbit(goTo, (o) => (orbit = o));
  setupHologram((h) => (holo = h));
  initProgress();
  initWordmark();

  const cursor = !isTouch && !reducedMotion ? new Cursor() : null;
  const heroParallax =
    !isTouch && !reducedMotion ? createHeroParallax() : null;
  // Hover-driven / per-frame flourishes stay off touch devices, in line
  // with the rest of the motion layer (mobile scroll stays cheap)
  const marqueeVelocity =
    !isTouch && !reducedMotion ? createMarqueeVelocity(smoothScroll) : null;
  if (!isTouch) initScramble();
  signConsole();

  // Only render GL scenes while their sections are (nearly) on screen —
  // no reason to burn GPU at the footer. Marquee pauses offscreen too.
  const visible = { hero: true, work: true, marquee: true, orbit: false, holo: false };
  const watch = (selector, onChange) => {
    const el = document.querySelector(selector);
    if (!el) return;
    new IntersectionObserver(
      (entries) => onChange(entries[0].isIntersecting),
      { rootMargin: '200px' }
    ).observe(el);
  };
  watch('#hero', (v) => (visible.hero = v));
  watch('#work', (v) => (visible.work = v));
  watch('[data-orbit-stage]', (v) => (visible.orbit = v));
  watch('[data-holo]', (v) => (visible.holo = v));
  watch('.marquee', (v) => {
    visible.marquee = v;
    document.querySelector('.marquee__track')?.classList.toggle('is-paused', !v);
  });

  // ------ single shared render loop ------
  gsap.ticker.add((time) => {
    if (visible.hero) {
      // Nothing to draw behind the opaque preloader; shaders were
      // already compiled in initGL, so the first real frame is cheap.
      if (curtainUp) hero?.update(time);
      heroParallax?.();
    }
    if (visible.marquee) marqueeVelocity?.();
    if (visible.work) distortion?.update(time);
    if (visible.orbit) orbit?.update(time);
    if (visible.holo && !reducedMotion) holo?.update(time);
    companion.current?.update(time);
    cursor?.update();
  });

  onRealResize(() => {
    hero?.resize();
    distortion?.resize();
    orbit?.resize();
    ScrollTrigger.refresh();
  });

  await preloaderDone;

  // Reduced motion: make sure nothing is left hidden by animation plumbing
  if (reducedMotion) {
    gsap.set('[data-reveal], [data-split], [data-split-lines], .project', {
      clearProps: 'all'
    });
  }

  // Deep link to a project (#project-<slug>): the browser's own jump
  // happened under the preloader, so glide there now and open it
  const deepLink = location.hash.startsWith('#project-') && document.getElementById(location.hash.slice(1));
  if (deepLink) revealProject(deepLink, goTo);
  // Shared game results link to #quests, which the games hub builds
  if (location.hash === '#quests') loadGames().then((h) => h.quests && goTo(h.quests)).catch(() => {});
}

// ---------------------------------------------------------------------
// 3D work orbit. Space is reserved at boot (no layout shift); three.js
// is already loaded for the hero, so only the small module + textures
// are fetched once the Work section is near. The HUD caption is filled
// from data straight away.
// ---------------------------------------------------------------------
function setupOrbit(goTo, onReady) {
  const root = document.querySelector('[data-orbit]');
  if (!root || !useHeroGL) return;
  root.hidden = false;

  const $ = (s) => root.querySelector(s);
  const caption = $('.orbit__caption');
  const open = $('[data-orbit-open]');
  let current = -1;
  let orbit = null;

  const setCaption = (i) => {
    if (i === current) return;
    current = i;
    const p = projects[i];
    caption.classList.add('is-swapping');
    $('[data-orbit-count]').textContent =
      `${String(i + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}`;
    open.href = `#project-${slugOf(p)}`;
    open.setAttribute('aria-label', `View project: ${p.name}`);
    setTimeout(() => {
      $('[data-orbit-title]').textContent = p.name;
      $('[data-orbit-meta]').textContent = [p.year, ...(p.kind ?? []).map((k) => KIND_LABELS[k]), p.award ? '★ Award' : '']
        .filter(Boolean).join(' · ');
      caption.classList.remove('is-swapping');
    }, $('[data-orbit-title]').textContent ? 180 : 0); // fade only when swapping
  };
  setCaption(0);
  if (isTouch) $('.orbit__hint').textContent = 'Swipe to spin · tap the front screen';

  const openProject = (i) => revealProject(document.getElementById(`project-${slugOf(projects[i])}`), goTo);
  open.addEventListener('click', (e) => {
    e.preventDefault();
    openProject(current);
  });
  $('[data-orbit-prev]').addEventListener('click', () => { orbit?.next(-1); achieve('spin'); });
  $('[data-orbit-next]').addEventListener('click', () => { orbit?.next(1); achieve('spin'); });
  $('[data-orbit-stage]').addEventListener('pointerdown', () => achieve('spin'));
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') orbit?.next(-1);
    if (e.key === 'ArrowRight') orbit?.next(1);
  });

  // No idle fallback: a WebGL context + textures cost real main-thread
  // time, so only pay it when the visitor actually heads for the work
  whenNear(root, '60% 0px', { idleFallback: false })
    .then(() => import('./gl/WorkOrbit.js'))
    .then(({ WorkOrbit }) => {
      orbit = new WorkOrbit($('[data-orbit-stage]'), projects, {
        onChange: setCaption,
        onOpen: openProject
      }, isTouch ? 'low' : 'high');
      orbit.setFilter(document.querySelector('.filter[aria-pressed="true"]')?.dataset.filter || 'all');
      window.addEventListener('workfilter', (e) => orbit.setFilter(e.detail.kind));
      window.addEventListener('themechange', () => orbit.setTheme());
      onReady(orbit);
    })
    .catch((err) => {
      console.error('Work orbit failed, hiding it:', err);
      root.hidden = true;
      ScrollTrigger.refresh();
    });
}

// ---------------------------------------------------------------------
// Holographic AI in the About section's left column (wide screens
// only — that's where the empty space is). Loads as About approaches.
// ---------------------------------------------------------------------
// Layout for the hologram column. Injected from here (this runs while
// the intro still covers the page) rather than inlined in the HTML: it
// only matters on wide screens, and the inline styles are kept small
// enough that the whole document arrives in the first round trip.
const HOLO_LAYOUT_CSS = `.about__layout{display:block;} .holo{display:none;} @media (min-width:1100px){.about__layout{display:grid;grid-template-columns:minmax(0, 1fr) minmax(0, 62rem);gap:clamp(2rem, 4vw, 5rem);align-items:start;} .about__layout .about__grid{margin-left:0;} .holo{display:block;position:sticky;top:12vh;max-width:30rem;width:100%;margin-inline:auto;aspect-ratio:4 / 5;}}`;

function setupHologram(onReady) {
  const root = document.querySelector('[data-holo]');
  if (!root) return;
  document.head.insertAdjacentHTML('beforeend', `<style>${HOLO_LAYOUT_CSS}</style>`);
  const wide = window.matchMedia('(min-width: 1100px)');
  let started = false;
  const start = () => {
    if (started || !wide.matches) return;
    started = true;
    whenNear(root, '50% 0px', { idleFallback: false })
      .then(() => import('./gl/Hologram.js'))
      .then(({ Hologram }) => onReady(new Hologram(root, { isTouch, reducedMotion })))
      .catch((err) => console.error('Hologram failed:', err));
  };
  start();
  wide.addEventListener?.('change', start); // window widened later
}

// ---------------------------------------------------------------------
// Pip, the doodle companion. Loaded after the preloader; comments once
// on each section / project as it scrolls into the middle of the view.
// ---------------------------------------------------------------------
async function setupCompanion() {
  const { Companion } = await import('./modules/Companion.js');
  const at = (sel) => document.querySelector(sel);
  // A line for each section and project as it reaches mid-screen
  // (once each, spaced out by Companion)
  const projectLines = {
    'srm-redesign': 'This one has a whole campus you can walk around!',
    aegis: '1st place out of 806. No big deal.',
    domain: 'A game where CSS bugs are actual holes. Mind the gap!',
    ecoscan: 'AI checks every cleanup photo. No faking it.',
    'insider-agent': 'It only answers from the real manuals. No making stuff up.',
    'the-last-ceo': 'Best Project award on this one ★'
  };
  const spots = [
    [at('#about'), 'That’s him. He builds AI that actually ships.'],
    [at('.stats'), '9.4 CGPA. I’m a doodle and even I’m impressed.'],
    [at('[data-orbit]:not([hidden])') ?? at('.work__bar'), isTouch ? 'Psst — swipe the ring. Go on.' : 'Psst — drag the ring. Go on.'],
    [at('.work__bar'), 'Filter by AI, Web or 3D up here.'],
    ...projects.map((p) => [
      document.getElementById(`project-${slugOf(p)}`),
      projectLines[slugOf(p)] ?? (p.award ? `★ ${p.award.split(' — ')[0]}!` : `${p.name} — open “More +” for the story.`)
    ]),
    [at('#stack'), 'So. Many. Logos.'],
    [at('#journey'), 'Member to Web Dev Lead in four months!'],
    [at('#freelance'), 'He’s taking on projects — just saying.'],
    [at('#certifications'), 'Shiny things ✨'],
    [at('#contact'), 'Say hi! He replies, I’ve seen it.']
  ]
    .filter(([el]) => el)
    .map(([el, text]) => ({ el, text }));

  const menuToggle = document.querySelector('[data-pip-toggle]');
  const syncMenu = (on) => {
    if (!menuToggle) return;
    menuToggle.hidden = false;
    menuToggle.textContent = on ? 'Put Pip to bed' : 'Wake Pip up';
  };

  const pip = new Companion({
    isTouch,
    reducedMotion,
    spots,
    onToggle: (on) => {
      syncMenu(on);
      toast(on ? 'Pip is up' : `Pip’s asleep. ${isTouch ? 'Tap' : 'Click'} the bed to wake.`);
    },
    greeting: 'Hi! I’m Pip. I’ll tag along.',
    welcomeBack: 'Welcome back! I kept your spot warm.',
    idleLines: [
      'Take your time. I’m not going anywhere.',
      'Fun fact: the blob up top is pure shader math.',
      isTouch ? 'The menu has his CV, by the way.' : 'Tip: ⌘K jumps anywhere on the page.',
      'Every project has its own link. Fancy, right?',
      'Try the ☀ button. I look good in both.',
      'I was drawn in one stroke. Mostly.',
      'Psst… the contact form actually works.',
      'Reading carefully? I like that.'
    ],
    pokeLines: [
      'Hi! I’m Pip, a doodle.',
      isTouch ? 'The menu has his CV, by the way.' : 'Press ⌘K — it knows every shortcut.',
      'Try the ☀ button. I look good in both.',
      'The blob up top is pure shader math.',
      'Boop.',
      'I was drawn in one stroke. Mostly.',
      'Every project has its own link. Fancy.'
    ]
  });
  syncMenu(pip.enabled);
  menuToggle?.addEventListener('click', () => pip.toggle());

  // Reactions to what the visitor does
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const reactions = {
    copied: ['Copied! Share it around.', 'Link’s on your clipboard ✓'],
    email: ['Email copied. Go on, say hi!'],
    sent: ['Sent! He’ll get back to you soon.', 'Message delivered ✉'],
    failed: ['Hmm, that didn’t go through. The Gmail button always works!'],
    filter: { all: 'Everything, all at once.', ai: 'AI only? Good taste.', web: 'The web stuff. Classic.', '3d': '3D! My kind of thing.' },
    orbit: ['Wheee! Spin it again.', 'Round and round it goes.'],
    trophy: ['Ooh, shiny! Another trophy.', 'Achievement unlocked! I’m keeping count.', 'Look at you, collecting things.'],
    'trophy-all': ['ALL of them?! You found everything. I’m impressed.']
  };
  window.addEventListener('pip', (e) => {
    const line = reactions[e.detail.kind];
    if (line) pip.react(Array.isArray(line) ? pick(line) : line);
  });
  window.addEventListener('themechange', (e) =>
    pip.react(e.detail.theme === 'dark' ? 'Ooh, night mode.' : 'Lights on! Nice.'));
  window.addEventListener('workfilter', (e) => pip.react(reactions.filter[e.detail.kind]));
  let spun = 0;
  document.querySelector('[data-orbit-stage]')?.addEventListener('pointerdown', () => {
    if (spun++ % 3 === 0) setTimeout(() => pip.react(pick(reactions.orbit)), 700);
  });
  // The side quests are built by the games hub, which may arrive after Pip
  const questSpot = (el) => el && pip.watchSpots([{ el, text: 'Psst — three little games down here. I’m the star of one.' }]);
  const quests = document.getElementById('quests');
  if (quests) questSpot(quests);
  else window.addEventListener('quests:ready', (e) => questSpot(e.detail?.el), { once: true });
  return pip;
}

/** "Projects shipped" stat follows the data, so it never goes stale. */
function initProjectCountStat() {
  const el = document.querySelector('[data-project-count]');
  if (!el) return;
  el.dataset.count = String(projects.length);
  if (reducedMotion) el.textContent = String(projects.length).padStart(2, '0');
}

/**
 * Lazily import and init the heavy WebGL pieces (kept out of the main
 * chunk and started after first paint — see boot()). Falls back to a
 * static gradient hero when GL is off.
 */
async function initGL() {
  const heroContainer = document.querySelector('[data-hero-gl]');
  const distortionCanvas = document.querySelector('[data-distortion-canvas]');

  if (!useHeroGL) {
    heroContainer.classList.add('is-fallback');
    installImageFallbacks();
    return { hero: null, distortion: null };
  }

  const [{ Hero }, distortionModule] = await Promise.all([
    import('./gl/Hero.js'),
    useDistortion ? import('./gl/ImageDistortion.js') : null
  ]);

  const hero = new Hero(heroContainer, isTouch ? 'low' : 'high');
  // Theme was applied before GL init — sync the blob's palette to it
  hero.setTheme(document.documentElement.dataset.theme || 'light');
  // Compile shaders now, behind the preloader, so the first visible
  // frame doesn't hitch
  await hero.compile();

  if (!useDistortion) {
    // Plain <img> thumbnails on touch — still need placeholder fallbacks.
    installImageFallbacks();
    return { hero, distortion: null };
  }

  // Thumbnails sit below the fold, so nothing waits on their textures.
  // Each <img> stays visible until its texture is ready (see ImageDistortion).
  const distortion = new distortionModule.ImageDistortion(
    distortionCanvas,
    document.querySelectorAll('.project__media')
  );

  return { hero, distortion };
}

boot();
