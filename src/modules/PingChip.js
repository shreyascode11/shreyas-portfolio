// =====================================================================
// PingChip — a terminal-style chip in Contact: `$ ping shreyas`.
// Clicking it copies the email address; it confirms in place, and Pip
// reacts. Its own chunk + styles (keeps first-load HTML unchanged).
// =====================================================================
import '../styles/ping.css';
import { copyText, toast } from './Toast.js';

const COPY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
const CHECK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 6 9 17l-5-5"/></svg>';

/**
 * @param {Element} after   the chip goes right after this element
 * @param {string} email
 * @param {(kind: string) => void} [onCopied]
 */
export function mountPingChip(after, email, onCopied) {
  if (!after) return;
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'ping';
  chip.dataset.reveal = '';
  chip.setAttribute('aria-label', `ping shreyas: copy email address (${email})`);
  const idle = `<span class="ping__prompt" aria-hidden="true">$</span><span class="ping__cmd">ping shreyas</span><span class="ping__icon">${COPY_ICON}</span>`;
  chip.innerHTML = idle;
  let timer;
  chip.addEventListener('click', async () => {
    const ok = await copyText(email);
    if (!ok) { toast(`Couldn’t copy — ${email}`); return; }
    chip.classList.add('is-copied');
    chip.innerHTML = `<span class="ping__prompt" aria-hidden="true">$</span><span class="ping__cmd">email copied</span><span class="ping__icon">${CHECK_ICON}</span>`;
    toast('Email copied — say hi!');
    onCopied?.('email');
    clearTimeout(timer);
    timer = setTimeout(() => { chip.classList.remove('is-copied'); chip.innerHTML = idle; }, 2200);
  });
  after.insertAdjacentElement('afterend', chip);
}
