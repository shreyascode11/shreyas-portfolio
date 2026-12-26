// =====================================================================
// Hideout — Pip's seven friends live behind the closing SHREYAS
// wordmark, one per letter. They peek over the S, sit in the crook of
// the H, look out through the bowl of the R and the window of the A…
//
//   • they watch the cursor, and duck when it comes too close
//   • quick visitors can catch one (click / tap): it leaps out and
//     dances on top of its letter
//   • every duck makes them a little braver, so everyone is catchable
//   • with all seven out they do a wave, then hide again
//
// Hiding places are given in cap-heights and measured against the real
// text, so they hold at any size. Each friend is clipped at an edge that
// lies behind its letter; the letters themselves cover the rest.
//
// Decorative (aria-hidden). `update(time)` runs on the shared ticker,
// only while on screen (main.js). `still`: everyone just peeks out.
// =====================================================================
import '../styles/hideout.css';
import { toast } from './Toast.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- the drawings (viewBox 120, same hand as Pip) --------------------
const EYES = `
  <g class="f-eyes">
    <ellipse class="f-solid" cx="51" cy="57" rx="4" ry="5.4" />
    <ellipse class="f-solid" cx="69" cy="57" rx="4" ry="5.4" />
  </g>`;
const ANTENNA = '<g class="f-top"><path d="M61 34 q-4 -11 3 -20" /><circle class="f-bulb" cx="65" cy="12" r="5.2" /></g>';

/** @param {{top?: string, eyes?: string, over?: string}} look */
const drawing = ({ top = ANTENNA, eyes = EYES, over = '' }) => `
<svg class="friend__svg" viewBox="0 0 120 120" focusable="false">
  <g filter="url(#friend-boil)">
    <path d="M50 88 q-1 8 -5 14 l-6 1" />
    <path d="M70 88 q1 8 5 14 l6 1" />
    ${top}
    <path class="f-arm f-arm--l" d="M32 64 q-9 3 -14 -4" />
    <path class="f-arm f-arm--r" d="M88 64 q9 3 14 -4" />
    <path class="f-body" d="M60 33 C79 32 90 45 90 62 C91 80 77 92 60 91 C42 92 29 80 30 62 C30 45 41 33.5 60 33 Z" />
    <path class="f-hatch" d="M39 76 l5 -4 M43 82 l7 -5" />
    ${eyes}
    <path class="f-cheek" d="M40 67 h5 M75 67 h5" />
    <path class="f-smile" d="M55 69 q5 5 10 0" />
    <ellipse class="f-solid f-gasp" cx="60" cy="72" rx="3.4" ry="4.2" />
    ${over}
  </g>
</svg>`;

// ---- who hides where -------------------------------------------------
// Along the letter: `at` / `perch` are fractions of its ink width (where
// it peeks, where it dances). Down from the cap line, in cap-heights:
// `face` is the face's height when peeking, `sill` the edge it ducks
// below. `size` is the drawing's size, `tilt` in degrees.
const FRIENDS = [
  { // S: a sprout, peeking over the curve
    at: 0.5, face: -0.075, sill: 0.1, size: 0.64, tilt: -7, perch: 0.5,
    look: { top: '<g class="f-top"><path d="M60 34 q-1 -8 0 -14" /><path class="f-bulb" d="M60 21 q-15 1 -16 -12 q14 -1 16 12 Z" /><path class="f-bulb" d="M60 21 q13 -2 13 -14 q-13 1 -13 14 Z" /></g>' }
  },
  { // H: headphones on, sitting on the crossbar
    at: 0.5, face: 0.27, sill: 0.5, size: 0.62, tilt: 0, perch: 0.125,
    look: { top: '<path class="f-top" d="M31 56 C30 18 90 18 89 56" />', over: '<ellipse class="f-bulb" cx="30" cy="61" rx="6" ry="10" /><ellipse class="f-bulb" cx="90" cy="61" rx="6" ry="10" />' }
  },
  { // R: glasses, at the round window
    at: 0.5, face: 0.33, sill: 0.53, size: 0.66, tilt: 0, perch: 0.42,
    look: { over: '<path d="M60 57 h-1 M39 55 l-7 -3 M81 55 l7 -3" /><circle cx="50" cy="57" r="10" /><circle cx="70" cy="57" r="10" />' }
  },
  { // E: a woolly hat, over the top edge
    at: 0.52, face: -0.075, sill: 0.09, size: 0.64, tilt: 6, perch: 0.5,
    look: { top: '', over: '<g class="f-top"><path class="f-body" d="M37 38 C38 10 82 10 83 38 Z" /><path class="f-body" d="M34 34 h52 q3 5 0 10 h-52 q-3 -5 0 -10 Z" /><circle class="f-bulb" cx="60" cy="13" r="7" /></g>' }
  },
  { // Y: two antennae, lounging in the fork
    at: 0.5, face: 0.02, sill: 0.46, size: 0.62, tilt: 0, perch: 0.88,
    look: { top: '<g class="f-top"><path d="M50 35 q-3 -11 -10 -17 M70 35 q3 -11 10 -17" /><circle class="f-bulb" cx="38" cy="16" r="5" /><circle class="f-bulb" cx="82" cy="16" r="5" /></g>' }
  },
  { // A: one big eye in the triangle, naturally
    at: 0.5, face: 0.47, sill: 0.68, size: 0.52, tilt: 0, perch: 0.5,
    look: { eyes: '<ellipse class="f-body" cx="60" cy="55" rx="14" ry="13" /><g class="f-eyes f-eyes--one"><circle class="f-solid" cx="60" cy="55" r="7" /><circle class="f-shine" cx="62.5" cy="52.5" r="2.2" /></g>' }
  },
  { // S: a crown, for the last one
    at: 0.5, face: -0.075, sill: 0.1, size: 0.64, tilt: 7, perch: 0.5,
    look: { top: '', over: '<path class="f-top f-bulb" d="M42 38 L39 17 L51 27 L60 12 L69 27 L81 17 L78 38 Q60 32 42 38 Z" />' }
  }
];

const FACE_Y = 62 / 120; // the drawing's own proportions
const FEET_Y = 103 / 120;
const LEAP_S = 0.75;
const WAVE_S = 7;        // how long the full line-up stays out

export class Hideout {
  /**
   * @param {HTMLElement} root the .finale element
   * @param {Object} [o]
   * @param {boolean} [o.isTouch]
   * @param {boolean} [o.still]   nobody moves (reduced motion, lite devices)
   */
  constructor(root, { isTouch = false, still = false } = {}) {
    this.root = root;
    this.still = still;
    this.text = root.querySelector('[data-wordmark]');
    this.cursor = null;
    this.time = 0;
    this.openAt = null;  // when the first ones may appear
    this.partyUntil = 0;

    const layer = document.createElement('div');
    layer.className = 'hideout';
    layer.innerHTML = `
      <svg width="0" height="0" style="position:absolute" focusable="false"><defs>
        <filter id="friend-boil" x="-15%" y="-15%" width="130%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="1" />
          <feDisplacementMap in="SourceGraphic" scale="3.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs></svg>
      ${FRIENDS.map((f) => `<div class="friend">${drawing(f.look)}</div>`).join('')}`;
    root.prepend(layer);
    this.boil = isTouch || still ? null : layer.querySelector('feTurbulence');

    this.friends = [...layer.querySelectorAll('.friend')].map((el, i) => ({
      ...FRIENDS[i],
      el,
      svg: el.querySelector('.friend__svg'),
      eyes: el.querySelector('.f-eyes'),
      top: el.querySelector('.f-top'),
      arms: el.querySelectorAll('.f-arm'),
      phase: i * 0.9,
      state: 'hidden',  // hidden | peek | up | startled | out
      until: 0,
      show: still ? 1 : 0, // 0 ducked, 1 in full view; springs toward `goal`
      vel: 0,
      ducks: 0,
      gaze: { x: 0, y: 0 },
      blinkAt: rand(1, 5)
    }));

    // Fires at once, then whenever the word is refitted (resize, font load)
    new ResizeObserver(() => this.measure()).observe(this.text);

    if (still) return;
    if (!isTouch) {
      window.addEventListener('pointermove', (e) => {
        this.cursor = { x: e.clientX, y: e.clientY };
      }, { passive: true });
    }
    // The letters lie on top, so work out who was hit from the position
    root.addEventListener('pointerdown', (e) => this.tryCatch(e.clientX, e.clientY));
  }

  /** Read where the real letters sit and lay out the hiding places. */
  measure() {
    const { text, root } = this;
    if (!root.clientWidth) return;
    const style = getComputedStyle(text);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const cap = ctx.measureText('H').actualBoundingBoxAscent;
    const ascent = ctx.measureText('H').fontBoundingBoxAscent;
    this.cap = cap;

    // Offsets ignore the wordmark's own reveal transform
    const live = text.getBoundingClientRect();
    const range = document.createRange();
    const node = text.firstChild;
    this.friends.forEach((f, i) => {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect();
      const ink = ctx.measureText(node.data[i]);
      const left = text.offsetLeft + (r.left - live.left) - ink.actualBoundingBoxLeft;
      const width = ink.actualBoundingBoxLeft + ink.actualBoundingBoxRight;
      const capY = text.offsetTop + (r.top - live.top) + ascent - cap;

      f.px = f.size * cap;
      // The clip box: tall and wide enough for the whole drawing
      f.box = { x: left + width * f.at - cap * 0.6, y: capY - cap, w: cap * 1.2, h: cap * (1 + f.sill) };
      Object.assign(f.el.style, {
        left: `${f.box.x}px`, top: `${f.box.y}px`, width: `${f.box.w}px`, height: `${f.box.h}px`
      });
      f.svg.style.width = f.svg.style.height = `${f.px}px`;
      f.svg.classList.add('is-placed');

      // Everything below is the drawing's top-left corner inside that box
      f.homeX = cap * 0.6 - f.px / 2;
      f.upY = cap * (1 + f.face) - f.px * FACE_Y;
      f.downY = f.box.h;
      f.perchX = left + width * f.perch - f.px / 2 - f.box.x;
      f.perchY = cap - f.px * FEET_Y;
      this.place(f);
    });
  }

  /** Screen position of a friend's face. */
  faceOf(f, stage) {
    return {
      x: stage.left + f.box.x + f.x + f.px / 2,
      y: stage.top + f.box.y + f.y + f.px * FACE_Y
    };
  }

  tryCatch(x, y) {
    if (!this.cap || this.partyUntil) return;
    const stage = this.root.getBoundingClientRect();
    const reach = Math.max(this.cap * 0.3, 26);
    const hit = this.friends
      .filter((f) => f.state !== 'out' && f.show > 0.4)
      .map((f) => ({ f, d: Math.hypot(this.faceOf(f, stage).x - x, this.faceOf(f, stage).y - y) }))
      .sort((a, b) => a.d - b.d)[0];
    if (!hit || hit.d > reach) return;

    const { f } = hit;
    f.state = 'out';
    f.leapAt = this.time;
    f.from = { x: f.x, y: f.y };
    f.el.classList.add('is-out');
    f.el.classList.remove('is-startled');

    const left = this.friends.filter((o) => o.state !== 'out').length;
    if (left) toast(`Found one! ${left} still hiding`);
    else {
      this.partyUntil = this.time + LEAP_S + WAVE_S;
      toast('You found all seven!', 4000);
    }
  }

  /** @param {number} time seconds since start */
  update(time) {
    const dt = Math.min(time - this.time, 0.05);
    this.time = time;
    if (!this.cap) return;

    const stage = this.root.getBoundingClientRect();
    // Wait for the letters to be up before anyone looks out from behind
    if (this.openAt === null) {
      if (innerHeight - stage.top < stage.height * 0.7) return;
      this.openAt = time + 0.9;
      this.friends.forEach((f) => (f.until = this.openAt + rand(0, 1.6)));
    }

    if (this.boil && time - (this.boiledAt ?? 0) > 0.16) {
      this.boiledAt = time;
      this.seed = ((this.seed ?? 1) % 6) + 1;
      this.boil.setAttribute('seed', this.seed);
    }

    // Everyone out and the wave is over: back to hiding
    if (this.partyUntil && time > this.partyUntil) {
      this.partyUntil = 0;
      for (const f of this.friends) {
        f.state = 'hidden';
        f.until = time + rand(1.2, 3);
        f.show = 0;
        f.vel = 0;
        f.ducks = 0;
        f.leaveAt = time;
      }
    }

    for (const f of this.friends) {
      if (f.state === 'out') this.dance(f, time);
      else if (f.leaveAt) this.leave(f, time);
      else this.hide(f, time, dt, stage);
      this.express(f, time, stage);
      this.place(f);
    }
  }

  /** Peeking, watching and ducking. */
  hide(f, time, dt, stage) {
    const face = { x: stage.left + f.box.x + this.cap * 0.6, y: stage.top + f.box.y + f.upY + f.px * FACE_Y };
    const near = this.cursor && Math.hypot(this.cursor.x - face.x, this.cursor.y - face.y) < this.cap * 0.55;

    if (f.state === 'hidden' && time > f.until && !near) {
      f.state = 'peek'; // first just the top of the head, to check
      f.until = time + rand(0.35, 0.8);
    } else if (f.state === 'peek' && time > f.until) {
      f.state = 'up';
      f.until = time + rand(4, 10);
    } else if ((f.state === 'up' || f.state === 'peek') && near) {
      f.state = 'startled';
      f.el.classList.add('is-startled');
      f.vel += 3; // jumps
      f.until = time + rand(0.45, 0.7) + f.ducks * 0.15;
    } else if ((f.state === 'startled' || f.state === 'up') && time > f.until) {
      if (f.state === 'startled') f.ducks += 1;
      f.state = 'hidden';
      f.el.classList.remove('is-startled');
      f.until = time + rand(0.8, 2.2);
    }

    const goal = { hidden: 0, peek: 0.45, up: 1, startled: 1.04 }[f.state];
    const stiffness = f.state === 'hidden' ? 420 : 150;
    f.vel += ((goal - f.show) * stiffness - f.vel * (f.state === 'hidden' ? 40 : 15)) * dt;
    f.show += f.vel * dt;
    if (f.show < 0) { f.show = 0; f.vel = 0; }
    f.x = f.homeX;
    f.y = f.downY + (f.upY - f.downY) * f.show;
    f.angle = f.tilt * Math.min(f.show, 1) + (f.state === 'up' ? Math.sin(time * 1.3 + f.phase) * 2.5 : 0);
  }

  /** Caught: a somersault up onto the letter, then dancing. */
  dance(f, time) {
    const t = clamp((time - f.leapAt) / LEAP_S, 0, 1);
    const ease = 1 - (1 - t) ** 2;
    f.x = f.from.x + (f.perchX - f.from.x) * ease;
    f.y = f.from.y + (f.perchY - f.from.y) * ease - Math.sin(t * Math.PI) * this.cap * 0.32;
    f.angle = f.tilt * (1 - t) + ease * 360;
    if (t < 1) return;
    if (this.partyUntil) {
      // the wave: one hop runs along the word
      const hop = Math.max(0, Math.sin(time * 5 - this.friends.indexOf(f) * 0.75));
      f.y -= hop ** 2 * this.cap * 0.2;
      f.angle = 0;
    } else {
      const beat = time * 6 + f.phase;
      f.y -= Math.abs(Math.sin(beat)) * this.cap * 0.045;
      f.angle = Math.sin(beat) * 7;
    }
  }

  /** After the party: hop off the letter, back down behind it. */
  leave(f, time) {
    const t = clamp((time - f.leaveAt) / 0.6, 0, 1);
    f.x = f.perchX + (f.homeX - f.perchX) * t;
    f.y = f.perchY + (f.downY - f.perchY) * t * t - Math.sin(t * Math.PI) * this.cap * 0.18;
    f.angle = 0;
    // Once past the edge the clip can hide it again
    if (t > 0.55) f.el.classList.remove('is-out');
    if (t === 1) f.leaveAt = 0;
  }

  /** Eyes on the cursor, blinks, arms and whatever is on its head. */
  express(f, time, stage) {
    const out = f.state === 'out';
    let gx = Math.sin(time * 0.7 + f.phase * 2);
    let gy = Math.sin(time * 0.5 + f.phase) * 0.5;
    if (this.cursor) {
      const face = this.faceOf(f, stage);
      const dx = this.cursor.x - face.x;
      const dy = this.cursor.y - face.y;
      const l = Math.max(Math.hypot(dx, dy), this.cap * 0.4);
      gx = dx / l;
      gy = dy / l;
    }
    f.gaze.x += (gx - f.gaze.x) * 0.15;
    f.gaze.y += (gy - f.gaze.y) * 0.15;
    if (time > f.blinkAt + 0.12) f.blinkAt = time + rand(1.8, 5);
    const lid = time > f.blinkAt ? 0.12 : f.state === 'startled' ? 1.25 : 1;
    f.eyes.style.transform = `translate(${(f.gaze.x * 4).toFixed(2)}px, ${(f.gaze.y * 3.4).toFixed(2)}px) scaleY(${lid})`;

    const up = out || f.state === 'startled';
    const swing = out ? Math.sin(time * 12 + f.phase) * 22 : Math.sin(time * 2 + f.phase) * 6;
    f.arms[0].style.transform = `rotate(${(up ? 38 : 0) + swing}deg)`;
    f.arms[1].style.transform = `rotate(${(up ? -38 : 0) + swing}deg)`;
    f.top.style.transform = `rotate(${(Math.sin(time * 2.4 + f.phase) * 4 - clamp(f.vel, -4, 4) * 1.5).toFixed(2)}deg)`;
  }

  place(f) {
    if (f.x === undefined || this.still) {
      f.x = f.homeX;
      f.y = this.still ? f.upY : f.downY;
      f.angle = f.tilt;
    }
    f.svg.style.transform = `translate(${f.x.toFixed(2)}px, ${f.y.toFixed(2)}px) rotate(${f.angle.toFixed(2)}deg)`;
  }
}
