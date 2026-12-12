import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const OUTPUT_DIR = path.join(REPO_ROOT, 'public', 'guides');

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);

function findBrowserExecutable() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('Could not find Chrome or Edge executable for headless PDF generation.');
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatRich(text) {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

function renderBulletList(items, numbered = false) {
  const tag = numbered ? 'ol' : 'ul';
  const cls = numbered ? 'step-list' : 'point-list';
  return `<${tag} class="${cls}">
    ${items
      .map((item, idx) => {
        const cleanLead = numbered ? item.lead.replace(/^\d+\.\s+/, '') : item.lead;
        return `
      <li>
        <div class="lead-row">
          ${numbered ? `<span class="step-num">${idx + 1}</span>` : '<span class="dot"></span>'}
          <span class="lead-text">${formatRich(cleanLead)}</span>
        </div>
        ${
          item.details && item.details.length > 0
            ? `<ul class="sub-list">
                ${item.details.map((d) => `<li>${formatRich(d)}</li>`).join('')}
              </ul>`
            : ''
        }
      </li>`;
      })
      .join('')}
  </${tag}>`;
}

function renderPlaybookHtml(pb) {
  const codeBadge = pb.code === 'LAB' ? 'FINAL LAB' : pb.code.startsWith('B') ? `BOSS ${pb.code}` : `LESSON ${pb.code}`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(pb.code)} — ${escapeHtml(pb.title)}</title>
  <style>
    @page {
      size: letter;
      margin: 0;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    html, body {
      width: 8.5in;
      background: #ffffff;
      color: #0f172a;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
      font-size: 8.75pt;
      line-height: 1.34;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    code {
      font-family: "Cascadia Mono", "Consolas", "SFMono-Regular", monospace;
      font-size: 7.9pt;
      background: #f1f5f9;
      border: 0.5pt solid #cbd5e1;
      border-radius: 2pt;
      padding: 0.3pt 2.4pt;
      color: #0369a1;
    }
    strong {
      font-weight: 700;
      color: #0f172a;
    }

    .page {
      width: 8.5in;
      height: 11in;
      padding: 0.36in 0.44in 0.3in;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      break-after: page;
      overflow: hidden;
    }
    .page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .page-body {
      display: flex;
      flex-direction: column;
      gap: 8.5pt;
    }

    /* Page 1 Header */
    .hero {
      border-bottom: 1.5pt solid #0f172a;
      padding-bottom: 6pt;
    }
    .hero-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8pt;
      margin-bottom: 3.5pt;
    }
    .badge {
      display: inline-block;
      background: #0f172a;
      color: #d8ff00;
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 7.4pt;
      font-weight: 700;
      letter-spacing: 0.08em;
      padding: 2pt 6pt;
      border-radius: 2pt;
    }
    .guide-tag {
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 7.2pt;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #475569;
    }
    h1 {
      font-size: 17.2pt;
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1.14;
      color: #0f172a;
    }
    .subtitle {
      margin-top: 2pt;
      font-size: 9pt;
      color: #475569;
      font-weight: 500;
    }

    /* Flow Strip */
    .flow-strip {
      background: #f8fafc;
      border: 0.75pt solid #cbd5e1;
      border-left: 3pt solid #0284c7;
      border-radius: 3pt;
      padding: 5pt 8pt;
    }
    .flow-label {
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 6.6pt;
      font-weight: 700;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: #0284c7;
      margin-bottom: 1.5pt;
    }
    .flow-code {
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 7.8pt;
      font-weight: 600;
      color: #0f172a;
      line-height: 1.32;
    }

    /* Production Topology Blueprint Card */
    .topology-box {
      background: #0f172a;
      color: #f1f5f9;
      border-radius: 3.5pt;
      border-left: 3pt solid #38bdf8;
      padding: 6.5pt 9pt;
    }
    .topology-label {
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 6.7pt;
      font-weight: 700;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: #38bdf8;
      margin-bottom: 3.5pt;
    }
    .topology-pre {
      font-family: "Cascadia Mono", "Consolas", "SFMono-Regular", monospace;
      font-size: 7.55pt;
      line-height: 1.34;
      color: #e2e8f0;
      white-space: pre;
      overflow: hidden;
    }

    /* Running Header (Pages 2 & 3) */
    .running-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1pt solid #cbd5e1;
      padding-bottom: 4pt;
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 7.2pt;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #475569;
    }
    .running-header strong {
      color: #0f172a;
    }

    /* Section Headings */
    .section-title {
      display: flex;
      align-items: center;
      gap: 6pt;
      font-size: 9.7pt;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: #0f172a;
      margin-bottom: 4pt;
    }
    .sec-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 13.5pt;
      height: 13.5pt;
      border-radius: 2pt;
      background: #e0f2fe;
      color: #0369a1;
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 7.3pt;
      font-weight: 800;
      flex-shrink: 0;
    }

    /* Nested Point & Step Lists */
    .point-list, .step-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 4.5pt;
    }
    .lead-row {
      display: flex;
      align-items: flex-start;
      gap: 5pt;
    }
    .dot {
      width: 4.2pt;
      height: 4.2pt;
      border-radius: 50%;
      background: #0284c7;
      margin-top: 3.8pt;
      flex-shrink: 0;
    }
    .step-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 12.5pt;
      height: 12.5pt;
      border-radius: 50%;
      background: #0f172a;
      color: #ffffff;
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 7pt;
      font-weight: 700;
      margin-top: 0.4pt;
      flex-shrink: 0;
    }
    .lead-text {
      font-weight: 700;
      color: #0f172a;
      font-size: 8.85pt;
    }
    .sub-list {
      list-style: none;
      margin-top: 1.8pt;
      margin-left: 15pt;
      display: flex;
      flex-direction: column;
      gap: 1.5pt;
    }
    .sub-list li {
      position: relative;
      padding-left: 7.5pt;
      font-size: 8.25pt;
      color: #334155;
      line-height: 1.3;
    }
    .sub-list li::before {
      content: "›";
      position: absolute;
      left: 0;
      top: 0;
      color: #0284c7;
      font-weight: 700;
    }

    /* Simulator vs. Production Reality Card */
    .reality-box {
      border: 0.75pt solid #cbd5e1;
      border-radius: 3.5pt;
      overflow: hidden;
      background: #ffffff;
    }
    .reality-header {
      background: #f1f5f9;
      border-bottom: 0.6pt solid #cbd5e1;
      padding: 4pt 8pt;
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 7pt;
      font-weight: 800;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: #0f172a;
    }
    .reality-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      border-bottom: 0.6pt solid #e2e8f0;
    }
    .reality-col {
      padding: 5.5pt 8pt;
    }
    .reality-col + .reality-col {
      border-left: 0.6pt solid #e2e8f0;
    }
    .reality-col-tag {
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 6.7pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #0369a1;
      margin-bottom: 2pt;
    }
    .reality-col p {
      font-size: 8.15pt;
      color: #334155;
      line-height: 1.3;
    }
    .caveat-bar {
      background: #fffbeb;
      border-left: 3pt solid #d97706;
      padding: 5pt 8pt;
      font-size: 8.15pt;
      color: #451a03;
      line-height: 1.3;
    }
    .caveat-tag {
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 6.8pt;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #b45309;
      margin-right: 4pt;
    }

    /* Trade-off / Decision Matrix Table */
    table.tradeoffs {
      width: 100%;
      border-collapse: collapse;
      font-size: 8pt;
      border: 0.75pt solid #cbd5e1;
    }
    table.tradeoffs th {
      background: #0f172a;
      color: #f8fafc;
      text-align: left;
      padding: 4pt 6pt;
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 7pt;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    table.tradeoffs td {
      padding: 4.2pt 6pt;
      border-top: 0.6pt solid #cbd5e1;
      vertical-align: top;
      color: #334155;
      line-height: 1.28;
    }
    table.tradeoffs tr:nth-child(even) td {
      background: #f8fafc;
    }
    table.tradeoffs td:first-child {
      font-weight: 700;
      color: #0f172a;
      width: 24%;
    }
    table.tradeoffs td:nth-child(2) {
      width: 39%;
    }
    table.tradeoffs td:nth-child(3) {
      width: 37%;
    }

    /* Rules of Thumb Cheat Sheet */
    .rules-box {
      background: #f0fdf4;
      border: 0.75pt solid #bbf7d0;
      border-left: 3pt solid #059669;
      border-radius: 3.5pt;
      padding: 6.5pt 8.5pt;
    }
    .rules-title {
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 7.1pt;
      font-weight: 800;
      letter-spacing: 0.07em;
      text-transform: uppercase;
      color: #047857;
      margin-bottom: 3.5pt;
    }
    .rules-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 2.8pt;
    }
    .rules-list li {
      position: relative;
      padding-left: 10pt;
      font-size: 8.2pt;
      color: #14532d;
      line-height: 1.3;
    }
    .rules-list li::before {
      content: "→";
      position: absolute;
      left: 0;
      top: 0;
      color: #059669;
      font-weight: 800;
    }

    /* Scale Boundaries Box */
    .scale-box {
      background: #f8fafc;
      border: 0.75pt solid #cbd5e1;
      border-left: 3pt solid #0f172a;
      border-radius: 3pt;
      padding: 6pt 8.5pt;
    }

    /* Failure Modes Grid */
    .failure-list {
      display: flex;
      flex-direction: column;
      gap: 3.8pt;
    }
    .failure-row {
      display: grid;
      grid-template-columns: 34% 1fr;
      gap: 7.5pt;
      border: 0.6pt solid #e2e8f0;
      border-radius: 3pt;
      padding: 4pt 6.5pt;
      background: #ffffff;
    }
    .failure-what {
      font-size: 8.1pt;
      font-weight: 700;
      color: #b91c1c;
      line-height: 1.28;
    }
    .failure-fix {
      font-size: 8.1pt;
      color: #1e293b;
      line-height: 1.28;
    }
    .failure-fix .guard-tag {
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 6.8pt;
      font-weight: 700;
      color: #047857;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-right: 4pt;
    }

    /* Interview Q&A Cards */
    .qa-list {
      display: flex;
      flex-direction: column;
      gap: 4.8pt;
    }
    .qa-card {
      border: 0.75pt solid #cbd5e1;
      border-radius: 3pt;
      padding: 5pt 7.5pt;
      background: #ffffff;
    }
    .qa-q {
      font-size: 8.45pt;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.25;
    }
    .qa-q-tag {
      display: inline-block;
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 6.9pt;
      font-weight: 800;
      color: #0369a1;
      background: #e0f2fe;
      padding: 0.4pt 3.8pt;
      border-radius: 2pt;
      margin-right: 4pt;
      vertical-align: 0.4pt;
    }
    .qa-short {
      margin-top: 2pt;
      font-size: 8.2pt;
      font-weight: 600;
      color: #047857;
      line-height: 1.28;
    }
    .qa-points {
      list-style: none;
      margin-top: 2pt;
      margin-left: 5pt;
      display: flex;
      flex-direction: column;
      gap: 1.4pt;
    }
    .qa-points li {
      position: relative;
      padding-left: 7.5pt;
      font-size: 7.95pt;
      color: #334155;
      line-height: 1.28;
    }
    .qa-points li::before {
      content: "•";
      position: absolute;
      left: 0;
      color: #0f172a;
      font-weight: 700;
    }

    /* Footer */
    .page-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-top: 0.75pt solid #cbd5e1;
      padding-top: 4pt;
      margin-top: 4pt;
      font-family: "Cascadia Mono", Consolas, monospace;
      font-size: 6.9pt;
      color: #64748b;
    }
  </style>
</head>
<body>
  <!-- PAGE 1: MENTAL MODEL, REAL PRODUCTION TOPOLOGY & SIMULATOR VS. REALITY -->
  <section class="page">
    <div class="page-body">
      <header class="hero">
        <div class="hero-top">
          <span class="badge">${escapeHtml(codeBadge)}</span>
          <span class="guide-tag">Operational &amp; Staff Interview Study Playbook · Plain English</span>
        </div>
        <h1>${escapeHtml(pb.title)}</h1>
        <div class="subtitle">${escapeHtml(pb.subtitle)}</div>
      </header>

      <div class="flow-strip">
        <div class="flow-label">End-to-End Request &amp; Data Path</div>
        <div class="flow-code">${escapeHtml(pb.architectureFlow)}</div>
      </div>

      <div class="topology-box">
        <div class="topology-label">Real Production Topology &amp; Routing Anatomy</div>
        <pre class="topology-pre">${escapeHtml(pb.topologyDiagram.trim())}</pre>
      </div>

      <div>
        <div class="section-title"><span class="sec-num">1</span>The Straight Answer (Myth-Busting, No Hand-Waving)</div>
        ${renderBulletList(pb.straightAnswer, false)}
      </div>

      <div class="reality-box">
        <div class="reality-header">What the Board Simplifies vs. Production Reality</div>
        <div class="reality-grid">
          <div class="reality-col">
            <div class="reality-col-tag">On the Board (Simulator)</div>
            <p>${formatRich(pb.simulatorVsProd.boardShows)}</p>
          </div>
          <div class="reality-col">
            <div class="reality-col-tag">In Real Production</div>
            <p>${formatRich(pb.simulatorVsProd.prodReality)}</p>
          </div>
        </div>
        <div class="caveat-bar">
          <span class="caveat-tag">#1 Caveat Teams Regret:</span>${formatRich(pb.simulatorVsProd.biggestCaveat)}
        </div>
      </div>
    </div>

    <footer class="page-footer">
      <span>System Design Lab · ${escapeHtml(codeBadge)}: ${escapeHtml(pb.title)}</span>
      <span>Page 1 of 3</span>
    </footer>
  </section>

  <!-- PAGE 2: OPERATIONAL MIGRATION RUNBOOK, DECISION MATRIX & RULES OF THUMB -->
  <section class="page">
    <div class="page-body">
      <div class="running-header">
        <span><strong>${escapeHtml(codeBadge)}</strong> · ${escapeHtml(pb.title)}</span>
        <span>Operational Runbook · Decision Matrix · Rules of Thumb</span>
      </div>

      <div>
        <div class="section-title"><span class="sec-num">2</span>How You Actually Migrate &amp; Run It in Production</div>
        ${renderBulletList(pb.operationalSteps, true)}
      </div>

      <div>
        <div class="section-title"><span class="sec-num">3</span>Workload &amp; Architecture Decision Matrix</div>
        <table class="tradeoffs">
          <thead>
            <tr>
              <th>Workload / Choice</th>
              <th>When It Wins (Real Tools)</th>
              <th>Watch Out</th>
            </tr>
          </thead>
          <tbody>
            ${pb.tradeoffTable
              .map(
                (row) => `
              <tr>
                <td>${formatRich(row.option)}</td>
                <td>${formatRich(row.whenItWins)}</td>
                <td>${formatRich(row.watchOut)}</td>
              </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>

      <div class="rules-box">
        <div class="rules-title">Staff-Level Rules of Thumb (Interview Cheat Sheet)</div>
        <ul class="rules-list">
          ${pb.rulesOfThumb.map((rule) => `<li>${formatRich(rule)}</li>`).join('')}
        </ul>
      </div>
    </div>

    <footer class="page-footer">
      <span>System Design Lab · ${escapeHtml(codeBadge)}: ${escapeHtml(pb.title)}</span>
      <span>Page 2 of 3</span>
    </footer>
  </section>

  <!-- PAGE 3: SCALE BOUNDARIES, FAILURE MODES & DEEP-DIVE INTERVIEW Q&A -->
  <section class="page">
    <div class="page-body">
      <div class="running-header">
        <span><strong>${escapeHtml(codeBadge)}</strong> · ${escapeHtml(pb.title)}</span>
        <span>Scale Limits · Failure Modes · Interview Q&amp;A</span>
      </div>

      <div class="scale-box">
        <div class="section-title"><span class="sec-num">4</span>Where This Stops &amp; What Takes Over Next</div>
        ${renderBulletList(pb.scaleBoundaries, false)}
      </div>

      <div>
        <div class="section-title"><span class="sec-num">5</span>Real Production Failure Modes &amp; Guardrails</div>
        <div class="failure-list">
          ${pb.failureModes
            .map(
              (fm) => `
            <div class="failure-row">
              <div class="failure-what">${formatRich(fm.failure)}</div>
              <div class="failure-fix"><span class="guard-tag">Guardrail:</span>${formatRich(fm.guardrail)}</div>
            </div>`,
            )
            .join('')}
        </div>
      </div>

      <div>
        <div class="section-title"><span class="sec-num">6</span>Deep-Dive Interview Questions (Plain-English Answers)</div>
        <div class="qa-list">
          ${pb.interviewQA
            .map(
              (qa, i) => `
            <div class="qa-card">
              <div class="qa-q"><span class="qa-q-tag">Q${i + 1}</span>${formatRich(qa.question)}</div>
              <div class="qa-short">${formatRich(qa.shortAnswer)}</div>
              <ul class="qa-points">
                ${qa.keyPoints.map((pt) => `<li>${formatRich(pt)}</li>`).join('')}
              </ul>
            </div>`,
            )
            .join('')}
        </div>
      </div>
    </div>

    <footer class="page-footer">
      <span>flowysystemdesigngame.vercel.app · Plain-English Operational Playbook</span>
      <span>Page 3 of 3</span>
    </footer>
  </section>
</body>
</html>`;
}

function countPdfPages(pdfBuffer) {
  const text = pdfBuffer.toString('latin1');
  const matches = text.match(/\/Type\s*\/Page\b/g);
  return matches ? matches.length : 0;
}

async function main() {
  const browser = findBrowserExecutable();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'strata-pdfs-'));
  const bundlePath = path.join(tmpDir, 'playbooks.mjs');

  try {
    await build({
      entryPoints: [path.join(REPO_ROOT, 'src', 'data', 'lessonPlaybooks.ts')],
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile: bundlePath,
      logLevel: 'silent',
    });

    const mod = await import(pathToFileURL(bundlePath).href);
    const playbooks = mod.ALL_LESSON_PLAYBOOKS;
    if (!Array.isArray(playbooks) || playbooks.length !== 15) {
      throw new Error(`Expected 15 lesson playbooks, found ${playbooks?.length ?? 0}`);
    }

    fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    let allThreePages = true;
    for (const pb of playbooks) {
      const htmlPath = path.join(tmpDir, `${pb.missionId}.html`);
      const pdfPath = path.join(OUTPUT_DIR, pb.pdfFilename);
      fs.writeFileSync(htmlPath, renderPlaybookHtml(pb), 'utf8');

      const fileUrl = pathToFileURL(htmlPath).href;
      execFileSync(
        browser,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--no-pdf-header-footer',
          `--print-to-pdf=${pdfPath}`,
          fileUrl,
        ],
        { stdio: 'pipe', timeout: 30000 },
      );

      const bytes = fs.readFileSync(pdfPath);
      const pageCount = countPdfPages(bytes);
      const sizeKb = (bytes.length / 1024).toFixed(1);
      if (pageCount !== 3) {
        allThreePages = false;
      }
      console.log(`${pb.code.padEnd(4)} -> ${pb.pdfFilename.padEnd(36)} | ${pageCount} pages | ${sizeKb} KB`);
    }

    if (!allThreePages) {
      throw new Error('One or more generated PDFs did not equal exactly 3 pages!');
    }
    console.log(`\nGenerated all ${playbooks.length} 3-page study playbook PDFs in ${OUTPUT_DIR}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
