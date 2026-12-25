// =====================================================================
// Bridge for Pip — write real CSS so Pip can walk across a gap.
//
// The idea behind Domain, in miniature: the CSS is never simulated. The
// visitor's declarations are applied to a real element (through
// style.setProperty, from a short allow-list of properties), the browser
// lays it out, and the result is measured with getBoundingClientRect.
// Whatever boxes end up level with the cliff tops are what Pip can stand
// on. Four levels; progress in localStorage.
// =====================================================================
import './games.css';
import { icon } from './icons.js';

const STORE = 'pip-bridge';
const store = {
  get() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch { /* private mode */ } }
};

// Scene, in its own pixels (it is scaled to fit, measurements are not)
const W = 360;
const H = 200;
const EDGE_L = 80;   // left cliff ends
const EDGE_R = 280;  // right cliff starts
const GROUND = 120;  // cliff tops
const STEP = 12;     // the widest hole Pip can step over
const START = 18;    // Pip's starting x
const FINISH = 306;

const ALLOWED = [
  'width', 'height', 'top', 'left', 'margin-left', 'margin-top',
  'transform', 'rotate', 'translate', 'transform-origin',
  'display', 'justify-content', 'gap', 'column-gap', 'align-items', 'flex-direction',
  'background', 'background-color', 'border-radius', 'opacity'
];

const LEVELS = [
  {
    name: 'Too short',
    brief: 'The gap is 200px wide. The bridge is not.',
    code: 'width: 120px;\nheight: 12px;',
    hints: ['Which property sets how wide a box is?', 'The gap runs from 80px to 280px. Try width: 200px.'],
    lesson: '`width` sets how wide a box is. In Domain this is a real level: the bridge is a <div>, and the browser’s layout is the physics.'
  },
  {
    name: 'Sagging',
    brief: 'Long enough now — but it hangs below the cliffs. The cliff tops are at 120px.',
    code: 'width: 200px;\ntop: 160px;',
    hints: ['`top` places a positioned box from the top of its container.', 'Line it up with the cliff tops: top: 120px.'],
    lesson: '`top` moves a positioned element inside its container. Being 40px off is all it takes to miss a ledge.'
  },
  {
    name: 'Loose planks',
    planks: 5,
    brief: 'Five 32px planks across a 200px gap, all bunched at one end. Pip can step over holes up to 12px.',
    code: 'display: flex;\njustify-content: flex-start;',
    hints: ['`justify-content` decides where the spare room in a flex row goes.', 'Spread them out: space-between, space-evenly — or add a gap.'],
    lesson: '`justify-content` shares out the spare room in a flex row. space-between, space-evenly or a 10px gap all close the holes.'
  },
  {
    name: 'Drawbridge',
    wide: true, // already the right length
    brief: 'The drawbridge is stuck pointing at the sky. It’s hinged on the left.',
    code: 'transform: rotate(-70deg);',
    hints: ['The angle is the problem, not the size.', 'rotate(0deg) lays it flat — so does deleting the line.'],
    lesson: '`transform: rotate()` turns a box around its transform-origin — here, the hinge on the left. Zero degrees is flat.'
  }
];

const FINALE = 'Pip made it across all four. That’s the idea behind Domain: CSS is never faked — the browser lays out each level, and every box becomes something you can walk on. 120 lessons of it, from a first tag to async JavaScript.';

const PIP = `<svg viewBox="0 0 40 44" aria-hidden="true" focusable="false">
  <path class="pb__pip-leg" d="M16 33 l-2 7 M24 33 l2 7"/>
  <path d="M20 12 q-1 -5 2 -8"/><circle class="pb__pip-bulb" cx="22.5" cy="3.5" r="2.4"/>
  <path class="pb__pip-body" d="M20 12 C28 12 32 18 32 24 C32 31 27 35 20 35 C13 35 8 31 8 24 C8 18 12 12 20 12 Z"/>
  <ellipse class="pb__pip-eye" cx="16.5" cy="22" rx="1.4" ry="2"/><ellipse class="pb__pip-eye" cx="23.5" cy="22" rx="1.4" ry="2"/>
  <path d="M18 27 q2 2 4 0"/>
</svg>`;

/** Parse "prop: value;" lines. Returns declarations and readable errors. */
function parse(src) {
  const out = [];
  const errors = [];
  src.replace(/\/\*[\s\S]*?\*\//g, '').split(';').forEach((chunk) => {
    const line = chunk.trim();
    if (!line) return;
    const at = line.indexOf(':');
    if (at < 1) { errors.push(`“${line.slice(0, 30)}” needs a colon — property: value;`); return; }
    const prop = line.slice(0, at).trim().toLowerCase();
    const value = line.slice(at + 1).trim();
    if (!ALLOWED.includes(prop)) { errors.push(`“${prop}” isn’t one of the properties this bridge understands.`); return; }
    if (!value) { errors.push(`${prop} needs a value.`); return; }
    if (value.length > 60 || /url\(|expression|javascript:|[<>@\\{}]/i.test(value)) { errors.push(`That value for ${prop} isn’t allowed here.`); return; }
    out.push([prop, value]);
  });
  return { out, errors };
}

export class PipBridge {
  /**
   * @param {Object} o
   * @param {() => void} [o.onOpen]
   * @param {() => void} [o.onClose]
   * @param {() => void} [o.onWin]
   * @param {() => void} [o.onProgress]
   * @param {() => void} [o.onSeeDomain]
   * @param {boolean} [o.reducedMotion]
   */
  constructor({ onOpen, onClose, onWin, onProgress, onSeeDomain, reducedMotion = false } = {}) {
    Object.assign(this, { onOpen, onClose, onWin, onProgress, onSeeDomain, reducedMotion });
    this.build();
  }

  build() {
    const d = document.createElement('dialog');
    d.setAttribute('data-lenis-prevent', '');
    d.className = 'gd pb';
    d.setAttribute('aria-labelledby', 'pb-title');
    d.innerHTML = `
      <div class="gd__panel" data-lenis-prevent>
        <header class="gd__head">
          <div>
            <p class="gd__eyebrow mono" data-pb-step></p>
            <h2 class="gd__title" id="pb-title">Bridge for Pip</h2>
          </div>
          <button class="gd__icon-btn" type="button" data-pb-close aria-label="Close">${icon.close}</button>
        </header>
        <div class="agent__steps" aria-hidden="true">${LEVELS.map(() => '<span class="agent__pip"></span>').join('')}</div>
        <div class="pb__brief">
          <p class="lp__name"><span class="agent__bot">${icon.bridge}</span><span data-pb-name></span></p>
          <p class="agent__intro" data-pb-brief></p>
        </div>
        <div class="pb__view" data-pb-view>
          <div class="pb__scene" data-pb-scene role="img" aria-label="">
            <span class="pb__sky mono" aria-hidden="true" data-pb-ruler></span>
            <span class="pb__cliff pb__cliff--l"></span>
            <span class="pb__cliff pb__cliff--r"></span>
            <div class="pb__bridge" data-pb-bridge></div>
            <span class="pb__pip" data-pb-pip>${PIP}</span>
          </div>
        </div>
        <div class="pb__editor">
          <label class="pb__sel mono" for="pb-css">.bridge {</label>
          <textarea class="pb__code mono" id="pb-css" aria-label="CSS for .bridge" rows="4" spellcheck="false" autocapitalize="off" autocomplete="off" aria-describedby="pb-err"></textarea>
          <span class="pb__sel mono" aria-hidden="true">}</span>
          <p class="pb__err mono" id="pb-err" aria-live="polite"></p>
        </div>
        <div class="pb__actions">
          <button class="btn btn--fill pb__go" type="button" data-pb-go>Send Pip ${icon.arrow}</button>
          <button class="agent__hint mono" type="button" data-pb-hint>${icon.hint}<span>Hint</span></button>
          <button class="agent__again mono" type="button" data-pb-reset>${icon.restart}<span>Reset code</span></button>
        </div>
        <p class="pb__feedback" data-pb-feedback aria-live="polite"></p>
        <div class="agent__result" data-pb-result hidden></div>
        <p class="sr-only" role="status" data-pb-sr></p>
        <p class="agent__note mono">Real CSS, applied to a real element — the browser decides if it holds.</p>
      </div>`;
    document.body.appendChild(d);
    this.d = d;
    const $ = (s) => d.querySelector(s);
    this.el = {
      step: $('[data-pb-step]'), name: $('[data-pb-name]'), brief: $('[data-pb-brief]'),
      view: $('[data-pb-view]'), scene: $('[data-pb-scene]'), bridge: $('[data-pb-bridge]'), pip: $('[data-pb-pip]'),
      code: $('#pb-css'), err: $('#pb-err'), go: $('[data-pb-go]'), hint: $('[data-pb-hint]'), reset: $('[data-pb-reset]'),
      feedback: $('[data-pb-feedback]'), result: $('[data-pb-result]'), ruler: $('[data-pb-ruler]'), sr: $('[data-pb-sr]'),
      pips: [...d.querySelectorAll('.agent__pip')]
    };
    $('[data-pb-close]').addEventListener('click', () => this.close());
    d.addEventListener('close', () => { this.resetPip(); this.setBusy(false); this.onClose?.(); this.ro?.disconnect(); });
    d.addEventListener('click', (e) => { if (e.target === d) this.close(); });
    let t;
    this.el.code.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => this.apply(), 120); });
    this.el.code.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); this.go(); }
    });
    this.el.go.addEventListener('click', () => this.go());
    this.el.hint.addEventListener('click', () => {
      const L = LEVELS[this.current];
      const h = L?.hints[this.hintIndex++];
      this.el.feedback.textContent = h ? `Hint: ${h.replace(/`/g, '')}` : 'That’s every hint — you’ve got this.';
    });
    this.el.reset.addEventListener('click', () => {
      this.el.code.value = LEVELS[this.current].code;
      this.apply();
      this.el.code.focus();
    });
  }

  open() {
    const s = store.get();
    this.level = Math.min(s.level ?? 0, LEVELS.length);
    if (!this.d.open) this.d.showModal();
    this.onOpen?.();
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(this.el.view);
    this.render(this.level);
    // on touch, don't pop the keyboard over the scene straight away
    const fine = matchMedia('(pointer: fine)').matches;
    requestAnimationFrame(() => (this.current < LEVELS.length ? (fine ? this.el.code : null) : this.el.result.querySelector('.btn--fill'))?.focus());
  }

  close() { if (this.d.open) this.d.close(); }

  /** Scale the fixed-size scene to the width available. */
  fit() {
    const w = this.el.view.clientWidth;
    if (!w) return;
    this.scale = Math.min(w / W, 1.2);
    this.el.scene.style.transform = `scale(${this.scale})`;
    this.el.scene.style.left = `${Math.max(0, (w - W * this.scale) / 2)}px`;
    this.el.view.style.height = `${H * this.scale}px`;
  }

  render(i) {
    this.current = i;
    this.hintIndex = 0;
    this.setBusy(false);
    const done = i >= LEVELS.length;
    this.el.pips.forEach((p, k) => {
      p.classList.toggle('is-done', k < this.level);
      p.classList.toggle('is-now', k === i);
    });
    this.d.classList.remove('is-cleared');
    this.d.classList.toggle('is-done', done);
    this.el.result.hidden = true;
    this.el.feedback.textContent = '';
    this.resetPip();
    this.fit();
    if (done) return this.showFinale();
    const L = LEVELS[i];
    this.el.step.textContent = `Level ${i + 1} of ${LEVELS.length}`;
    this.el.name.textContent = L.name;
    this.el.brief.textContent = L.brief;
    this.el.bridge.innerHTML = L.planks ? '<span class="pb__plank"></span>'.repeat(L.planks) : '';
    this.el.bridge.classList.toggle('has-planks', !!L.planks);
    this.el.bridge.classList.toggle('is-wide', !!L.wide);
    this.el.code.value = L.code;
    this.apply();
  }

  /** Apply the visitor's CSS to the bridge (allow-listed, one property at a time). */
  apply() {
    const b = this.el.bridge;
    b.removeAttribute('style');
    const { out, errors } = parse(this.el.code.value);
    for (const [prop, value] of out) {
      b.style.setProperty(prop, value);
      if (!b.style.getPropertyValue(prop)) errors.push(`“${value}” isn’t a value ${prop} accepts.`);
    }
    this.el.err.textContent = errors[0] ?? '';
    this.el.code.toggleAttribute('aria-invalid', errors.length > 0);
    this.describe();
  }

  /** What Pip could stand on, in scene pixels. */
  surfaces() {
    const s = this.el.scene.getBoundingClientRect();
    const k = this.scale || 1;
    const boxes = this.el.bridge.classList.contains('has-planks')
      ? [...this.el.bridge.children]
      : [this.el.bridge];
    return boxes.map((el) => {
      const r = el.getBoundingClientRect();
      return { x1: (r.left - s.left) / k, x2: (r.right - s.left) / k, top: (r.top - s.top) / k, h: r.height / k };
    });
  }

  /** Walk from the left edge: where (if anywhere) does Pip fall? */
  check() {
    const all = this.surfaces().filter((r) => r.x2 - r.x1 > 1);
    const level = all.filter((r) => Math.abs(r.top - GROUND) <= 6 && r.h <= 24);
    const spans = level.map((r) => [r.x1, r.x2]).sort((a, b) => a[0] - b[0]);
    let reach = EDGE_L;
    for (const [a, b] of spans) {
      if (a - reach > STEP) break;
      reach = Math.max(reach, b);
      if (reach >= EDGE_R) break;
    }
    if (reach >= EDGE_R - STEP) return { ok: true };
    const off = all.find((r) => Math.abs(r.top - GROUND) > 6 || r.h > 24);
    let why;
    if (!spans.length && off) {
      why = off.h > 24
        ? 'The bridge isn’t lying flat — Pip can’t walk up a wall.'
        : `The bridge is ${Math.round(Math.abs(off.top - GROUND))}px ${off.top > GROUND ? 'below' : 'above'} the cliff edge.`;
    } else {
      const next = spans.find(([a]) => a > reach);
      const hole = Math.round((next ? Math.min(next[0], EDGE_R) : EDGE_R) - reach);
      why = `The bridge runs out at ${Math.round(reach)}px, then it’s ${hole}px of thin air. Pip can only step over ${STEP}px.`;
    }
    return { ok: false, at: reach, why };
  }

  describe() {
    const r = this.check();
    this.el.scene.setAttribute('aria-label', `A gap between two cliffs, with a bridge. ${r.ok ? 'The bridge reaches across.' : r.why}`);
    this.el.ruler.textContent = `gap ${EDGE_L}px → ${EDGE_R}px · cliff top ${GROUND}px`;
  }

  /** Send Pip stays focusable while Pip walks (aria-disabled, not disabled). */
  setBusy(on) {
    this.busy = on;
    this.el.go.setAttribute('aria-disabled', String(on));
  }

  resetPip() {
    this.run = (this.run || 0) + 1; // any walk in progress is now stale
    this.el.pip.getAnimations().forEach((a) => a.cancel());
    this.el.pip.classList.remove('is-walking', 'is-fallen');
    this.el.pip.style.transform = `translateX(${START}px)`;
  }

  /** Animate Pip; resolves when the walk (or fall) is over. */
  walk(frames, ms) {
    if (this.reducedMotion) { this.el.pip.style.transform = frames[frames.length - 1].transform; return Promise.resolve(); }
    const a = this.el.pip.animate(frames, { duration: ms, easing: 'linear', fill: 'forwards' });
    return a.finished.then(() => { this.el.pip.style.transform = frames[frames.length - 1].transform; a.cancel(); }).catch(() => {});
  }

  async go() {
    if (this.busy || this.current >= LEVELS.length) return;
    this.apply();
    const r = this.check();
    this.setBusy(true);
    this.el.feedback.textContent = 'Pip’s on the way…';
    this.resetPip();
    const run = this.run;
    const stale = () => run !== this.run || !this.d.open;
    this.el.pip.classList.add('is-walking');
    const speed = 150 / 1000; // px per ms
    if (r.ok) {
      await this.walk([{ transform: `translateX(${START}px)` }, { transform: `translateX(${FINISH}px)` }], (FINISH - START) / speed);
      if (stale()) return;
      this.el.pip.classList.remove('is-walking');
      await this.walk([
        { transform: `translateX(${FINISH}px)` }, { transform: `translate(${FINISH}px, -14px)` }, { transform: `translateX(${FINISH}px)` }
      ], 360);
      if (stale()) return;
      this.win();
    } else {
      const x = Math.max(START, r.at - 8);
      await this.walk([{ transform: `translateX(${START}px)` }, { transform: `translateX(${x}px)` }], (x - START) / speed);
      if (stale()) return;
      this.el.pip.classList.remove('is-walking');
      this.el.pip.classList.add('is-fallen');
      await this.walk([
        { transform: `translateX(${x}px)` },
        { transform: `translate(${x + 10}px, ${H - GROUND + 20}px) rotate(80deg)` }
      ], 520);
      if (stale()) return;
      this.el.feedback.textContent = `Pip fell. (Don’t worry — doodles bounce.) ${r.why}`;
      this.el.sr.textContent = this.el.feedback.textContent;
      setTimeout(() => { if (stale()) return; this.resetPip(); this.setBusy(false); }, this.reducedMotion ? 0 : 900);
    }
  }

  win() {
    const first = this.current >= this.level;
    if (first) { this.level = this.current + 1; store.set({ level: this.level }); }
    this.onProgress?.();
    this.setBusy(false);
    this.el.feedback.textContent = '';
    this.el.pips.forEach((p, k) => p.classList.toggle('is-done', k < this.level));
    this.d.classList.add('is-cleared');
    const last = this.current + 1 >= LEVELS.length;
    const back = !first && this.level >= LEVELS.length; // a replay, everything done
    this.el.result.hidden = false;
    this.el.result.innerHTML = `
      <p class="agent__win mono">${icon.check}<span>Pip made it — level ${this.current + 1}</span></p>
      <p class="agent__lesson"></p>
      <button class="btn btn--fill" type="button">${back ? 'Back to results' : last ? 'Finish' : 'Next level'} ${icon.arrow}</button>`;
    this.el.result.querySelector('.agent__lesson').textContent = LEVELS[this.current].lesson.replace(/`/g, '');
    const next = this.el.result.querySelector('button');
    next.addEventListener('click', () => {
      this.render(back ? LEVELS.length : this.current + 1);
      (this.current < LEVELS.length ? this.el.code : this.el.result.querySelector('.btn--fill'))?.focus();
    }, { once: true });
    next.focus();
    this.el.sr.textContent = `Pip made it across. ${this.el.result.querySelector('.agent__lesson').textContent}`;
    if (last && first) this.onWin?.();
  }

  showFinale() {
    this.el.step.textContent = 'All four crossed';
    this.el.name.textContent = 'Pip got across';
    this.el.brief.textContent = '';
    this.el.bridge.innerHTML = '';
    this.el.bridge.classList.remove('has-planks');
    this.el.bridge.classList.add('is-wide'); // the finished bridge, Pip on the far side
    this.el.bridge.removeAttribute('style');
    this.el.pip.style.transform = `translateX(${FINISH}px)`;
    this.el.result.hidden = false;
    this.el.result.innerHTML = `
      <p class="agent__win mono">${icon.trophy}<span>Four bridges built</span></p>
      <p class="agent__lesson"></p>
      <div class="agent__finale-actions">
        <button class="btn btn--fill" type="button" data-pb-domain>See Domain ${icon.arrow}</button>
        <a class="btn" href="https://domain-indol-nine.vercel.app" target="_blank" rel="noopener noreferrer">Play the full game ↗</a>
      </div>
      <div class="pb__replay"><span class="mono">Replay</span>${LEVELS.map((L, k) => `<button class="agent__again mono" type="button" data-pb-replay="${k}" aria-label="Replay level ${k + 1}: ${L.name}">${k + 1}. ${L.name}</button>`).join('')}</div>`;
    this.el.result.querySelector('.agent__lesson').textContent = FINALE;
    this.el.result.querySelector('[data-pb-domain]').addEventListener('click', () => { this.close(); this.onSeeDomain?.(); });
    this.el.result.querySelectorAll('[data-pb-replay]').forEach((b) => b.addEventListener('click', () => {
      this.render(Number(b.dataset.pbReplay));
      this.el.code.focus();
    }));
  }
}
