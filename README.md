# A Constellation of Data Visualization

An interactive network of 27 people who shaped how we draw data — from William Playfair's first bar chart (1786) to D3.js and Dear Data. Each star is a person, each line is a documented relationship (collaborated, influenced, later championed, critiqued).

**Live site:** `https://<your-username>.github.io/<repo-name>/`
**How it was built:** [how-claude-built-this.html](how-claude-built-this.html)

## Features
- Stars placed left → right by year; color = era; size = number of connections
- Hover to highlight neighbors; click for a detail panel; jump person-to-person
- Search by name or work (`/` to focus), era and connection-type filters, timeline with Play
- Shareable links (`#tufte`), first-visit guide, keyboard support, phone layout

## Publish on GitHub Pages
1. Create a new public repository on github.com (e.g. `dataviz-constellation`).
2. Click **Add file → Upload files**, drag in every file from this folder, and commit.
3. Go to **Settings → Pages**, set *Source* to **Deploy from a branch**, branch **main**, folder **/ (root)**, and save.
4. After a minute, your site is at `https://<your-username>.github.io/dataviz-constellation/`.

## AI statement
**Software tools.** Claude (Anthropic) in agent mode wrote the code and dataset and ran tests; D3.js v7 for the visualization; HTML/CSS/JavaScript; Playwright with headless Chromium for automated testing and screenshots; GitHub Pages for hosting.

**Key prompts.** The assignment prompt; a clarifying exchange (topic: “your choice”, delivery: GitHub repo); a usability brief based on Shneiderman's “overview first, zoom and filter, then details on demand” that turned “intuitive” into specific behaviors (meaningful positions, hover highlighting, clickable connections, forgiving search, no dead ends, onboarding, keyboard and phone support); and a scripted user test. Full text: `how-claude-built-this.html`.

**Verification.** Accuracy: every link has a written justification, and uncertain links were left out. Usability: 12 scripted user tasks on desktop and phone, all passing with no console errors; screenshot review found and fixed six problems (listed on the How-Claude-built-this page).

### Before you submit: checklist
- [ ] Spot-check 5+ dates and links in `data.js` against a reliable source
- [ ] Have a classmate try it with no instructions; note what confused them
- [ ] Add your own follow-up prompts to section 5 of `how-claude-built-this.html`

D3.js © Mike Bostock, ISC license.
