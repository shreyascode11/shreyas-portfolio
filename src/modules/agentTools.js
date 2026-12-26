// =====================================================================
// WebMCP tools: lets an AI agent in the visitor's browser use this site
// directly ("what has Shreyas built with LangGraph?", "show me Aegis")
// instead of scraping the page. Only loaded where the browser exposes
// document.modelContext (see boot() in main.js); everyone else never
// downloads it. The contact form is a declarative tool in index.html.
// Read-only tools return JSON text; the navigation tools only scroll or
// open things on the page.
// =====================================================================
const json = (v) => JSON.stringify(v, null, 1);

export function registerAgentTools(ctx) {
  const mc = document.modelContext ?? navigator.modelContext;
  if (!mc?.registerTool) return;
  const { projects, profile, stackUsage, slugOf, email, site } = ctx;
  const slugs = projects.map(slugOf);
  const readOnly = { readOnlyHint: true };

  const projectSummary = (p) => ({
    slug: slugOf(p), name: p.name, year: p.year, role: p.role, award: p.award,
    summary: p.blurb, tech: p.tech, live: p.links?.live, code: p.links?.github
  });

  const tools = [
    {
      name: 'get_profile',
      description: 'Who Shreyas is: role, education (SRM Institute of Science and Technology), current work, experience, languages and contact links.',
      inputSchema: { type: 'object', properties: {} },
      annotations: readOnly,
      execute: async () => json({
        name: 'Shreyas',
        headline: 'Full-stack AI developer',
        location: 'Chennai, India',
        email,
        links: { site, github: 'https://github.com/shreyascode11', linkedin: 'https://www.linkedin.com/in/shreyas1102/', resume: `${site}Shreyas_Resume.pdf` },
        education: profile.education,
        experience: profile.experience,
        now: profile.now?.rows?.filter((r) => r.text),
        languages: profile.languages
      })
    },
    {
      name: 'list_projects',
      description: 'List Shreyas’s projects with a summary, year, role, tech used and live / code links.',
      inputSchema: { type: 'object', properties: {} },
      annotations: readOnly,
      execute: async () => json(projects.map(projectSummary))
    },
    {
      name: 'get_project',
      description: 'Full details of one project: why it was built, features, results and links.',
      inputSchema: {
        type: 'object',
        properties: { slug: { type: 'string', enum: slugs, description: 'Project id, from list_projects.' } },
        required: ['slug']
      },
      annotations: readOnly,
      execute: async ({ slug }) => {
        const p = projects.find((x) => slugOf(x) === slug);
        if (!p) return `No project "${slug}". Known: ${slugs.join(', ')}`;
        return json({ ...projectSummary(p), why: p.why, features: p.features, metrics: p.metrics, extraLinks: p.links?.extra });
      }
    },
    {
      name: 'list_awards_and_certifications',
      description: 'Hackathon placings, recognition and training certificates, with issuer, date and verification link.',
      inputSchema: { type: 'object', properties: {} },
      annotations: readOnly,
      execute: async () => json(profile.certifications.map((c) => ({
        name: c.name, rank: c.rank, issuer: c.issuer, date: c.period, description: c.desc,
        participants: c.field, url: c.url?.startsWith('http') ? c.url : `${site}${c.url?.replace(/^\//, '') ?? ''}`
      })))
    },
    {
      name: 'get_tech_stack',
      description: 'Tools and languages Shreyas uses, grouped, each with the projects that actually use it. Pass a tool name to get just that tool.',
      inputSchema: {
        type: 'object',
        properties: { tool: { type: 'string', description: 'Optional tool name, e.g. "React" or "LangGraph".' } }
      },
      annotations: readOnly,
      execute: async ({ tool } = {}) => {
        const all = stackUsage().map((t) => ({
          name: t.name, group: ctx.stack[t.pillar].title,
          usedIn: t.uses.map((p) => p.name), usedOnThisSite: t.site
        }));
        if (!tool) return json(all);
        const q = tool.toLowerCase();
        const hit = all.filter((t) => t.name.toLowerCase().includes(q));
        return hit.length ? json(hit) : `"${tool}" isn’t in the stack. Tools: ${all.map((t) => t.name).join(', ')}`;
      }
    },
    {
      name: 'show_section',
      description: 'Scroll the page to a section so the visitor can see it.',
      inputSchema: {
        type: 'object',
        properties: { section: { type: 'string', enum: ['about', 'work', 'stack', 'journey', 'certifications', 'quests', 'contact'] } },
        required: ['section']
      },
      execute: async ({ section }) => {
        const el = document.getElementById(section);
        if (!el) return `No section "${section}" on this page.`;
        ctx.goTo(el);
        return `Scrolled to ${section}.`;
      }
    },
    {
      name: 'show_project',
      description: 'Scroll to a project on the page and open its details.',
      inputSchema: {
        type: 'object',
        properties: { slug: { type: 'string', enum: slugs } },
        required: ['slug']
      },
      execute: async ({ slug }) => {
        const row = document.getElementById(`project-${slug}`);
        if (!row) return `No project "${slug}".`;
        ctx.revealProject(row);
        return `Showing ${slug}.`;
      }
    },
    {
      name: 'open_game',
      description: 'Open one of the site’s small browser games for the visitor: "flip" (Pip Flip, one-button arcade), "agent" (Break the Agent, a prompt-injection puzzle) or "bridge" (Bridge for Pip, a CSS puzzle).',
      inputSchema: {
        type: 'object',
        properties: { game: { type: 'string', enum: ['flip', 'agent', 'bridge'] } },
        required: ['game']
      },
      execute: async ({ game }) => {
        await ctx.openGame(game);
        return `Opened ${game}. The visitor plays it; close it with Escape.`;
      }
    }
  ];

  const done = Promise.all(tools.map((t) => Promise.resolve(mc.registerTool(t)).catch(() => {})));
  mc.waitForToolsUntil?.(done);
  return done;
}
