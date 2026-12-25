// =====================================================================
// Now — the "currently" card in About (data: `now` in profile.js).
// Its own chunk + styles, rendered at boot (behind the intro), so the
// first-load HTML doesn't grow.
// =====================================================================
import '../styles/now.css';
import '../styles/journey.css'; // Journey badges ride along (also below the fold)

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function renderNow(el, now) {
  const rows = (now?.rows ?? []).filter((r) => r.text && r.text.trim());
  if (!el || !rows.length) return;
  el.innerHTML = `
    <p class="now__head mono"><span class="now__dot" aria-hidden="true"></span>Currently${now.updated ? ` <span class="now__when">· updated ${esc(now.updated)}</span>` : ''}</p>
    <dl class="now__rows">
      ${rows.map((r) => `<div class="now__row"><dt class="now__label mono">${esc(r.label)}</dt><dd class="now__text">${esc(r.text)}</dd></div>`).join('')}
    </dl>`;
}
