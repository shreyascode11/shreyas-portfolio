// =====================================================================
// Echo — the closing SHREYAS wordmark, repeated behind itself as line
// art and receding to a vanishing point, like a name shouted down a
// corridor.
//
// The vanishing point follows the cursor (or wanders by itself), and
// every copy hears about it a little later than the one in front, so
// the stack bends like a ribbon. An orange pulse runs through it from
// the back to the front. The stack unfolds as the page's end scrolls in.
//
// Plain canvas 2D. Each copy is filled with the page colour before it
// is outlined, so near copies hide the ones behind and it reads as a
// solid. Letters are placed from the real text's own layout, so the
// kerning matches. Rendered only while on screen (main.js).
// `still`: drawn once, unfolded.
// =====================================================================
import '../styles/echo.css';

const STEP = 0.1;        // depth between copies
const LAG = 1.6;         // frames each copy trails the one in front
const PULSE_EVERY = 4.5; // seconds

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c) => `rgb(${c.map(Math.round).join(',')})`;

export class Echo {
  /**
   * @param {HTMLElement} root the .finale element
   * @param {Object} [o]
   * @param {boolean} [o.isTouch] fewer copies, no cursor
   * @param {boolean} [o.still]   one static frame (reduced motion, lite devices)
   */
  constructor(root, { isTouch = false, still = false } = {}) {
    this.root = root;
    this.still = still;
    this.count = isTouch ? 18 : 26;
    this.maxDpr = isTouch ? 2 : 1.5; // phones draw a far smaller word
    this.text = root.querySelector('[data-wordmark]');

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'echo';
    this.ctx = this.canvas.getContext('2d');
    root.prepend(this.canvas);

    this.open = still ? 1 : 0;
    this.time = 0;
    this.cursor = null;
    // Vanishing point, -1..1 across and 0..1 up the stage. `trail` holds
    // its recent positions, newest first.
    this.aim = { x: 0.12, y: 0.85 };
    this.trail = Array.from({ length: Math.ceil(this.count * LAG) + 2 }, () => ({ ...this.aim }));

    this.readColors();
    // Fires at once, then whenever the word is refitted (resize, font load)
    new ResizeObserver(() => this.measure()).observe(this.text);
    // Redrawn at once, so the theme's circular wipe snapshots the new look
    window.addEventListener('themechange', () => {
      this.readColors();
      this.trace();
      this.draw();
    });
    if (!isTouch && !still) {
      window.addEventListener('pointermove', (e) => {
        this.cursor = { x: e.clientX, y: e.clientY };
      }, { passive: true });
    }
  }

  readColors() {
    const style = getComputedStyle(document.documentElement);
    const token = (name) => {
      const n = parseInt(style.getPropertyValue(name).trim().slice(1), 16);
      return [n >> 16, (n >> 8) & 255, n & 255];
    };
    this.bg = token('--bg');
    this.ink = token('--text');
    this.accent = token('--accent');
  }

  /** Size the canvas and read where each letter of the real word sits. */
  measure() {
    const { canvas, ctx, text } = this;
    this.w = canvas.clientWidth;
    this.h = canvas.clientHeight;
    if (!this.w || !this.h) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    canvas.width = Math.round(this.w * this.dpr);
    canvas.height = Math.round(this.h * this.dpr);

    const style = getComputedStyle(text);
    this.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.font = this.font;
    const ascent = ctx.measureText('S').fontBoundingBoxAscent;

    // Offsets ignore the reveal's transform; the canvas is centred on
    // the stage, hence the shift
    const shift = (this.w - this.root.clientWidth) / 2;
    const live = text.getBoundingClientRect();
    const range = document.createRange();
    const node = text.firstChild;
    this.letters = [...node.data].map((char, i) => {
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const r = range.getBoundingClientRect();
      this.baseline = text.offsetTop + (r.top - live.top) + ascent;
      return { char, x: text.offsetLeft + shift + (r.left - live.left) };
    });
    this.capTop = this.baseline - ctx.measureText('H').actualBoundingBoxAscent;
    // The word's ink plus room for its outline
    const pad = parseFloat(style.fontSize) * 0.05;
    const left = this.letters[0].x - pad;
    this.box = {
      x: left,
      y: this.capTop - pad,
      w: text.offsetLeft + shift + text.offsetWidth + pad - left,
      h: this.baseline - this.capTop + pad * 2
    };
    this.trace();
    this.draw();
  }

  /** @param {number} time seconds since start */
  update(time) {
    if (!this.letters) return;
    this.time = time;

    // 0 as the stage enters from below, 1 once its foot is on screen
    const stage = this.root.getBoundingClientRect();
    const progress = smooth(0.45, 1, (innerHeight - stage.top) / stage.height);
    this.open += (progress - this.open) * 0.08;

    let x = Math.sin(time * 0.35) * 0.55;
    let y = 0.8 + Math.sin(time * 0.5) * 0.15;
    if (this.cursor) {
      x = (this.cursor.x / this.w) * 2 - 1;
      y = clamp01((stage.top + this.capTop - this.cursor.y) / this.capTop);
    }
    this.aim.x += (x - this.aim.x) * 0.07;
    this.aim.y += (y - this.aim.y) * 0.07;
    const last = this.trail.pop();
    last.x = this.aim.x;
    last.y = this.aim.y;
    this.trail.unshift(last);

    this.draw();
  }

  /** How far copy `i` has shrunk toward the vanishing point. */
  scaleOf(i, open = 1) {
    return 1 / (1 + i * STEP * open);
  }

  /**
   * Trace every copy once, at the size it's shown: tracing letters this
   * big each frame is far too slow. Two images per copy: the outlined
   * word, and the orange outline the pulse fades in over it.
   */
  trace() {
    if (!this.letters) return;
    const { box, count, dpr } = this;
    const image = (scale, paint) => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(box.w * scale * dpr);
      c.height = Math.ceil(box.h * scale * dpr);
      const ctx = c.getContext('2d');
      ctx.setTransform(c.width / box.w, 0, 0, c.height / box.h, 0, 0);
      ctx.translate(-box.x, -box.y);
      ctx.font = this.font;
      ctx.lineJoin = 'round';
      paint(ctx);
      return c;
    };
    this.copies = Array.from({ length: count }, (_, n) => {
      const scale = this.scaleOf(n + 1);
      const depth = (n + 1) / count;
      const word = (ctx, color, width) => {
        // Outline first, then the fill over its inner half, so letters
        // that touch merge into one shape
        ctx.strokeStyle = css(color);
        ctx.lineWidth = (width * 2) / scale; // hairlines at any depth
        for (const l of this.letters) ctx.strokeText(l.char, l.x, this.baseline);
        ctx.fillStyle = css(this.bg);
        for (const l of this.letters) ctx.fillText(l.char, l.x, this.baseline);
      };
      const fade = (1 - depth) ** 1.2;
      return {
        plain: image(scale, (ctx) => word(ctx, mix(this.bg, this.ink, 0.07 + 0.68 * fade), 1.2)),
        hot: image(scale, (ctx) => word(ctx, mix(this.bg, this.accent, 0.3 + 0.7 * fade), 1.7))
      };
    });
  }

  draw() {
    if (!this.copies) return;
    const { ctx, box, dpr, w, count, trail } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, w, this.h);
    if (this.open < 0.004) return; // folded flat behind the word

    // The pulse starts beyond the last copy and runs past the first
    const wave = this.still ? count * 0.3 : count + 4 - ((this.time % PULSE_EVERY) / PULSE_EVERY) * (count + 8);

    for (let i = count; i >= 1; i--) {
      const at = trail[Math.min(Math.round(i * LAG), trail.length - 1)];
      const vx = w / 2 + at.x * w * 0.36;
      const vy = this.capTop * (0.62 - at.y * 0.6);
      const scale = this.scaleOf(i, this.open);
      const x = vx + (box.x - vx) * scale;
      const y = vy + (box.y - vy) * scale;
      const { plain, hot } = this.copies[i - 1];
      const heat = Math.exp(-((i - wave) ** 2) / 7);
      ctx.globalAlpha = 1;
      ctx.drawImage(plain, x, y, box.w * scale, box.h * scale);
      if (heat > 0.02) {
        ctx.globalAlpha = heat;
        ctx.drawImage(hot, x, y, box.w * scale, box.h * scale);
      }
    }
  }
}
