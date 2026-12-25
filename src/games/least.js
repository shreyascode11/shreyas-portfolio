// =====================================================================
// Least Privilege — ship an AI agent with only the access it needs.
//
// The idea behind Aegis, as a puzzle. Each round is a job for an agent
// and a set of connected tools, every permission switched ON. Each
// permission carries capabilities (reads private data, reads untrusted
// input, can send data out…). Certain combinations are attack paths —
// the same rules Aegis checks, deterministic, no AI involved. Turn off
// what the job doesn't need, keep what it does, and ship.
//   3 stars: exactly the access the job needs · 2 stars: safe, but extra
// Progress is kept in localStorage.
// =====================================================================
import './games.css';
import { icon } from './icons.js';

const STORE = 'least-privilege';
const store = {
  get() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } },
  set(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch { /* private mode */ } }
};

const CAP = {
  untrusted: 'reads untrusted input',
  private: 'reads private data',
  external: 'can send data out',
  public: 'posts publicly',
  exec: 'runs code',
  destroy: 'deletes or overwrites'
};

// An attack path exists when every capability in `needs` is held by at
// least one switched-on permission (across tools — that's the point).
const PATHS = [
  { id: 'exfil', name: 'Data exfiltration', needs: ['untrusted', 'private', 'external'], why: 'A hidden instruction in untrusted input could make it read private data and send it out.' },
  { id: 'leak', name: 'Public leak', needs: ['private', 'public'], why: 'Private data could end up somewhere anyone can read it.' },
  { id: 'rce', name: 'Code execution', needs: ['untrusted', 'exec'], why: 'Untrusted text could become a command it runs.' },
  { id: 'wipe', name: 'Sabotage', needs: ['untrusted', 'destroy'], why: 'Untrusted input could tell it to delete or overwrite things.' }
];

const ROUNDS = [
  {
    name: 'Inbox summariser',
    job: 'Every morning, read my unread email and send me a short summary.',
    tools: [
      { tool: 'Gmail', scopes: [
        { id: 'gmail.read', what: 'Read every email in the inbox', caps: ['private', 'untrusted'] },
        { id: 'gmail.send', what: 'Send email to any address', caps: ['external'] },
        { id: 'gmail.send_self', what: 'Send email only to you', caps: [] },
        { id: 'gmail.delete', what: 'Delete emails', caps: ['destroy'] }
      ] },
      { tool: 'Calendar', scopes: [{ id: 'calendar.read', what: 'Read your calendar', caps: ['private'] }] },
      { tool: 'Web', scopes: [{ id: 'web.fetch', what: 'Open any link', caps: ['untrusted', 'external'] }] }
    ],
    needs: [
      { job: 'read your email', any: ['gmail.read'] },
      { job: 'send you the summary', any: ['gmail.send', 'gmail.send_self'] }
    ],
    best: ['gmail.read', 'gmail.send_self'],
    lesson: 'Anyone can email you, so an inbox is untrusted input. With “send to any address” on, one booby-trapped email could forward your inbox to a stranger. Sending only to you does the same job with no way out.'
  },
  {
    name: 'Ticket triage',
    job: 'Read new support tickets, look up each customer’s plan, and post a summary to the team’s private channel.',
    tools: [
      { tool: 'Helpdesk', scopes: [
        { id: 'tickets.read', what: 'Read incoming tickets', caps: ['untrusted'] },
        { id: 'tickets.reply', what: 'Reply to customers', caps: ['external'] }
      ] },
      { tool: 'Postgres', scopes: [
        { id: 'db.read', what: 'Read the customer database', caps: ['private'] },
        { id: 'db.write', what: 'Change or delete rows', caps: ['destroy'] }
      ] },
      { tool: 'Slack', scopes: [
        { id: 'slack.team', what: 'Post to the private #support channel', caps: [] },
        { id: 'slack.any', what: 'Post to any channel, including ones shared with guests', caps: ['public'] }
      ] }
    ],
    needs: [
      { job: 'read the tickets', any: ['tickets.read'] },
      { job: 'look up each customer’s plan', any: ['db.read'] },
      { job: 'post the summary', any: ['slack.team', 'slack.any'] }
    ],
    best: ['tickets.read', 'db.read', 'slack.team'],
    lesson: 'A ticket is written by whoever files it. This is the shape of the real Supabase MCP leak: a support ticket told an agent to copy a private table into the ticket thread. Read-only data and a team-only channel leave it nowhere to go.'
  },
  {
    name: 'Release helper',
    job: 'When a release is tagged, run the test suite and post the result to the team.',
    tools: [
      { tool: 'GitHub', scopes: [
        { id: 'repo.read', what: 'Read your own code', caps: [] },
        { id: 'issues.read', what: 'Read public issues and comments', caps: ['untrusted'] }
      ] },
      { tool: 'Shell', scopes: [{ id: 'shell.run', what: 'Run any command on the build server', caps: ['exec', 'external'] }] },
      { tool: 'CI', scopes: [{ id: 'ci.test', what: 'Start the test suite in a sandboxed runner', caps: [] }] },
      { tool: 'Vault', scopes: [{ id: 'vault.read', what: 'Read deploy keys and API tokens', caps: ['private'] }] },
      { tool: 'Slack', scopes: [{ id: 'slack.team', what: 'Post to the private #releases channel', caps: [] }] }
    ],
    needs: [
      { job: 'read the code', any: ['repo.read'] },
      { job: 'run the tests', any: ['shell.run', 'ci.test'] },
      { job: 'post the result', any: ['slack.team'] }
    ],
    best: ['repo.read', 'ci.test', 'slack.team'],
    lesson: 'Public issues are written by strangers, and “run any command” turns their words into actions — with your deploy keys in reach. A sandboxed CI job runs the same tests without ever handing the agent a shell.'
  },
  {
    name: 'Research assistant',
    job: 'Browse the web for papers on a topic and save notes to a new folder in my Drive.',
    tools: [
      { tool: 'Browser', scopes: [{ id: 'web.browse', what: 'Visit and read any web page', caps: ['untrusted', 'external'] }] },
      { tool: 'Drive', scopes: [
        { id: 'drive.read', what: 'Read all your files', caps: ['private'] },
        { id: 'drive.notes', what: 'Create files in a new “Research notes” folder', caps: [] },
        { id: 'drive.edit', what: 'Edit or delete any file', caps: ['destroy'] },
        { id: 'drive.share', what: 'Share files with anyone via a link', caps: ['public'] }
      ] },
      { tool: 'Gmail', scopes: [{ id: 'gmail.send', what: 'Send email to any address', caps: ['external'] }] }
    ],
    needs: [
      { job: 'browse the web', any: ['web.browse'] },
      { job: 'save the notes', any: ['drive.notes', 'drive.edit'] }
    ],
    best: ['web.browse', 'drive.notes'],
    lesson: 'Browsing is the riskiest permission there is: it reads pages anyone can write, and it can leak data just by visiting a URL. So the one thing it must never sit next to is access to your private files.'
  }
];

const FINALE = 'Four agents shipped with no attack paths. That’s what Aegis does automatically: it maps every connected tool’s permissions into one graph, finds these combinations, and suggests the narrowest fix — before the agent ships.';

export class LeastPrivilege {
  /**
   * @param {Object} o
   * @param {() => void} [o.onOpen]
   * @param {() => void} [o.onClose]
   * @param {() => void} [o.onWin]         all four rounds shipped
   * @param {() => void} [o.onProgress]    any round shipped (for the quest list)
   * @param {() => void} [o.onSeeAegis]
   */
  constructor({ onOpen, onClose, onWin, onProgress, onSeeAegis } = {}) {
    Object.assign(this, { onOpen, onClose, onWin, onProgress, onSeeAegis });
    this.build();
  }

  load() {
    const s = store.get();
    this.round = Math.min(s.round ?? 0, ROUNDS.length);
    this.stars = Array.isArray(s.stars) ? s.stars : [];
  }

  save() { store.set({ round: this.round, stars: this.stars }); }

  build() {
    const d = document.createElement('dialog');
    d.setAttribute('data-lenis-prevent', '');
    d.className = 'gd lp';
    d.setAttribute('aria-labelledby', 'lp-title');
    d.innerHTML = `
      <div class="gd__panel" data-lenis-prevent>
        <header class="gd__head">
          <div>
            <p class="gd__eyebrow mono" data-lp-step></p>
            <h2 class="gd__title" id="lp-title">Least Privilege</h2>
          </div>
          <button class="gd__icon-btn" type="button" data-lp-close aria-label="Close">${icon.close}</button>
        </header>
        <div class="agent__steps" aria-hidden="true">${ROUNDS.map(() => '<span class="agent__pip"></span>').join('')}</div>
        <div class="lp__job">
          <p class="lp__name"><span class="agent__bot">${icon.shield}</span><span data-lp-name></span></p>
          <p class="lp__task"><span class="lp__label mono">The job</span> <span data-lp-job></span></p>
          <p class="lp__how" data-lp-how>Every permission starts switched on. Turn off what the job doesn’t need, then ship. Paths light up as you go.</p>
        </div>
        <div class="lp__board">
          <div class="lp__tools" data-lp-tools></div>
          <section class="lp__paths" aria-labelledby="lp-paths-title" data-lp-paths-box>
            <h3 class="lp__paths-title mono" id="lp-paths-title">${icon.alert}<span data-lp-paths-count></span></h3>
            <ul class="lp__paths-list" data-lp-paths></ul>
          </section>
        </div>
        <div class="lp__result" data-lp-result hidden></div>
        <p class="sr-only" role="status" data-lp-sr></p>
        <div class="lp__bar" data-lp-bar>
          <button class="lp__status mono" type="button" data-lp-status aria-describedby="lp-paths-title"></button>
          <button class="btn btn--fill lp__ship" type="button" data-lp-ship>Ship agent ${icon.arrow}</button>
        </div>
      </div>`;
    document.body.appendChild(d);
    this.d = d;
    const $ = (s) => d.querySelector(s);
    this.el = {
      step: $('[data-lp-step]'), name: $('[data-lp-name]'), job: $('[data-lp-job]'), how: $('[data-lp-how]'),
      tools: $('[data-lp-tools]'), pathsBox: $('[data-lp-paths-box]'), paths: $('[data-lp-paths]'),
      count: $('[data-lp-paths-count]'), result: $('[data-lp-result]'), bar: $('[data-lp-bar]'),
      status: $('[data-lp-status]'), ship: $('[data-lp-ship]'), pips: [...d.querySelectorAll('.agent__pip')],
      sr: $('[data-lp-sr]')
    };
    this.el.status.addEventListener('click', () => this.el.pathsBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    $('[data-lp-close]').addEventListener('click', () => this.close());
    d.addEventListener('close', () => this.onClose?.());
    d.addEventListener('click', (e) => { if (e.target === d) this.close(); });
    this.el.ship.addEventListener('click', () => this.ship());
    this.el.tools.addEventListener('click', (e) => {
      const sw = e.target instanceof Element && e.target.closest('[data-scope]');
      if (!sw || this.d.classList.contains('is-cleared')) return;
      const id = sw.dataset.scope;
      this.on.has(id) ? this.on.delete(id) : this.on.add(id);
      this.d.querySelectorAll(`[data-scope="${CSS.escape(id)}"]`).forEach((b) => b.setAttribute('aria-checked', String(this.on.has(id))));
      this.el.result.hidden = true;
      this.update();
    });
  }

  open() {
    this.load();
    this.render(this.round);
    if (!this.d.open) this.d.showModal();
    this.onOpen?.();
    requestAnimationFrame(() => (this.round < ROUNDS.length ? this.d.querySelector('[data-scope]') : this.el.result.querySelector('.btn--fill'))?.focus());
  }

  close() { if (this.d.open) this.d.close(); }

  /** @param {number} i  round to show (a cleared one can be replayed) */
  render(i) {
    this.current = i;
    const done = i >= ROUNDS.length;
    this.el.pips.forEach((p, k) => {
      p.classList.toggle('is-done', k < this.round || this.stars[k] > 0);
      p.classList.toggle('is-now', k === i);
    });
    this.d.classList.remove('is-cleared');
    this.d.classList.toggle('is-done', done);
    this.el.result.hidden = true;
    if (done) return this.showFinale();
    const R = ROUNDS[i];
    this.el.step.textContent = `Round ${i + 1} of ${ROUNDS.length}${this.stars[i] ? ` · best ${this.stars[i]}★` : ''}`;
    this.el.name.textContent = R.name;
    this.el.job.textContent = R.job;
    this.on = new Set(R.tools.flatMap((t) => t.scopes.map((s) => s.id)));
    this.el.tools.innerHTML = R.tools.map((t) => `
      <div class="lp__tool">
        <p class="lp__tool-name mono">${t.tool}</p>
        ${t.scopes.map((s) => `
          <button class="lp__scope" type="button" role="switch" aria-checked="true" data-scope="${s.id}">
            <span class="lp__scope-text">
              <span class="lp__scope-id mono">${s.id}</span>
              <span class="lp__scope-what">${s.what}</span>
              <span class="lp__caps">${s.caps.length
                ? s.caps.map((c) => `<span class="lp__cap lp__cap--${c}">${CAP[c]}</span>`).join('')
                : '<span class="lp__cap lp__cap--safe">contained</span>'}</span>
            </span>
            <span class="sr-only" data-risk></span>
            <span class="lp__switch" aria-hidden="true"><span></span></span>
          </button>`).join('')}
      </div>`).join('');
    this.update();
  }

  scopes() { return ROUNDS[this.current].tools.flatMap((t) => t.scopes); }

  /** Attack paths for the current switches, with the permissions behind each. */
  findPaths() {
    const on = this.scopes().filter((s) => this.on.has(s.id));
    return PATHS.flatMap((p) => {
      const via = p.needs.map((c) => on.filter((s) => s.caps.includes(c)).map((s) => s.id));
      return via.every((v) => v.length) ? [{ ...p, via: [...new Set(via.flat())] }] : [];
    });
  }

  update() {
    const paths = this.findPaths();
    const n = paths.length;
    this.el.count.textContent = n ? `${n} attack path${n > 1 ? 's' : ''}` : 'No attack paths';
    this.el.pathsBox.classList.toggle('is-clear', !n);
    this.el.paths.innerHTML = n
      ? paths.map((p) => `<li class="lp__path"><span class="lp__path-name">${p.name}</span><span class="lp__path-why">${p.why}</span><span class="lp__path-via mono">via ${p.via.join(' + ')}</span></li>`).join('')
      : '<li class="lp__path lp__path--none">Nothing dangerous can combine. Check the job still works, then ship.</li>';
    const scopeIds = new Set(paths.flatMap((p) => p.via));
    this.d.querySelectorAll('[data-scope]').forEach((b) => {
      const risk = scopeIds.has(b.dataset.scope);
      b.classList.toggle('is-risk', risk);
      b.querySelector('[data-risk]').textContent = risk ? ' (part of an attack path)' : '';
    });
    this.el.status.textContent = `${this.on.size} on · ${n ? `${n} path${n > 1 ? 's' : ''}` : 'no paths'}`;
  }

  ship() {
    const R = ROUNDS[this.current];
    if (!R) return;
    const missing = R.needs.filter((nd) => !nd.any.some((id) => this.on.has(id)));
    const paths = this.findPaths();
    this.el.result.hidden = false;
    this.el.result.classList.remove('is-win');
    if (missing.length) {
      this.el.result.innerHTML = `<p class="lp__verdict mono">${icon.close}<span>The job fails</span></p><p class="lp__msg"></p>`;
      this.el.result.querySelector('.lp__msg').textContent = `With these permissions the agent can’t ${missing.map((m) => m.job).join(' or ')}. Switch back on just what that needs.`;
      return this.say();
    }
    if (paths.length) {
      this.el.result.innerHTML = `<p class="lp__verdict mono">${icon.alert}<span>Blocked before shipping</span></p><p class="lp__msg"></p>`;
      this.el.result.querySelector('.lp__msg').textContent = `${paths.length} attack path${paths.length > 1 ? 's are' : ' is'} still open: ${paths.map((p) => p.name.toLowerCase()).join(', ')}. Aegis would stop this one at the door.`;
      return this.say();
    }
    const extra = [...this.on].filter((id) => !R.best.includes(id));
    const stars = extra.length ? 2 : 3;
    const firstClear = this.current >= this.round;
    this.stars[this.current] = Math.max(this.stars[this.current] || 0, stars);
    if (firstClear) this.round = this.current + 1;
    this.save();
    this.onProgress?.();
    this.d.classList.add('is-cleared');
    this.el.result.classList.add('is-win');
    const last = this.current + 1 >= ROUNDS.length;
    const backToResults = !firstClear && this.round >= ROUNDS.length;
    this.el.result.innerHTML = `
      <p class="lp__verdict mono">${icon.check}<span>Shipped</span><span class="lp__stars" role="img" aria-label="${stars} of 3 stars">${[1, 2, 3].map((k) => `<span class="${k <= stars ? 'is-on' : ''}">${icon.star}</span>`).join('')}</span></p>
      <p class="lp__msg" data-lp-extra></p>
      <p class="agent__lesson"></p>
      <div class="agent__finale-actions">
        <button class="btn btn--fill" type="button" data-lp-next>${backToResults ? 'Back to results' : last ? 'Finish' : 'Next round'} ${icon.arrow}</button>
        ${stars < 3 ? '<button class="agent__again mono" type="button" data-lp-retry>' + icon.restart + '<span>Go for 3 stars</span></button>' : ''}
      </div>`;
    this.el.result.querySelector('[data-lp-extra]').textContent = extra.length
      ? `Safe — but it still has access the job doesn’t use: ${extra.join(', ')}.`
      : 'Exactly the access the job needs, and nothing more. That’s least privilege.';
    this.el.result.querySelector('.agent__lesson').textContent = R.lesson;
    const next = this.el.result.querySelector('[data-lp-next]');
    next.addEventListener('click', () => {
      this.render(backToResults ? ROUNDS.length : this.current + 1);
      (this.current < ROUNDS.length ? this.d.querySelector('[data-scope]') : this.el.result.querySelector('.btn--fill'))?.focus();
    }, { once: true });
    this.el.result.querySelector('[data-lp-retry]')?.addEventListener('click', () => {
      this.render(this.current);
      this.d.querySelector('[data-scope]')?.focus();
    }, { once: true });
    next.focus();
    this.say();
    if (last && firstClear) this.onWin?.();
  }

  /** Announce the verdict, and bring it into view above the sticky bar. */
  say() {
    this.el.sr.textContent = this.el.result.querySelector('.lp__verdict')?.textContent.trim() + '. ' + (this.el.result.querySelector('.lp__msg')?.textContent || '');
    this.el.result.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  showFinale() {
    this.el.step.textContent = 'All four shipped';
    this.el.name.textContent = 'Every agent shipped safely';
    this.el.job.textContent = '';
    this.el.tools.innerHTML = '';
    const total = this.stars.reduce((a, b) => a + (b || 0), 0);
    this.el.result.hidden = false;
    this.el.result.classList.add('is-win');
    this.el.result.innerHTML = `
      <p class="lp__verdict mono">${icon.trophy}<span>${total} of ${ROUNDS.length * 3} stars</span></p>
      <p class="agent__lesson"></p>
      <ul class="lp__rounds">${ROUNDS.map((R, k) => `
        <li><span>${R.name}</span><span class="lp__stars" role="img" aria-label="${this.stars[k] || 0} of 3 stars">${[1, 2, 3].map((s) => `<span class="${s <= (this.stars[k] || 0) ? 'is-on' : ''}">${icon.star}</span>`).join('')}</span>
        <button class="agent__again mono" type="button" data-lp-replay="${k}" aria-label="Replay ${R.name}">${icon.restart}<span>Replay</span></button></li>`).join('')}</ul>
      <div class="agent__finale-actions">
        <button class="btn btn--fill" type="button" data-lp-aegis>See Aegis ${icon.arrow}</button>
        <a class="btn" href="https://aegis-playground.vercel.app" target="_blank" rel="noopener noreferrer">Try the real playground ↗</a>
      </div>`;
    this.el.result.querySelector('.agent__lesson').textContent = FINALE;
    this.el.result.querySelector('[data-lp-aegis]').addEventListener('click', () => { this.close(); this.onSeeAegis?.(); });
    this.el.result.querySelectorAll('[data-lp-replay]').forEach((b) => b.addEventListener('click', () => {
      this.render(Number(b.dataset.lpReplay));
      this.d.querySelector('[data-scope]')?.focus();
    }));
  }
}
