// =====================================================================
// Dock — a thumb-reachable navigation pill for phones.
//
// On small screens the header's links are hidden behind the burger,
// up in the corner. The dock floats at the bottom instead: four links,
// the current section highlighted, hidden over the hero (which has its
// own buttons), tucking away as you scroll down and returning as you
// scroll up. Desktop never sees it (CSS hides it above 760px).
//
// Loaded on demand (its own chunk and styles), so it costs nothing on
// first load.
// =====================================================================
import '../styles/dock.css';

const ITEMS = [
  { href: '#work', label: 'Work' },
  { href: '#stack', label: 'Stack' },
  { href: '#journey', label: 'Journey' },
  { href: '#contact', label: 'Say hi' }
];

export class Dock {
  /**
   * @param {Object} o
   * @param {(el: Element) => void} o.goTo   section navigation (wipe / jump)
   * @param {boolean} [o.reducedMotion]
   */
  constructor({ goTo, reducedMotion = false }) {
    this.goTo = goTo;
    this.el = document.createElement('nav');
    this.el.className = 'dock';
    this.el.setAttribute('aria-label', 'Sections');
    if (reducedMotion) this.el.classList.add('is-still');
    this.el.innerHTML = ITEMS.map(
      (i) => `<a class="dock__link mono" href="${i.href}">${i.label}</a>`
    ).join('');
    document.body.appendChild(this.el);
    document.documentElement.classList.add('has-dock');

    this.links = [...this.el.querySelectorAll('.dock__link')];
    this.el.addEventListener('click', (e) => {
      const a = e.target.closest('.dock__link');
      if (!a) return;
      const target = document.querySelector(a.getAttribute('href'));
      if (!target) return;
      e.preventDefault();
      this.goTo(target);
    });

    this.watchSections();
    this.watchScroll();
  }

  /** Highlight the section in the middle of the screen. */
  watchSections() {
    // every section, so About / Freelance / Awards clear the highlight
    const sections = [...document.querySelectorAll('main > section[id]')];
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const id = `#${entry.target.id}`;
        this.links.forEach((l) => {
          if (l.getAttribute('href') === id) l.setAttribute('aria-current', 'true');
          else l.removeAttribute('aria-current');
        });
      }
    }, { rootMargin: '-45% 0px -50% 0px' });
    sections.forEach((s) => io.observe(s));
  }

  /** Hidden over the hero; down hides it, up brings it back. */
  watchScroll() {
    let lastY = window.scrollY;
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = window.scrollY;
      const pastHero = y > window.innerHeight * 0.6;
      const dy = y - lastY;
      if (!pastHero) this.setShown(false);
      else if (dy < -4) this.setShown(true);
      else if (dy > 6 && !this.el.contains(document.activeElement)) this.setShown(false);
      lastY = y;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
    update();
  }

  setShown(on) {
    if (on === this.shown) return;
    this.shown = on;
    this.el.classList.toggle('is-shown', on);
    // Hidden links mustn't be tab stops
    this.links.forEach((l) => (on ? l.removeAttribute('tabindex') : l.setAttribute('tabindex', '-1')));
    document.documentElement.classList.toggle('dock-shown', on);
  }
}
