// =====================================================================
// Games hub — achievements, the trophy counter and the puzzle banner.
//
// Ten badges unlock as visitors explore the site. Most are detected by
// listening to things the site already does (theme switches, filter
// clicks, Pip's events, the footer coming into view); a few are passed
// in by main.js through `unlock(id)` (early ones arrive via `queue`).
// Progress lives in localStorage. The trophy button itself is created
// by main.js at boot (so the nav never shifts); this module wires it.
// =====================================================================
import './games.css';
import { icon } from './icons.js';

export const BADGES = [
  { id: 'tourist', name: 'Tourist', how: 'Scroll all the way to the footer.' },
  { id: 'shortcut', name: 'Shortcut finder', how: 'Open the ⌘K command menu, or the menu on a phone.' },
  { id: 'night', name: 'Night shift', how: 'Switch between day and night view.' },
  { id: 'boop', name: 'Boop', how: 'Poke Pip, the doodle.' },
  { id: 'bedtime', name: 'Bedtime', how: 'Put Pip to bed.' },
  { id: 'spin', name: 'Spin cycle', how: 'Spin the 3D ring of projects.' },
  { id: 'picky', name: 'Picky', how: 'Filter the projects by AI, Web or 3D.' },
  { id: 'deep', name: 'Deep dive', how: 'Open a project’s “More” details.' },
  { id: 'penpal', name: 'Pen pal', how: 'Copy my email address.' },
  { id: 'breaker', name: 'Agent breaker', how: 'Beat all five levels of Break the Agent.' }
];
const KEY = 'achievements';

export const readUnlocked = () => {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return new Set(); }
};

export class GamesHub {
  /**
   * @param {Object} o
   * @param {string[]} [o.queue]                    unlocks that happened before load
   * @param {(text: string) => void} o.toast
   * @param {(kind: string) => void} [o.pipSay]
   * @param {() => void} o.openAgent                 open the puzzle
   * @param {() => void} [o.onOpen]                  dialog opened (pause scroll)
   * @param {() => void} [o.onClose]
   */
  constructor({ queue = [], toast, pipSay, openAgent, onOpen, onClose }) {
    Object.assign(this, { toast, pipSay, openAgent, onOpen, onClose });
    this.unlocked = readUnlocked();
    this.trigger = document.querySelector('[data-ach-open]'); // clicks handled in main.js
    this.buildPanel();
    this.buildBanner();
    this.listen();
    this.updateCount();
    queue.forEach((id) => this.unlock(id));
  }

  // ---- state ---------------------------------------------------------
  save() {
    try { localStorage.setItem(KEY, JSON.stringify([...this.unlocked])); } catch { /* private mode */ }
  }

  unlock(id) {
    const badge = BADGES.find((b) => b.id === id);
    if (!badge || this.unlocked.has(id)) return;
    this.unlocked.add(id);
    this.save();
    this.updateCount(true);
    this.renderList();
    const n = this.unlocked.size;
    this.announce(n === BADGES.length
      ? `All ${BADGES.length} found — open the trophy for your reward`
      : `Achievement unlocked: ${badge.name} (${n}/${BADGES.length})`);
    this.pipSay?.(n === BADGES.length ? 'trophy-all' : 'trophy');
  }

  /** Toast that stays visible above an open game window (dialogs sit in
   *  the browser's top layer, which would otherwise cover it). */
  announce(text) {
    this.toast(text);
    const el = document.querySelector('.toast');
    const open = document.querySelector('dialog[open]');
    if (el && open && el.parentElement !== open) open.appendChild(el);
  }

  updateCount(pop = false) {
    const n = this.unlocked.size;
    const label = `Achievements: ${n} of ${BADGES.length} found`;
    if (!this.trigger) return;
    this.trigger.setAttribute('aria-label', label);
    this.trigger.querySelector('[data-ach-count]').textContent = `${n}/${BADGES.length}`;
    this.trigger.classList.toggle('is-complete', n === BADGES.length);
    if (pop) {
      this.trigger.classList.remove('is-pop');
      void this.trigger.offsetWidth;
      this.trigger.classList.add('is-pop');
    }
  }

  // ---- detection -------------------------------------------------------
  listen() {
    // when a game window closes, the toast goes back to the page
    document.addEventListener('close', () => {
      const el = document.querySelector('.toast');
      if (el && el.parentElement !== document.body) document.body.appendChild(el);
    }, true);
    window.addEventListener('themechange', () => this.unlock('night'));
    window.addEventListener('pip', (e) => { if (e.detail?.kind === 'email') this.unlock('penpal'); });
    window.addEventListener('pip:action', (e) => {
      if (e.detail?.kind === 'poke') this.unlock('boop');
      if (e.detail?.kind === 'bed') this.unlock('bedtime');
    });
    document.addEventListener('click', (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t) return;
      if (t.closest('[data-filter]:not([data-filter="all"])')) this.unlock('picky');
      if (t.closest('.project__more-toggle')) this.unlock('deep');
      if (t.closest('[data-menu-toggle]')) this.unlock('shortcut');
    });
    const footer = document.querySelector('.footer');
    if (footer) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((x) => x.isIntersecting)) { this.unlock('tourist'); io.disconnect(); }
      });
      io.observe(footer);
    }
  }

  // ---- the panel -------------------------------------------------------
  buildPanel() {
    const d = document.createElement('dialog');
    d.setAttribute('data-lenis-prevent', '');
    d.className = 'gd ach';
    d.setAttribute('aria-labelledby', 'ach-title');
    d.innerHTML = `
      <div class="gd__panel" data-lenis-prevent>
        <header class="gd__head">
          <div>
            <p class="gd__eyebrow mono" data-ach-sub></p>
            <h2 class="gd__title" id="ach-title">Achievements</h2>
          </div>
          <button class="gd__icon-btn" type="button" data-ach-close aria-label="Close" autofocus>${icon.close}</button>
        </header>
        <div class="ach__bar" role="progressbar" aria-label="Achievements found" aria-valuemin="0" aria-valuemax="${BADGES.length}"><span></span></div>
        <ul class="ach__list" data-ach-list></ul>
        <div class="ach__reward" data-ach-reward hidden>
          <p class="ach__reward-title">You found everything.</p>
          <p class="ach__reward-text">Thanks for exploring this far — you’ve seen more of this site than most people. If you’re hiring, building something, or just want to say hi, I’d genuinely like to hear from you.</p>
          <div class="ach__reward-actions">
            <a class="btn btn--fill" href="#contact" data-ach-contact>Say hi ${icon.arrow}</a>
            <a class="btn" href="/Shreyas_Resume.pdf" download="Shreyas_Resume.pdf">Download CV ↓</a>
          </div>
        </div>
        <div class="ach__foot">
          <span class="ach__reset-note mono" data-ach-reset-note aria-live="polite"></span>
          <button class="ach__reset mono" type="button" data-ach-reset>Reset progress</button>
        </div>
      </div>`;
    document.body.appendChild(d);
    this.panel = d;
    d.querySelector('[data-ach-close]').addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => this.onClose?.());
    d.querySelector('[data-ach-contact]').addEventListener('click', () => d.close());
    // Two-step reset: first click asks, second click does it (also resets
    // the game, so "Agent breaker" and the puzzle stay in step)
    const reset = d.querySelector('[data-ach-reset]');
    const note = d.querySelector('[data-ach-reset-note]');
    let armed = false;
    let disarm;
    reset.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        reset.textContent = 'Click again to reset';
        reset.classList.add('is-armed');
        clearTimeout(disarm);
        disarm = setTimeout(() => { armed = false; reset.textContent = 'Reset progress'; reset.classList.remove('is-armed'); }, 4000);
        return;
      }
      clearTimeout(disarm);
      armed = false;
      reset.textContent = 'Reset progress';
      reset.classList.remove('is-armed');
      this.unlocked.clear();
      this.save();
      try { localStorage.removeItem('break-agent'); } catch { /* private mode */ }
      this.updateCount();
      this.renderList();
      note.textContent = 'Progress reset.';
      setTimeout(() => (note.textContent = ''), 3000);
    });
    this.renderList();
  }

  renderList() {
    if (!this.panel) return;
    const n = this.unlocked.size;
    this.panel.querySelector('[data-ach-sub]').textContent = `${n} of ${BADGES.length} found`;
    const bar = this.panel.querySelector('.ach__bar');
    bar.setAttribute('aria-valuenow', String(n));
    bar.firstElementChild.style.width = `${(n / BADGES.length) * 100}%`;
    const list = this.panel.querySelector('[data-ach-list]');
    list.innerHTML = BADGES.map((b) => {
      const got = this.unlocked.has(b.id);
      return `<li class="ach__item${got ? ' is-got' : ''}">
        <span class="ach__mark">${got ? icon.check : icon.lock}</span>
        <span class="ach__text"><span class="ach__name">${b.name}</span><span class="ach__how">${b.how}</span></span>
        <span class="sr-only">${got ? 'Unlocked' : 'Locked'}</span>
        ${b.id === 'breaker' && !got ? '<button class="ach__play mono" type="button" data-ach-play>Play</button>' : ''}
      </li>`;
    }).join('');
    list.querySelector('[data-ach-play]')?.addEventListener('click', () => { this.panel.close(); this.openAgent(); });
    this.panel.querySelector('[data-ach-reward]').hidden = n < BADGES.length;
  }

  openPanel() {
    this.renderList();
    this.panel.showModal();
    this.onOpen?.();
  }

  // ---- the puzzle banner in Work -------------------------------------
  buildBanner() {
    const list = document.querySelector('[data-work-list]');
    if (!list) return;
    const b = document.createElement('aside');
    b.className = 'play';
    b.setAttribute('aria-labelledby', 'play-title');
    b.innerHTML = `
      <span class="play__icon">${icon.bot}</span>
      <div class="play__text">
        <p class="play__eyebrow mono">A five-minute game</p>
        <h3 class="play__title" id="play-title">Can you break my agent?</h3>
        <p class="play__desc">Five guard bots, each hiding a password. Trick them with real prompt-injection moves — each level blocks the last trick. No sign-up; nothing leaves your browser.</p>
      </div>
      <button class="btn btn--fill play__btn" type="button" data-play-open>Play ${icon.arrow}</button>`;
    b.querySelector('[data-play-open]').addEventListener('click', () => this.openAgent());
    list.insertAdjacentElement('afterend', b);
  }
}
