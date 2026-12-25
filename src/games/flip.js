// =====================================================================
// Pip Flip — a one-button arcade game.
//
// Pip runs along a pencil-drawn corridor. Tap / click / Space flips
// gravity, so Pip drops to the floor or "falls" up to the ceiling. Spiky
// blocks grow from both sides, bugs crawl through the middle, ink drops
// build a combo. It speeds up as you go; your best run is marked in the
// world as a flag to beat. "Daily run" uses the same course for everyone
// that day.
//
// The course comes from a seeded generator that only ever places a
// block that needs a side switch when there's room to flip at the speed
// Pip will be going by then — hard, never impossible. Canvas 2D, drawn
// with the site's colours and Pip's boiling pencil line. Runs only while
// the window is open.
// =====================================================================
import './games.css';
import { icon } from './icons.js';
import { copy, questsUrl } from './util.js';

const STORE = 'pip-flip';
const store = {
  get() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch { /* private mode */ } }
};

// ---- the world, in its own pixels (scaled to fit the window) ---------
const W = 440;
const H = 220;
const TOP = 30;          // ceiling line
const BOT = 190;         // floor line
const MID = (TOP + BOT) / 2;
const PIP = 24;          // Pip's box
const PX = 78;           // Pip's x on screen
const G = 2600;          // gravity, px/s²
const FLIP_T = Math.sqrt((2 * (BOT - TOP - PIP)) / G); // seconds to cross
const SPEED0 = 215;
const SPEED_MAX = 520;
const K = (SPEED_MAX - SPEED0) / 42000; // speed grows with distance
const speedAt = (x) => Math.min(SPEED_MAX, SPEED0 + x * K);
export const FLIP_BADGE = 500; // score for the achievement

/** Seeded PRNG (mulberry32): the same seed always builds the same course. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (n) => {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** Day number in local time; daily run #1 was 1 Jan 2026. */
export const dailyNo = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) - 20453;

const BONK = ['Bonk.', 'Ouch — spiky.', 'Pip needs a minute.', 'That one came out of nowhere.', 'Spikes 1, Pip 0.'];

export class PipFlip {
  /**
   * @param {Object} o
   * @param {() => void} [o.onOpen]
   * @param {() => void} [o.onClose]
   * @param {() => void} [o.onWin]        first score of FLIP_BADGE+
   * @param {() => void} [o.onProgress]   a run ended (for the quest list)
   * @param {boolean} [o.reducedMotion]
   */
  constructor({ onOpen, onClose, onWin, onProgress, reducedMotion = false } = {}) {
    Object.assign(this, { onOpen, onClose, onWin, onProgress, reducedMotion });
    this.mode = 'endless';
    this.state = 'idle';
    this.build();
  }

  build() {
    const d = document.createElement('dialog');
    d.setAttribute('data-lenis-prevent', '');
    d.className = 'gd flip';
    d.setAttribute('aria-labelledby', 'flip-title');
    d.innerHTML = `
      <div class="gd__panel" data-lenis-prevent>
        <header class="gd__head">
          <div>
            <p class="gd__eyebrow mono" data-flip-sub>One button. How far can you get?</p>
            <h2 class="gd__title" id="flip-title">Pip Flip</h2>
          </div>
          <button class="gd__icon-btn" type="button" data-flip-close aria-label="Close">${icon.close}</button>
        </header>
        <div class="flip__modes" role="group" aria-label="Mode">
          <button class="flip__mode mono" type="button" data-mode="endless" aria-pressed="true">Endless</button>
          <button class="flip__mode mono" type="button" data-mode="daily" aria-pressed="false">Daily run #${dailyNo()}</button>
        </div>
        <div class="flip__stage" data-flip-stage>
          <canvas class="flip__canvas" tabindex="0" role="img" aria-label="Pip Flip. Press Space, the up arrow, or tap to flip gravity." data-flip-canvas></canvas>
          <div class="flip__msg" data-flip-msg>
            <p class="flip__msg-title">Tap, click or press Space to flip</p>
            <p class="flip__msg-sub mono">dodge the spikes · grab the ink</p>
          </div>
        </div>
        <div class="flip__over" data-flip-over hidden>
          <div class="flip__over-main">
            <p class="flip__kicker mono" data-flip-kicker></p>
            <p class="flip__score" data-flip-score></p>
            <p class="flip__best mono" data-flip-best></p>
          </div>
          <div class="flip__over-actions">
            <button class="btn btn--fill" type="button" data-flip-again>Play again ${icon.restart}</button>
            <button class="agent__again mono" type="button" data-flip-share>${icon.copy}<span>Copy my score</span></button>
            <span class="agent__share-note mono" data-flip-note aria-live="polite"></span>
          </div>
        </div>
        <p class="flip__stats mono" data-flip-stats></p>
        <p class="agent__note mono">Space · ↑ · W · tap — Pip can only flip from solid ground, so time it.</p>
        <p class="sr-only" role="status" data-flip-sr></p>
      </div>`;
    document.body.appendChild(d);
    this.d = d;
    const $ = (s) => d.querySelector(s);
    this.el = {
      sub: $('[data-flip-sub]'), stage: $('[data-flip-stage]'), canvas: $('[data-flip-canvas]'),
      msg: $('[data-flip-msg]'), over: $('[data-flip-over]'), kicker: $('[data-flip-kicker]'),
      score: $('[data-flip-score]'), best: $('[data-flip-best]'), again: $('[data-flip-again]'),
      share: $('[data-flip-share]'), note: $('[data-flip-note]'), stats: $('[data-flip-stats]'),
      sr: $('[data-flip-sr]'), modes: [...d.querySelectorAll('[data-mode]')]
    };
    this.ctx = this.el.canvas.getContext('2d');

    $('[data-flip-close]').addEventListener('click', () => this.close());
    d.addEventListener('click', (e) => { if (e.target === d) this.close(); });
    d.addEventListener('close', () => { this.stop(); this.onClose?.(); });
    this.el.stage.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      e.preventDefault();
      this.el.canvas.focus({ preventScroll: true });
      this.press();
    });
    d.addEventListener('keydown', (e) => {
      if (![' ', 'ArrowUp', 'ArrowDown', 'w', 'W', 'Enter'].includes(e.key)) return;
      const onButton = e.target instanceof Element && e.target.closest('button');
      if (onButton) return; // Space / Enter press the focused button as usual
      e.preventDefault();
      if (!e.repeat) this.press();
    });
    this.el.again.addEventListener('click', () => { this.reset(); this.start(); this.el.canvas.focus({ preventScroll: true }); });
    this.el.share.addEventListener('click', async () => {
      const daily = this.mode === 'daily' ? ` on daily run #${dailyNo()}` : '';
      const ok = await copy(`I scored ${this.score} in Pip Flip${daily}. Your turn: ${questsUrl()}`);
      this.el.note.textContent = ok ? 'Copied — go brag.' : 'Couldn’t copy on this browser.';
    });
    this.el.modes.forEach((b) => b.addEventListener('click', () => {
      this.mode = b.dataset.mode;
      this.el.modes.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      this.reset();
      this.el.canvas.focus({ preventScroll: true });
    }));
    this.onVis = () => { if (document.hidden && this.state === 'run') this.pause(); };
    this.onTheme = () => this.readColors();
  }

  // ---- lifecycle -------------------------------------------------------
  open() {
    if (!this.d.open) this.d.showModal();
    this.onOpen?.();
    this.readColors();
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(this.el.stage);
    document.addEventListener('visibilitychange', this.onVis);
    window.addEventListener('themechange', this.onTheme);
    this.reset();
    this.fit();
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
    requestAnimationFrame(() => this.el.canvas.focus({ preventScroll: true }));
  }

  close() { if (this.d.open) this.d.close(); }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('themechange', this.onTheme);
  }

  readColors() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    this.c = { bg: v('--bg'), text: v('--text'), muted: v('--muted'), line: v('--line'), accent: v('--accent'), mono: v('--font-mono') || 'monospace' };
  }

  fit() {
    const w = this.el.stage.clientWidth;
    if (!w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // phones see a little less of the course, drawn bigger (the course itself is the same)
    this.vw = w < 480 ? 340 : W;
    this.scale = w / this.vw;
    const h = Math.round(H * this.scale);
    this.el.canvas.style.height = `${h}px`;
    this.el.canvas.width = Math.round(w * dpr);
    this.el.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr * this.scale, 0, 0, dpr * this.scale, 0, 0);
    if (!this.running && this.obs) this.draw();
  }

  // ---- a run -------------------------------------------------------------
  reset() {
    const saved = store.get();
    this.saved = saved;
    const day = dailyNo();
    const daily = this.mode === 'daily';
    const seed = daily ? day * 7919 + 17 : (Math.random() * 2 ** 31) | 0;
    this.rand = rng(seed);
    this.bestDist = daily ? (saved.daily?.day === day ? saved.daily.dist : 0) : saved.bestDist || 0;
    Object.assign(this, {
      state: 'idle', x: 0, speed: SPEED0, py: BOT - PIP, vy: 0, g: 1, grounded: true, rot: 0,
      phase: 0, t: 0, buffer: 0, bonus: 0, combo: 0, score: 0, shake: 0, deadT: 0, flags: 0,
      obs: [], bugs: [], ink: [], parts: [], floats: [],
      nextX: W + 140, lastEnd: 0, lastNeed: 1, forceGap: false
    });
    this.fill();
    this.el.over.hidden = true;
    this.el.msg.hidden = false;
    this.d.classList.remove('is-over');
    this.el.note.textContent = '';
    this.el.sub.textContent = daily ? `Daily run #${day} — same course for everyone today` : 'One button. How far can you get?';
    this.renderStats();
  }

  start() {
    this.state = 'run';
    this.el.msg.hidden = true;
  }

  pause() {
    this.state = 'paused';
    this.el.msg.hidden = false;
    this.el.msg.querySelector('.flip__msg-title').textContent = 'Paused — tap or press Space';
  }

  press() {
    if (this.state === 'dead') return; // "Play again" restarts (avoids accidental restarts)
    if (this.state === 'idle' || this.state === 'paused') {
      if (this.state === 'idle') this.el.msg.querySelector('.flip__msg-title').textContent = 'Tap, click or press Space to flip';
      this.start();
      if (this.state === 'run' && this.x === 0) this.flipNow(); // the first press is a flip too
      return;
    }
    if (this.grounded) this.flipNow();
    else this.buffer = 0.13; // flips the moment Pip lands
  }

  flipNow() {
    this.g *= -1;
    this.grounded = false;
    this.vy = 0;
    this.buffer = 0;
  }

  // ---- course generation ---------------------------------------------
  fill() {
    while (this.nextX < this.x + W + 360) this.spawn();
  }

  spawn() {
    const r = this.rand;
    const lvl = Math.min(1, this.nextX / 36000);
    const sp = speedAt(this.nextX + 300);
    const flipGap = sp * FLIP_T + PIP + 52 - lvl * 14;
    const roll = r();
    if (lvl > 0.1 && roll < 0.1 + lvl * 0.12) {
      this.addBug(flipGap);
    } else {
      const count = roll < 0.5 ? 1 : roll < 0.82 || lvl < 0.25 ? 2 : 3;
      let side = r() < 0.5 ? 1 : -1;
      for (let k = 0; k < count; k++) {
        this.addBlock(side, flipGap, lvl);
        side = r() < 0.72 ? -side : side;
      }
    }
    this.nextX = this.lastEnd + 40 + r() * (230 - lvl * 150);
  }

  /** side 1 = grows from the floor (Pip must be up), -1 = from the ceiling */
  addBlock(side, flipGap, lvl) {
    const r = this.rand;
    const need = -side;
    const switching = need !== this.lastNeed || this.forceGap;
    const gap = switching ? flipGap * (1.04 + r() * (0.7 - lvl * 0.45)) : 22 + r() * 90;
    const x = Math.max(this.nextX, this.lastEnd + gap);
    const w = 20 + Math.floor(r() * (24 + lvl * 50));
    const h = 32 + Math.floor(r() * (30 + lvl * 34));
    if (switching && r() < 0.6) {
      // mid-air ink: grab it by flipping at the right moment
      this.ink.push({ x: this.lastEnd + (x - this.lastEnd) * (0.35 + r() * 0.3), y: MID + (r() - 0.5) * 50 });
    } else if (r() < 0.4) {
      this.ink.push({ x: x - 30 - r() * 40, y: need === 1 ? BOT - PIP / 2 : TOP + PIP / 2 });
    }
    this.obs.push({ x, w, h, side, seed: (x | 0) });
    this.lastEnd = x + w;
    this.lastNeed = need;
    this.forceGap = false;
    this.nextX = this.lastEnd;
  }

  addBug(flipGap) {
    const x = Math.max(this.nextX, this.lastEnd + flipGap * 0.85);
    this.bugs.push({ x, phase: this.rand() * 6.28 });
    this.lastEnd = x + 20;
    this.forceGap = true; // room to flip after it, too
    this.nextX = this.lastEnd;
  }

  // ---- simulation -------------------------------------------------------
  loop = (now) => {
    if (!this.running) return;
    const dt = Math.min(0.033, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.loop);
  };

  step(dt) {
    this.t += dt;
    const targetRot = this.g === 1 ? 0 : Math.PI;
    this.rot += (targetRot - this.rot) * Math.min(1, dt * 16);
    this.parts = this.parts.filter((p) => (p.life -= dt) > 0);
    this.parts.forEach((p) => { p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; });
    this.floats = this.floats.filter((f) => (f.life -= dt) > 0);
    this.shake = Math.max(0, this.shake - dt);
    if (this.state === 'idle') { this.phase += dt * 14; return; }
    if (this.state === 'dead') {
      this.deadT += dt;
      return;
    }
    if (this.state !== 'run') return;

    this.speed = speedAt(this.x);
    this.x += this.speed * dt;
    this.phase += dt * this.speed / 14;
    // gravity + landing
    this.vy += G * this.g * dt;
    this.py += this.vy * dt;
    const floor = BOT - PIP;
    if (this.g === 1 && this.py >= floor) this.land(floor);
    if (this.g === -1 && this.py <= TOP) this.land(TOP);
    if (this.buffer > 0) {
      this.buffer -= dt;
      if (this.grounded) this.flipNow();
    }
    this.fill();
    this.collide();
    this.obs = this.obs.filter((o) => o.x + o.w > this.x - 40);
    this.bugs = this.bugs.filter((b) => b.x > this.x - 60);
    this.ink = this.ink.filter((k) => k.x > this.x - 40);
    this.score = Math.floor(this.x / 20) + this.bonus;
    // passing your best
    if (this.bestDist && !this.flags && this.x > this.bestDist) {
      this.flags = 1;
      this.float('new best!', this.x + PX + 10, this.py - 6, true);
    }
  }

  land(y) {
    this.py = y;
    if (this.grounded) return;
    this.grounded = true;
    this.vy = 0;
    const fy = this.g === 1 ? BOT : TOP;
    for (let i = 0; i < 5; i++) {
      this.parts.push({ x: this.x + PX + 6 + Math.random() * 12, y: fy, vx: -60 - Math.random() * 80, vy: (this.g === 1 ? -1 : 1) * (40 + Math.random() * 60), life: 0.35, r: 1.4, ink: false });
    }
  }

  collide() {
    const L = this.x + PX + 5;
    const R = this.x + PX + PIP - 5;
    const T = this.py + 5;
    const B = this.py + PIP - 3;
    for (const o of this.obs) {
      if (o.x > R || o.x + o.w < L) {
        // near-miss bonus as a block slips past
        if (!o.passed && o.x + o.w < L) {
          o.passed = true;
          const clear = o.side === 1 ? BOT - o.h - B : T - (TOP + o.h);
          if (clear > 0 && clear < 10) { this.bonus += 5; this.float('+5 close!', this.x + PX, this.py - 4); }
        }
        continue;
      }
      const top = o.side === 1 ? BOT - o.h + 4 : TOP;
      const bot = o.side === 1 ? BOT : TOP + o.h - 4;
      if (B > top && T < bot) return this.die();
    }
    const cx = this.x + PX + PIP / 2;
    const cy = this.py + PIP / 2;
    for (const b of this.bugs) {
      const by = MID + Math.sin(this.t * 3 + b.phase) * 18;
      if (Math.hypot(b.x + 10 - cx, by - cy) < 17) return this.die();
    }
    for (const k of this.ink) {
      if (k.got) continue;
      if (Math.hypot(k.x - cx, k.y - cy) < 17) {
        k.got = true;
        this.combo = Math.min(4, this.combo + 1);
        const pts = 10 * this.combo;
        this.bonus += pts;
        this.float(`+${pts}${this.combo > 1 ? ` ×${this.combo}` : ''}`, k.x, k.y - 10);
        for (let i = 0; i < 6; i++) this.parts.push({ x: k.x, y: k.y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 160, life: 0.45, r: 2, ink: true });
      } else if (k.x < cx - 22 && !k.missed) {
        k.missed = true;
        this.combo = 0;
      }
    }
  }

  float(text, x, y, big = false) {
    this.floats.push({ text, x, y, life: big ? 1.4 : 0.8, big });
  }

  die() {
    this.state = 'dead';
    this.deadT = 0;
    this.shake = this.reducedMotion ? 0 : 0.3;
    const cx = this.x + PX + PIP / 2;
    const cy = this.py + PIP / 2;
    for (let i = 0; i < 16; i++) {
      this.parts.push({ x: cx, y: cy, vx: (Math.random() - 0.5) * 320, vy: (Math.random() - 0.8) * 300, life: 0.8, r: 1.5 + Math.random() * 2, ink: i % 3 === 0 });
    }
    // save
    const s = store.get();
    const day = dailyNo();
    const today = s.daily?.day === day ? s.daily : { day, best: 0, dist: 0 };
    const prevBest = this.mode === 'daily' ? today.best : s.best || 0;
    const isBest = this.score > prevBest;
    s.runs = (s.runs || 0) + 1;
    if (this.score > (s.best || 0)) { s.best = this.score; s.bestDist = this.x; }
    if (this.mode === 'daily') {
      if (this.score > today.best) Object.assign(today, { best: this.score, dist: this.x });
      s.daily = today;
    }
    const firstBadge = this.score >= FLIP_BADGE && !s.badge;
    if (firstBadge) s.badge = true;
    store.set(s);
    this.onProgress?.();
    if (firstBadge) this.onWin?.();
    // game-over card, shortly after the bonk
    const near = !isBest && prevBest && this.score > prevBest * 0.85;
    this.el.kicker.textContent = isBest && prevBest ? 'New best!' : near ? 'So close!' : BONK[(Math.random() * BONK.length) | 0];
    this.el.score.textContent = String(this.score);
    this.el.best.textContent = `${this.mode === 'daily' ? 'today’s best' : 'best'} ${Math.max(prevBest, this.score)} · ${Math.floor(this.x / 20)} m · ${this.bonus} bonus`;
    this.el.sr.textContent = `Game over. Score ${this.score}.${isBest ? ' New best.' : ''}`;
    setTimeout(() => {
      if (this.state !== 'dead' || !this.d.open) return;
      this.el.over.hidden = false;
      this.d.classList.add('is-over');
      this.renderStats();
      this.el.again.focus({ preventScroll: true });
      this.el.over.scrollIntoView({ block: 'nearest' });
    }, this.reducedMotion ? 150 : 650);
  }

  renderStats() {
    const s = store.get();
    const day = dailyNo();
    const today = s.daily?.day === day ? s.daily.best : null;
    this.el.stats.textContent = `best ${s.best || 0} · daily #${day} ${today == null ? 'not played yet' : `best ${today}`} · ${s.runs || 0} run${s.runs === 1 ? '' : 's'}`;
  }

  // ---- drawing ------------------------------------------------------------
  draw() {
    const W = this.vw || 440; // visible width (narrower on phones)
    const c = this.c;
    const ctx = this.ctx;
    if (!c) return;
    const boil = this.reducedMotion ? 0 : Math.floor(this.t / 0.14);
    const j = (n, a = 1.2) => (hash((n | 0) * 31 + boil * 977) - 0.5) * a;
    const cam = this.x;
    ctx.save();
    if (this.shake) ctx.translate((Math.random() - 0.5) * 8 * this.shake, (Math.random() - 0.5) * 8 * this.shake);
    ctx.fillStyle = c.bg;
    ctx.fillRect(-10, -10, W + 20, H + 20);

    // graph paper, drifting at half speed
    ctx.strokeStyle = c.line;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = -((cam * 0.5) % 22); gx < W; gx += 22) { ctx.moveTo(gx, 0); ctx.lineTo(gx, H); }
    for (let gy = 8; gy < H; gy += 22) { ctx.moveTo(0, gy); ctx.lineTo(W, gy); }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // floor + ceiling, pencil lines with hatching outside the corridor
    ctx.strokeStyle = c.text;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    const rule = (y, seed) => {
      ctx.beginPath();
      ctx.moveTo(-5, y + j(seed));
      for (let k = 1; k <= 4; k++) ctx.lineTo((W + 10) * (k / 4) - 5, y + j(seed + k));
      ctx.stroke();
    };
    rule(BOT, 11);
    rule(TOP, 29);
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    for (let hx = -(cam % 14); hx < W + 14; hx += 14) {
      ctx.moveTo(hx, BOT + 6); ctx.lineTo(hx - 8, BOT + 16);
      ctx.moveTo(hx, TOP - 4); ctx.lineTo(hx - 5, TOP - 10); // short, so the score above stays clear
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // your best, as a flag in the world
    if (this.bestDist > 0) {
      const bx = this.bestDist + PX + PIP / 2 - cam;
      if (bx > -20 && bx < W + 20) {
        ctx.strokeStyle = c.accent;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(bx, TOP); ctx.lineTo(bx, BOT); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = c.accent;
        ctx.font = `700 9px ${c.mono}`;
        ctx.fillText(this.mode === 'daily' ? 'TODAY’S BEST' : 'YOUR BEST', bx + 4, TOP + 12);
      }
    }

    // spiky blocks
    for (const o of this.obs) {
      const sx = o.x - cam;
      if (sx > W + 10 || sx + o.w < -10) continue;
      const up = o.side === 1; // grows from the floor
      const base = up ? BOT : TOP;
      const tip = up ? BOT - o.h : TOP + o.h;
      const body = up ? tip + 7 : tip - 7; // spikes take the last 7px
      const y0 = Math.min(base, body);
      const hh = Math.abs(base - body);
      ctx.fillStyle = c.bg;
      ctx.fillRect(sx, y0, o.w, hh);
      ctx.save();
      ctx.beginPath(); ctx.rect(sx, y0, o.w, hh); ctx.clip();
      ctx.strokeStyle = c.text; ctx.globalAlpha = 0.35; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let hx = sx - hh; hx < sx + o.w; hx += 6) { ctx.moveTo(hx, y0 + hh); ctx.lineTo(hx + hh, y0); }
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = c.text; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx + j(o.seed), base);
      ctx.lineTo(sx + j(o.seed + 1), body);
      const n = Math.max(2, Math.round(o.w / 9));
      for (let k = 0; k < n; k++) {
        const a = sx + (o.w * k) / n;
        const b = sx + (o.w * (k + 1)) / n;
        ctx.lineTo((a + b) / 2 + j(o.seed + k + 7, 0.8), tip + j(o.seed + k + 3, 0.8));
        ctx.lineTo(b, body);
      }
      ctx.lineTo(sx + o.w + j(o.seed + 2), base);
      ctx.stroke();
    }

    // bugs
    for (const b of this.bugs) {
      const bx = b.x + 10 - cam;
      if (bx < -20 || bx > W + 20) continue;
      const by = MID + Math.sin(this.t * 3 + b.phase) * 18;
      const wig = Math.sin(this.t * 22 + b.phase) * 2;
      ctx.strokeStyle = c.text; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let k = -1; k <= 1; k++) {
        ctx.moveTo(bx + k * 5, by); ctx.lineTo(bx + k * 6 + wig, by - 10);
        ctx.moveTo(bx + k * 5, by); ctx.lineTo(bx + k * 6 - wig, by + 10);
      }
      ctx.moveTo(bx - 9, by - 2); ctx.lineTo(bx - 14, by - 7);
      ctx.moveTo(bx - 9, by + 2); ctx.lineTo(bx - 14, by + 7);
      ctx.stroke();
      ctx.fillStyle = c.text;
      ctx.beginPath(); ctx.ellipse(bx, by, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c.accent;
      ctx.beginPath(); ctx.arc(bx - 6, by - 2, 1.6, 0, 7); ctx.arc(bx - 6, by + 2, 1.6, 0, 7); ctx.fill();
    }

    // ink drops
    for (const k of this.ink) {
      if (k.got) continue;
      const kx = k.x - cam;
      if (kx < -10 || kx > W + 10) continue;
      const ky = k.y + Math.sin(this.t * 4 + k.x) * 2;
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.moveTo(kx, ky - 8);
      ctx.quadraticCurveTo(kx + 6, ky - 1, kx + 5, ky + 2);
      ctx.arc(kx, ky + 2, 5, 0, Math.PI);
      ctx.quadraticCurveTo(kx - 6, ky - 1, kx, ky - 8);
      ctx.fill();
    }

    // particles
    for (const p of this.parts) {
      ctx.globalAlpha = Math.min(1, p.life * 2.5);
      ctx.fillStyle = p.ink ? c.accent : c.text;
      ctx.beginPath(); ctx.arc(p.x - cam, p.y, p.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (this.state !== 'dead' || this.deadT < 0.05) this.drawPip(ctx, c, j);

    // floating points
    ctx.textAlign = 'center';
    for (const f of this.floats) {
      ctx.globalAlpha = Math.min(1, f.life * 2);
      ctx.fillStyle = f.big ? c.accent : c.text;
      ctx.font = `700 ${f.big ? 12 : 10}px ${c.mono}`;
      ctx.fillText(f.text, f.x - cam, f.y - (1 - f.life) * 14);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';

    // HUD
    ctx.fillStyle = c.text;
    ctx.font = `700 13px ${c.mono}`;
    ctx.fillText(String(this.score), 8, 15);
    if (this.combo > 1 && this.state === 'run') {
      ctx.fillStyle = c.accent;
      ctx.fillText(`×${this.combo}`, 8 + ctx.measureText(String(this.score)).width + 8, 15);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = c.muted;
    ctx.font = `400 9px ${c.mono}`;
    ctx.fillText(`${(this.speed / SPEED0).toFixed(1)}× SPEED`, W - 8, 14);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  drawPip(ctx, c, j) {
    const cx = PX + PIP / 2;
    const cy = this.py + PIP / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.rot);
    ctx.strokeStyle = c.text;
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // legs (running when on the ground)
    const step = this.grounded && this.state !== 'dead' ? Math.sin(this.phase) * 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, 8); ctx.lineTo(-4 - step, 12);
    ctx.moveTo(4, 8); ctx.lineTo(4 + step, 12);
    // antenna
    ctx.moveTo(0, -8); ctx.quadraticCurveTo(-1 + j(5, 0.6), -13, 2, -16);
    ctx.stroke();
    ctx.fillStyle = c.accent;
    ctx.beginPath(); ctx.arc(2.5, -16.5, 2.4, 0, 7); ctx.fill();
    // body
    ctx.fillStyle = c.bg;
    ctx.beginPath();
    ctx.ellipse(j(1, 0.6), 1 + j(2, 0.6), 10.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // face
    ctx.fillStyle = c.text;
    const blink = this.state === 'idle' && Math.sin(this.t * 1.3) > 0.97;
    ctx.beginPath();
    ctx.ellipse(-3.5, 0, 1.3, blink ? 0.3 : 1.9, 0, 0, 7);
    ctx.ellipse(3.5, 0, 1.3, blink ? 0.3 : 1.9, 0, 0, 7);
    ctx.fill();
    ctx.beginPath();
    if (this.grounded) { ctx.moveTo(-2, 4); ctx.quadraticCurveTo(0, 6, 2, 4); } else { ctx.arc(0, 4.5, 1.4, 0, 7); }
    ctx.stroke();
    ctx.restore();
  }
}
