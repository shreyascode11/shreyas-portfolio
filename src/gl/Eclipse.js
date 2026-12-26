// =====================================================================
// Eclipse — the closing shot. The hero opens on a moon-rock; here it
// comes back and rises behind the SHREYAS wordmark as the page ends,
// covering the sun so only the corona burns around it. In day view it
// is the sun itself.
//
// The rise follows the scroll; the corona ignites near the top of it.
// The bright bead on the rim follows the cursor (or drifts by itself),
// and moving the cursor stirs the streamers.
//
// Plain WebGL, one quad: three.js would be 120 KB for nothing here.
// Rendered only while on screen (main.js). `still`: drawn once, risen.
// =====================================================================
import '../styles/eclipse.css';
import { eclipseVertex, eclipseFragment } from '../shaders/eclipse.js';

const UNIFORMS = ['uRes', 'uCentre', 'uRadius', 'uTime', 'uIgnite', 'uPointer', 'uHeat', 'uDay', 'uAccent', 'uGlow', 'uHot', 'uBg'];

const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rgb = (hex) => [16, 8, 0].map((s) => ((parseInt(hex.slice(1), 16) >> s) & 255) / 255);

export class Eclipse {
  /**
   * @param {HTMLElement} root the .finale element
   * @param {Object} [o]
   * @param {boolean} [o.isTouch] fewer pixels, no cursor
   * @param {boolean} [o.still]   one static frame (reduced motion, lite devices)
   */
  constructor(root, { isTouch = false, still = false } = {}) {
    this.root = root;
    this.still = still;
    this.maxDpr = isTouch ? 1.25 : 1.5;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'eclipse';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.gl = this.canvas.getContext('webgl', { alpha: true, antialias: false, depth: false });
    if (!this.gl) return;
    root.prepend(this.canvas);

    this.rise = still ? 1 : 0;
    this.heat = 0;
    this.heatTarget = 0;
    this.pointer = { x: -0.6, y: 0.8 };
    this.cursor = null; // last cursor position, client px

    this.build();
    this.readColors();
    this.resize();

    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.build();
      this.resize();
    });
    // Redrawn at once, so the theme's circular wipe snapshots the new look
    window.addEventListener('themechange', () => {
      this.readColors();
      this.draw();
    });
    if (!isTouch && !still) {
      window.addEventListener('pointermove', (e) => {
        if (this.cursor) {
          const speed = Math.hypot(e.clientX - this.cursor.x, e.clientY - this.cursor.y) / 60;
          this.heatTarget = Math.min(1, Math.max(this.heatTarget, speed));
        }
        this.cursor = { x: e.clientX, y: e.clientY };
      }, { passive: true });
    }
  }

  build() {
    const gl = this.gl;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, eclipseVertex], [gl.FRAGMENT_SHADER, eclipseFragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
      this.canvas.remove();
      throw new Error(gl.getProgramInfoLog(program) || 'Eclipse shader failed');
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)]));
  }

  readColors() {
    const css = getComputedStyle(document.documentElement);
    const token = (name, fallback) => {
      const v = css.getPropertyValue(name).trim();
      return rgb(/^#[\da-f]{6}$/i.test(v) ? v : fallback);
    };
    this.day = document.documentElement.dataset.theme === 'light' ? 1 : 0;
    this.colors = {
      uAccent: this.day ? token('--accent-bright', '#ff4b00') : token('--accent', '#ff5c1a'),
      uGlow: rgb('#ffb38a'), // the hero blob's warm highlight
      uHot: rgb('#edede6'),
      uBg: token('--bg', '#0e0e0c')
    };
  }

  resize() {
    if (!this.gl || this.lost) return;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.w = w;
    this.h = h;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.maxDpr);
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    // Wide enough to frame the middle letters, never taller than its stage
    this.radius = Math.min(w * (w < 700 ? 0.4 : 0.33), this.root.clientHeight * 0.8);
    this.draw();
  }

  /** @param {number} time seconds since start */
  update(time) {
    if (!this.w || this.lost) return;
    this.time = time;

    // 0 as the stage enters from below, 1 once its foot is on screen
    const stage = this.root.getBoundingClientRect();
    const progress = smooth(0.2, 1, (innerHeight - stage.top) / stage.height);
    this.rise += (progress - this.rise) * 0.08;

    // The bead leans toward the cursor, or wanders along the top of the rim
    let x = Math.sin(time * 0.16) * 0.8;
    let y = 0.75;
    if (this.cursor) {
      x = (this.cursor.x - this.w / 2) / this.radius;
      y = (stage.bottom - this.cursor.y) / this.radius - this.centreY();
    }
    const l = Math.hypot(x, y) || 1;
    this.pointer.x += (x / l - this.pointer.x) * 0.06;
    this.pointer.y += (y / l - this.pointer.y) * 0.06;
    this.heatTarget *= 0.95;
    this.heat += (this.heatTarget - this.heat) * 0.06;

    this.draw();
  }

  /** Disc centre above the stage's foot, in radii. */
  centreY() {
    return -1.1 + this.rise * 1.08;
  }

  draw() {
    if (!this.w || this.lost) return;
    const { gl, u, dpr } = this;
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform2f(u.uCentre, (this.w / 2) * dpr, this.centreY() * this.radius * dpr);
    gl.uniform1f(u.uRadius, this.radius * dpr);
    gl.uniform1f(u.uTime, this.time ?? 12);
    gl.uniform1f(u.uIgnite, 0.12 + 0.88 * smooth(0.55, 1, this.rise));
    gl.uniform2f(u.uPointer, this.pointer.x, this.pointer.y);
    gl.uniform1f(u.uHeat, this.heat);
    gl.uniform1f(u.uDay, this.day);
    for (const [name, c] of Object.entries(this.colors)) gl.uniform3f(u[name], ...c);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
