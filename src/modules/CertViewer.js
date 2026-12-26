// =====================================================================
// Certificate viewer — opens a certificate's preview in a <dialog>
// instead of a new tab. ← / → (or swipe, or the arrow buttons) browse the
// rest; "Open original" links the real file. Loaded on first click.
// =====================================================================
import '../styles/certs.css';

// Lucide icons (ISC)
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
const ICON = {
  close: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'),
  prev: svg('<path d="m15 18-6-6 6-6"/>'),
  next: svg('<path d="m9 18 6-6-6-6"/>')
};

export class CertViewer {
  /**
   * @param {Array<{name, issuer, period, rank, desc, url, thumb}>} items
   * @param {{ onOpen?: () => void, onClose?: () => void }} [o]
   */
  constructor(items, { onOpen, onClose } = {}) {
    Object.assign(this, { items, onOpen, onClose, i: 0 });
    const d = document.createElement('dialog');
    d.className = 'cv';
    d.setAttribute('data-lenis-prevent', '');
    d.setAttribute('aria-labelledby', 'cv-name');
    d.innerHTML = `
      <div class="cv__panel" data-lenis-prevent>
        <div class="cv__head">
          <span class="cv__count mono" data-cv-count aria-live="polite"></span>
          <button class="cv__btn" type="button" data-cv-close aria-label="Close">${ICON.close}</button>
        </div>
        <div class="cv__stage" data-cv-stage>
          <picture>
            <source type="image/avif" data-cv-avif sizes="(max-width: 600px) 100vw, 56rem" />
            <source type="image/webp" data-cv-webp sizes="(max-width: 600px) 100vw, 56rem" />
            <img data-cv-img alt="" decoding="async" />
          </picture>
          <button class="cv__btn cv__nav cv__nav--prev" type="button" data-cv-prev aria-label="Previous certificate">${ICON.prev}</button>
          <button class="cv__btn cv__nav cv__nav--next" type="button" data-cv-next aria-label="Next certificate">${ICON.next}</button>
        </div>
        <div class="cv__foot">
          <p class="cv__meta mono"><span class="cert__rank" data-cv-rank></span><span data-cv-issuer></span></p>
          <h2 class="cv__name" id="cv-name" data-cv-name></h2>
          <p class="cv__desc" data-cv-desc></p>
          <div class="cert__links"><a class="cert__link mono" data-cv-orig target="_blank" rel="noopener noreferrer">Open original ↗</a></div>
        </div>
      </div>`;
    document.body.appendChild(d);
    this.d = d;
    const $ = (s) => d.querySelector(s);
    this.el = {
      count: $('[data-cv-count]'), stage: $('[data-cv-stage]'), avif: $('[data-cv-avif]'), webp: $('[data-cv-webp]'),
      img: $('[data-cv-img]'), prev: $('[data-cv-prev]'), next: $('[data-cv-next]'), rank: $('[data-cv-rank]'),
      issuer: $('[data-cv-issuer]'), name: $('[data-cv-name]'), desc: $('[data-cv-desc]'), orig: $('[data-cv-orig]')
    };
    $('[data-cv-close]').addEventListener('click', () => d.close());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => {
      this.onClose?.();
      this.opener?.focus({ preventScroll: true });
    });
    this.el.prev.addEventListener('click', () => this.show(this.i - 1));
    this.el.next.addEventListener('click', () => this.show(this.i + 1));
    this.el.img.addEventListener('load', () => this.el.stage.classList.remove('is-loading'));
    d.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); this.show(this.i - 1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); this.show(this.i + 1); }
    });
    // swipe to browse on touch screens
    let x0 = null;
    this.el.stage.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') x0 = e.clientX; });
    this.el.stage.addEventListener('pointerup', (e) => {
      if (x0 == null) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > 50) this.show(this.i + (dx < 0 ? 1 : -1));
    });
  }

  /** @param {number} i  @param {HTMLElement} [opener] focus returns here on close */
  open(i, opener) {
    this.opener = opener;
    this.show(i);
    if (!this.d.open) this.d.showModal();
    this.onOpen?.();
    this.el.next.focus({ preventScroll: true });
  }

  show(i) {
    const n = this.items.length;
    if (i < 0 || i >= n) return;
    this.i = i;
    const c = this.items[i];
    const base = `/assets/certs/thumbs/${c.thumb}`;
    const set = (ext) => `${base}-640.${ext} 640w, ${base}-1200.${ext} 1200w`;
    this.el.stage.classList.add('is-loading');
    this.el.avif.srcset = set('avif');
    this.el.webp.srcset = set('webp');
    this.el.img.src = `${base}-1200.webp`;
    this.el.img.alt = `Certificate: ${c.name}, from ${c.issuer}`;
    if (this.el.img.complete) this.el.stage.classList.remove('is-loading');
    this.el.count.textContent = `${i + 1} / ${n}`;
    this.el.rank.textContent = c.rank;
    this.el.issuer.textContent = `${c.issuer} · ${c.period}`;
    this.el.name.textContent = c.name;
    this.el.desc.textContent = c.desc;
    this.el.orig.href = c.url;
    this.el.orig.setAttribute('aria-label', `Open the original certificate file: ${c.name} (opens in a new tab)`);
    this.el.prev.disabled = i === 0;
    this.el.next.disabled = i === n - 1;
    // focus can't stay on a button that just became disabled
    if (document.activeElement?.disabled) (i === 0 ? this.el.next : this.el.prev).focus({ preventScroll: true });
  }
}
