// =====================================================================
// PROFILE DATA — experience, education, certifications, languages.
// Rendered into the Journey (04) and Certifications (06) sections.
// Add/remove entries freely; the layout adapts.
// =====================================================================

export const experience = [
  {
    role: "Web Dev Lead",
    org: "SRM Insider Community",
    period: "Aug 2026 — Present",
    desc: "Leading the web development domain, guiding team members on frontend and backend implementations."
  },
  {
    role: "AI Web Development Intern",
    org: "InAmigos Foundation (IAF)",
    period: "Jul 2026 — Aug 2026",
    desc: "Audited the foundation's live site for injected SEO spam, broken links and inconsistent contact data, then delivered new portfolio and campaign microsites — owned from design through deployment."
  },
  {
    role: "Technical Team Member — Cloud",
    org: "SRM Insider Community",
    period: "Jun 2026 — Present",
    desc: "Cloud domain of the community's technical team — deploying and running production tools."
  },
  {
    role: "Web Dev Member",
    org: "SRM Insider Community",
    period: "Apr 2026 — Aug 2026",
    desc: "Building and shipping web tools for the community — FastAPI, PostgreSQL, React and more. Chennai, India."
  }
];

export const education = [
  {
    degree: "B.Tech — CSE, Cloud Computing",
    school: "SRM Institute of Science & Technology, Kattankulathur",
    mark: "SRM",
    period: "Jul 2025 — Jun 2029",
    desc: "Computer Science & Engineering with a specialization in Cloud Computing — paired with AI and web development in everything I build. CGPA 9.4 / 10."
  }
];

// `url` opens in a new tab when the card is clicked — a bundled file in
// /public/assets/certs/ or an external verification link.
// Certifications, rendered as a trophy shelf in section 06.
//   kind     "award" (competitions) | "recognition" | "training"
//   rank     the short badge on the card ("1st", "3rd place", "Top 12"…)
//   featured the headline card (one only); `field` = participants beaten
//   thumb    basename of the previews in /public/assets/certs/thumbs/
//            (<thumb>-640|1200.avif|webp) — they open in the in-page viewer
//   project  slug of a project in the Work section, linked from the card
export const certifications = [
  {
    name: "1st Place — NitroStack × MCP To The Moon Buildathon",
    issuer: "NitroStack · SRMIST",
    period: "Aug 2026",
    kind: "award",
    rank: "1st",
    featured: true,
    field: 806,
    desc: "Won the Enterprise AI & Workplace Automation track building Aegis, an MCP server that detects and auto-fixes toxic AI-agent permission combinations, in a 48-hour on-campus build sprint.",
    url: "https://nitrostack.ai/university/6a4e238c82556efe6ab3cb6f/certificate/6a6af3f7f77f4626aab0f3b8",
    project: "aegis"
  },
  {
    name: "Best Project — The Last CEO",
    issuer: "SRM Insider Community",
    period: "Jun 2026",
    kind: "award",
    rank: "Best project",
    desc: "Certificate of Excellence for the best project — Code & Capital · The Last CEO. Credential ID SIC26BPCSWE112.",
    url: "/assets/certs/best-project-the-last-ceo.pdf",
    thumb: "best-project",
    project: "the-last-ceo"
  },
  {
    name: "The Last Commit — Agentic AI Hackathon",
    issuer: "Cherry+ Network · SRMIST",
    period: "Apr 2026",
    kind: "award",
    rank: "3rd place",
    desc: "2nd runner-up in the agentic AI system challenge run by the Dept. of Computing Technologies, SRMIST.",
    url: "/assets/certs/the-last-commit-2nd-runner-up.pdf",
    thumb: "last-commit"
  },
  {
    name: "Kernel Panic — DevFest On Campus",
    issuer: "GDG On Campus SRM",
    period: "Apr 2026",
    kind: "award",
    rank: "Top 12",
    desc: "One of the top 12 teams at Kernel Panic, DevFest On Campus, SRM Institute of Science and Technology.",
    url: "/assets/certs/kernel-panic-top-12.png",
    thumb: "kernel-panic"
  },
  {
    name: "Certificate of Appreciation — In-House Project Development",
    issuer: "Dept. of Networking & Communications · SRMIST",
    period: "Nov 2026",
    kind: "recognition",
    rank: "Appreciation",
    desc: "Designed and built two full-stack apps for the department (Jul–Nov 2026), in a team of three under Dr. Angayarkanni S A: the NWC Publication Tracker for recording and tracking the department's research publications, and an Interactive Crossword Generator that lets faculty run class puzzles with automated reports on student performance.",
    url: "/assets/certs/inhouse-project-nwc-srmist.jpg",
    thumb: "inhouse-nwc"
  },
  {
    name: "Python Software Training",
    issuer: "IIT Hyderabad · ENDURO",
    period: "Oct 2025",
    kind: "training",
    rank: "Completed",
    desc: "ENDURO software training & personality development workshop (Aug–Sep 2025). Credential ID EN251770.",
    url: "/assets/certs/enduro-python-training.pdf",
    thumb: "enduro"
  }
];

export const languages = [
  { name: "Hindi", level: "Professional working proficiency" },
  { name: "English", level: "Professional working proficiency" },
  { name: "Japanese", level: "Elementary proficiency" }
];

// =====================================================================
// NOW — the "currently" card in About. Edit freely; empty or missing
// rows are simply not shown. Keep `updated` honest.
// =====================================================================
export const now = {
  updated: 'Dec 2026',
  rows: [
    { label: 'building', text: 'A website for a jewellery brand — a freelance project' },
    { label: 'learning', text: 'DSA in C++, and the maths under machine learning' },
    { label: 'listening', text: '' } // e.g. 'Blinding Lights — The Weeknd'
  ]
};
