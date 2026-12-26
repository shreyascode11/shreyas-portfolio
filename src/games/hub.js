// =====================================================================
// Games hub — achievements, the trophy counter and the side quests.
//
// Twelve badges unlock as visitors explore the site. Most are detected by
// listening to things the site already does (theme switches, filter
// clicks, Pip's events, the footer coming into view); a few are passed
// in by main.js through `unlock(id)` (early ones arrive via `queue`).
// Progress lives in localStorage. The trophy button itself is created
// by main.js at boot (so the nav never shifts); this module wires it.
// The "Side quests" block at the end of Work lists the three games with
// each one's progress, read straight from localStorage.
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
  { id: 'breaker', name: 'Agent breaker', how: 'Beat all five levels of Break the Agent.', game: 'agent' },
  { id: 'flip', name: 'Frequent flipper', how: 'Score 500 in Pip Flip.', game: 'flip' },
  { id: 'bridge', name: 'Bridge builder', how: 'Get Pip across all four gaps in Bridge for Pip.', game: 'bridge' }
];
const KEY = 'achievements';

const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { return {}; } };
// Puzzle progress: n of total, as levels
const levels = (total, n) => ({ n: Math.min(n, total), total, text: n >= total ? 'Complete' : `${n}/${total} levels`, verb: n >= total ? 'Results' : n ? 'Continue' : 'Play' });
const FLIP_STEPS = [100, 250, 500, 1000, 2000]; // pips light as your best passes each
export const QUESTS = [
  {
    id: 'flip', name: 'Pip Flip', glyph: 'flip', store: 'pip-flip',
    desc: 'Flip gravity to keep Pip running between spiky floor and ceiling. One button, gets fast.',
    meta: 'Arcade · endless + a daily run',
    status: (s) => ({
      n: FLIP_STEPS.filter((x) => (s.best || 0) >= x).length, total: FLIP_STEPS.length,
      text: s.best ? `Best ${s.best}` : 'Not played yet', verb: s.best ? 'Beat it' : 'Play', done: false
    })
  },
  {
    id: 'agent', name: 'Break the Agent', glyph: 'bot', store: 'break-agent',
    desc: 'Talk five guard bots out of their passwords with real prompt-injection tricks.',
    meta: 'Puzzle · from Aegis · 5 levels',
    status: (s) => levels(5, s.level ?? 0)
  },
  {
    id: 'bridge', name: 'Bridge for Pip', glyph: 'bridge', store: 'pip-bridge',
    desc: 'Write real CSS until the bridge holds and Pip can walk across.',
    meta: 'Puzzle · from Domain · 4 levels',
    status: (s) => levels(4, s.level ?? 0)
  }
];

export const readUnlocked = () => {
  try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch { return new Set(); }
};

export class GamesHub {
  /**
   * @param {Object} o
   * @param {string[]} [o.queue]                    unlocks that happened before load
   * @param {(text: string) => void} o.toast
   * @param {(kind: string) => void} [o.pipSay]
   * @param {(id: string) => void} o.openGame        open a game by quest id
   * @param {() => void} [o.onOpen]                  dialog opened (pause scroll)
   * @param {() => void} [o.onClose]
   */
  constructor({ queue = [], toast, pipSay, openGame, onOpen, onClose }) {
    Object.assign(this, { toast, pipSay, openGame, onOpen, onClose });
    this.unlocked = new Set([...readUnlocked()].filter((id) => BADGES.some((b) => b.id === id)));
    this.trigger = document.querySelector('[data-ach-open]'); // clicks handled in main.js
    this.buildPanel();
    this.buildQuests();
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
      QUESTS.forEach((q) => { try { localStorage.removeItem(q.store); } catch { /* private mode */ } });
      this.updateCount();
      this.renderList();
      this.refreshQuests();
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
        ${b.game && !got ? `<button class="ach__play mono" type="button" data-ach-play="${b.game}" aria-label="Play ${QUESTS.find((q) => q.id === b.game).name}">Play</button>` : ''}
      </li>`;
    }).join('');
    list.querySelectorAll('[data-ach-play]').forEach((btn) => btn.addEventListener('click', () => {
      this.panel.close();
      this.openGame(btn.dataset.achPlay, btn);
    }));
    this.panel.querySelector('[data-ach-reward]').hidden = n < BADGES.length;
  }

  openPanel() {
    this.renderList();
    this.panel.showModal();
    this.onOpen?.();
  }

  // ---- side quests, at the end of Work ------------------------------
  buildQuests() {
    const list = document.querySelector('[data-work-list]');
    if (!list) return;
    const q = document.createElement('section');
    q.className = 'quests';
    q.id = 'quests';
    q.setAttribute('aria-labelledby', 'quests-title');
    q.innerHTML = `
      <header class="quests__head">
        <p class="quests__eyebrow mono">Side quests</p>
        <h3 class="quests__title" id="quests-title">Take a break. One of these is hard to put down.</h3>
        <p class="quests__desc">Three small games, made for this site. No sign-up, nothing to install, nothing leaves your browser.</p>
      </header>
      <ol class="quests__list">${QUESTS.map((g, k) => `
        <li class="quest" data-quest="${g.id}">
          <span class="quest__n mono" aria-hidden="true">Q${k + 1}</span>
          <span class="quest__icon" aria-hidden="true">${icon[g.glyph]}</span>
          <div class="quest__text">
            <h4 class="quest__title">${g.name}</h4>
            <p class="quest__desc">${g.desc}</p>
            <p class="quest__meta mono">${g.meta}</p>
          </div>
          <div class="quest__progress">
            <span class="quest__count mono" data-quest-count></span>
            <span class="quest__pips" aria-hidden="true">${'<span></span>'.repeat(g.status({}).total)}</span>
          </div>
          <button class="btn quest__btn" type="button" data-quest-play="${g.id}"></button>
        </li>`).join('')}
      </ol>`;
    q.addEventListener('click', (e) => {
      const b = e.target instanceof Element && e.target.closest('[data-quest-play]');
      if (b) this.openGame(b.dataset.questPlay, b);
    });
    list.insertAdjacentElement('afterend', q);
    this.quests = q;
    this.refreshQuests();
    window.dispatchEvent(new CustomEvent('quests:ready', { detail: { el: q } }));
  }

  /** Re-read each game's saved progress into its row. */
  refreshQuests() {
    if (!this.quests) return;
    QUESTS.forEach((g) => {
      const row = this.quests.querySelector(`[data-quest="${g.id}"]`);
      const st = g.status(read(g.store));
      row.classList.toggle('is-done', st.done ?? st.n >= st.total);
      row.querySelector('[data-quest-count]').textContent = st.text;
      row.querySelectorAll('.quest__pips span').forEach((p, k) => p.classList.toggle('is-on', k < st.n));
      const btn = row.querySelector('[data-quest-play]');
      btn.innerHTML = `${st.verb} ${icon.arrow}`;
      btn.setAttribute('aria-label', `${st.verb}: ${g.name} (${st.text})`);
    });
  }
}
