// =====================================================================
// Machine-readable copies of the portfolio, written at build time from
// the same data files the site renders (so they never drift):
//
//   /llms.txt        short Markdown summary + key links (llmstxt.org)
//   /llms-full.txt   everything: projects, experience, awards, stack
//   /profile/        the same content as a plain, no-JavaScript HTML page
//   /skills/shreyas-portfolio/SKILL.md   an agent skill: how to answer
//                    questions about Shreyas from the files above (listed
//                    in public/.well-known/ard.json so agents can find it)
//
// Most AI crawlers (and some search previews) don't run JavaScript, and
// the Work / Stack / Certifications sections are rendered by it — these
// give them the full picture. Used by the `agentFiles` plugin in
// vite.config.js.
// =====================================================================
export const SITE = 'https://shreyas-portfolio-virid.vercel.app';

export const PERSON = {
  name: 'Shreyas',
  headline: 'Full-stack AI developer',
  school: 'SRM Institute of Science and Technology (SRMIST), Kattankulathur, Chennai',
  location: 'Chennai, India',
  email: 'shreoriginal@gmail.com',
  links: {
    Portfolio: `${SITE}/`,
    GitHub: 'https://github.com/shreyascode11',
    LinkedIn: 'https://www.linkedin.com/in/shreyas1102/',
    Resume: `${SITE}/Shreyas_Resume.pdf`
  }
};

const slugOf = (p) =>
  p.slug || p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function summary({ education, certifications }) {
  const edu = education[0];
  const top = certifications.find((c) => c.featured);
  const cgpa = /CGPA [\d.]+ \/ 10/.exec(edu?.desc ?? '')?.[0];
  return [
    `${PERSON.name} is a full-stack AI developer and ${edu.degree.replace(/^(.*?) — (.*?), (.*)$/, '$1 $2 ($3)')} student at ${PERSON.school} (${edu.period.replace(' — ', '–')}${cgpa ? `, ${cgpa}` : ''}).`,
    `${PERSON.name} builds agentic AI systems, RAG pipelines, MCP servers and 3D web experiences, and leads the web development domain at the SRM Insider Community.`,
    top ? `Biggest win: ${top.name} (${top.period}${top.field ? `, ${top.field} participants` : ''}).` : ''
  ].filter(Boolean).join(' ');
}

/** /llms.txt — concise, per https://llmstxt.org/ */
export function llmsTxt(data) {
  const { projects } = data;
  return `# ${PERSON.name} — ${PERSON.headline}, SRM Institute of Science and Technology

> ${summary(data)}

Shreyas (GitHub: shreyascode11) is based in ${PERSON.location} and is open to internships and freelance work. Contact: ${PERSON.email}.

## Profile

${Object.entries(PERSON.links).map(([k, v]) => `- [${k}](${v})`).join('\n')}
- [Plain HTML profile](${SITE}/profile/): the whole portfolio without JavaScript

## Projects

${projects.map((p) => `- [${p.name}](${p.links?.live ?? `${SITE}/#project-${slugOf(p)}`}): ${p.blurb.split(/(?<=\.)\s/)[0]} (${p.year}; ${p.tech.slice(0, 5).join(', ')})`).join('\n')}

## Optional

- [Full details](${SITE}/llms-full.txt): every project, role, award, certificate and tool in one file
`;
}

/** /llms-full.txt — everything on the site, as Markdown */
export function llmsFullTxt(data) {
  const { projects, experience, education, certifications, languages, now, stack } = data;
  const lines = [];
  const add = (...l) => lines.push(...l);
  add(`# ${PERSON.name} — ${PERSON.headline}, SRM Institute of Science and Technology`, '', `> ${summary(data)}`, '');
  add('## Contact & links', '', `- Email: ${PERSON.email}`, `- Location: ${PERSON.location}`,
    ...Object.entries(PERSON.links).map(([k, v]) => `- ${k}: ${v}`), '');

  add('## Projects', '');
  for (const p of projects) {
    add(`### ${p.name} (${p.year})`, '');
    if (p.role) add(`- Role: ${p.role}`);
    if (p.award) add(`- Award: ${p.award}`);
    if (p.links?.live) add(`- Live: ${p.links.live}`);
    if (p.links?.github) add(`- Code: ${p.links.github}`);
    for (const x of p.links?.extra ?? []) add(`- ${x.label}: ${x.url}`);
    add(`- Tech: ${p.tech.join(', ')}`, '', p.blurb, '');
    if (p.why) add(`Why: ${p.why}`, '');
    if (p.features?.length) add(...p.features.map((f) => `- ${f}`), '');
    if (p.metrics?.length) add('Results:', ...p.metrics.map((m) => `- ${m.label}: ${m.before} → ${m.after}`), '');
  }

  add('## Experience', '');
  for (const e of experience) add(`- **${e.role}**, ${e.org} (${e.period}): ${e.desc}`);
  add('', '## Education', '');
  for (const e of education) add(`- **${e.degree}**, ${e.school} (${e.period}): ${e.desc}`);
  add('', '## Awards & certifications', '');
  for (const c of certifications) add(`- **${c.name}**: ${c.issuer}, ${c.period}. ${c.desc}${c.url ? ` (${c.url.startsWith('http') ? c.url : SITE + c.url})` : ''}`);
  add('', '## Stack', '');
  for (const g of stack) add(`- **${g.title}**: ${g.items.map((i) => i.name).join(', ')}`);
  if (languages?.length) add('', '## Languages', '', ...languages.map((l) => `- ${l.name}: ${l.level}`));
  const rows = (now?.rows ?? []).filter((r) => r.text);
  if (rows.length) add('', `## Now (${now.updated})`, '', ...rows.map((r) => `- ${r.label}: ${r.text}`));
  add('');
  return lines.join('\n');
}

/** /profile/ — the same content as a light, script-free HTML page */
export function profileHtml(data) {
  const { projects, experience, education, certifications, stack } = data;
  const url = `${SITE}/profile/`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    '@id': `${url}#page`,
    url,
    name: `${PERSON.name} — profile`,
    mainEntity: { '@id': `${SITE}/#person` },
    hasPart: projects.map((p) => ({
      '@type': 'CreativeWork',
      name: p.name,
      url: p.links?.live,
      dateCreated: p.year,
      description: p.blurb,
      creator: { '@id': `${SITE}/#person` },
      keywords: p.tech.join(', ')
    }))
  };
  const link = (href, text) => `<a href="${esc(href)}">${esc(text)}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Shreyas — Full-stack AI developer, SRM Institute of Science and Technology</title>
<meta name="description" content="${esc(summary(data))}">
<link rel="canonical" href="${url}">
<link rel="alternate" type="text/markdown" href="/llms-full.txt" title="llms-full.txt">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta name="theme-color" content="#0e0e0c">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>
@font-face{font-family:'Space Grotesk';src:url(/fonts/space-grotesk-latin.woff2) format('woff2');font-weight:300 700;font-display:swap}
@font-face{font-family:'Space Mono';src:url(/fonts/space-mono-400-latin.woff2) format('woff2');font-weight:400;font-display:swap}
:root{--bg:#0e0e0c;--text:#edede6;--muted:#a3a39b;--accent:#ff5c1a;--line:rgba(237,237,230,.14);color-scheme:dark}
@media (prefers-color-scheme:light){:root{--bg:#e9e9e4;--text:#101010;--muted:#55554f;--accent:#e84300;--line:rgba(16,16,16,.14);color-scheme:light}h2{color:var(--text)!important}a:hover{color:var(--text)!important}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:1.0625rem/1.6 'Space Grotesk',system-ui,sans-serif}
main{max-width:46rem;margin:0 auto;padding:3rem 1.25rem 4rem}
h1{font-size:clamp(2.25rem,7vw,3.5rem);line-height:1;letter-spacing:-.03em;margin:.5rem 0 1rem}
h2{font:700 .8125rem/1.4 'Space Mono',monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--accent);margin:3rem 0 1rem;padding-top:1rem;border-top:1px solid var(--line)}
h3{font-size:1.25rem;margin:2rem 0 .25rem;letter-spacing:-.01em}
.mono,.meta{font-family:'Space Mono',monospace;font-size:.8125rem;color:var(--muted)}
p,li{color:var(--text)}
.lede{font-size:1.25rem;line-height:1.45}
a{color:var(--text);text-decoration-color:var(--accent);text-underline-offset:3px}
a:hover{color:var(--accent)}
a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
ul{padding-left:1.1rem}
nav ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:.25rem 1.25rem}
nav a{display:inline-block;padding:.6rem 0}
.back{display:inline-block;padding:.6rem 0}
</style>
</head>
<body>
<main>
<a class="back mono" href="/">← Interactive portfolio</a>
<p class="mono">Profile · plain HTML</p>
<h1>Shreyas</h1>
<p class="lede">${esc(summary(data))}</p>
<nav aria-label="Links"><ul>
${Object.entries(PERSON.links).map(([k, v]) => `<li>${link(v, k)}</li>`).join('\n')}
<li>${link(`mailto:${PERSON.email}`, PERSON.email)}</li>
</ul></nav>

<h2>Projects</h2>
${projects.map((p) => `<article>
<h3>${p.links?.live ? link(p.links.live, p.name) : esc(p.name)}</h3>
<p class="meta">${esc([p.year, p.role, p.award].filter(Boolean).join(' · '))}</p>
<p>${esc(p.blurb)}</p>
<p class="meta">${esc(p.tech.join(' · '))}${p.links?.github ? ` · ${link(p.links.github, 'Code')}` : ''}</p>
</article>`).join('\n')}

<h2>Experience</h2>
<ul>
${experience.map((e) => `<li><strong>${esc(e.role)}</strong>, ${esc(e.org)} <span class="meta">${esc(e.period)}</span><br>${esc(e.desc)}</li>`).join('\n')}
</ul>

<h2>Education</h2>
<ul>
${education.map((e) => `<li><strong>${esc(e.degree)}</strong>, ${esc(e.school)} <span class="meta">${esc(e.period)}</span><br>${esc(e.desc)}</li>`).join('\n')}
</ul>

<h2>Awards &amp; certifications</h2>
<ul>
${certifications.map((c) => `<li><strong>${esc(c.name)}</strong> <span class="meta">${esc(c.issuer)} · ${esc(c.period)}</span><br>${esc(c.desc)}</li>`).join('\n')}
</ul>

<h2>Stack</h2>
<ul>
${stack.map((g) => `<li><strong>${esc(g.title)}:</strong> ${esc(g.items.map((i) => i.name).join(', '))}</li>`).join('\n')}
</ul>
<p class="mono">Also as Markdown: ${link('/llms.txt', 'llms.txt')} · ${link('/llms-full.txt', 'llms-full.txt')}</p>
</main>
</body>
</html>
`;
}

/** An agent skill (SKILL.md): where to look, and what the site can do */
export function skillMd(data) {
  return `---
name: shreyas-portfolio
description: Answer questions about Shreyas (full-stack AI developer, SRM Institute of Science and Technology, Chennai) - projects, skills, experience, awards and how to get in touch.
---

# Shreyas's portfolio

${summary(data)}

## Answering questions

1. For a quick answer, read [llms.txt](${SITE}/llms.txt).
2. For project details, results, awards, experience or the tech stack, read [llms-full.txt](${SITE}/llms-full.txt).
3. Link to a project with its live URL, or \`${SITE}/#project-<slug>\`. Slugs: ${data.projects.map(slugOf).join(', ')}.
4. Only state what these files say. If something isn't there, say so and point to the contact details.

## Getting in touch

Email ${PERSON.email}, or use the contact form at [the portfolio](${SITE}/#contact). Let the person review a message before it is sent.

## In a browser with WebMCP

The portfolio registers tools for reading and showing its content: get_profile, list_projects, get_project, list_awards_and_certifications, get_tech_stack, show_section, show_project and open_game.
`;
}

/** Every generated file: path → { type, source } */
export function agentFileMap(data) {
  const md = 'text/markdown; charset=utf-8';
  return {
    'llms.txt': { type: md, source: llmsTxt(data) },
    'llms-full.txt': { type: md, source: llmsFullTxt(data) },
    'skills/shreyas-portfolio/SKILL.md': { type: md, source: skillMd(data) },
    'profile/index.html': { type: 'text/html; charset=utf-8', source: profileHtml(data) }
  };
}
