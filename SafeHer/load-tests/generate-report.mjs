// SafeHer Route — Load-test report generator
// Reads results/summary.json (produced by baseline.js handleSummary) and emits:
//   - results/SafeHer-LoadTest-Report.xlsx  (Results + Performance Summary sheets,
//     with status colouring and in-cell data-bar charts; embeds PNG charts if present)
//   - results/chart-response-time.svg        (p95 response time per scenario)
//   - results/chart-throughput.svg           (requests handled per scenario)
//   - results/chart-percentiles.svg          (global latency percentiles)
//   - results/PERFORMANCE-SUMMARY.md         (human-readable summary report)
//
// Pure Node + exceljs. No network. Never invents results — every value comes
// from the measured summary.json; a scenario with 0 requests is reported as
// "NOT EXECUTED", never PASS.

import ExcelJS from 'exceljs';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const RESULTS = join(__dirname, 'results');
const SUMMARY_PATH = join(RESULTS, 'summary.json');

if (!existsSync(SUMMARY_PATH)) {
  console.error(`\n[report] ${SUMMARY_PATH} not found.`);
  console.error('[report] Run the load test first:  k6 run --no-usage-report baseline.js\n');
  process.exit(1);
}

const summary = JSON.parse(readFileSync(SUMMARY_PATH, 'utf8'));
const { meta, global: G, scenarios } = summary;

const ms = (x) => (x == null ? 'n/a' : `${Number(x).toFixed(1)} ms`);
const num = (x) => (x == null ? 0 : Number(x));
const pct = (x) => `${Number(x).toFixed(2)} %`;
const durationLabel = meta.duration || '60s';
const vus = meta.vus || 100;

// --------------------------------------------------------------------------
// 1) SVG charts
// --------------------------------------------------------------------------
function svgBarChart({ title, subtitle, items, valueFmt, unit, width = 1100, barColor = '#7c3aed' }) {
  const padL = 320, padR = 90, padT = 70, padB = 30, rowH = 22, gap = 6;
  const max = Math.max(1, ...items.map((i) => i.value));
  const chartW = width - padL - padR;
  const height = padT + padB + items.length * (rowH + gap);
  let bars = '';
  items.forEach((it, idx) => {
    const y = padT + idx * (rowH + gap);
    const w = Math.max(1, (it.value / max) * chartW);
    bars += `<text x="${padL - 10}" y="${y + rowH / 2 + 4}" text-anchor="end" font-size="11" fill="#334155">${esc(it.label)}</text>`;
    bars += `<rect x="${padL}" y="${y}" width="${w.toFixed(1)}" height="${rowH}" rx="3" fill="${it.color || barColor}"/>`;
    bars += `<text x="${padL + w + 6}" y="${y + rowH / 2 + 4}" font-size="11" fill="#0f172a">${valueFmt(it.value)}${unit || ''}</text>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Segoe UI, Arial, sans-serif">
<rect width="${width}" height="${height}" fill="#ffffff"/>
<text x="24" y="30" font-size="18" font-weight="700" fill="#1e1b4b">${esc(title)}</text>
<text x="24" y="50" font-size="12" fill="#64748b">${esc(subtitle)}</text>
${bars}
</svg>`;
}
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Response time per scenario (p95)
const rtItems = scenarios.map((s) => ({
  label: `${s.id}  ${s.endpoint}`.slice(0, 48),
  value: num(s.duration.p95),
  color: num(s.duration.p95) > 2000 ? '#dc2626' : num(s.duration.p95) > 1000 ? '#f59e0b' : '#7c3aed',
}));
writeFileSync(
  join(RESULTS, 'chart-response-time.svg'),
  svgBarChart({
    title: 'Response Time per Scenario — P95 (ms)',
    subtitle: `${vus} VUs · ${durationLabel} · target ${meta.target} · generated ${meta.generatedAt}`,
    items: rtItems,
    valueFmt: (v) => v.toFixed(0),
    unit: ' ms',
  })
);

// Throughput per scenario (requests handled)
const tpItems = scenarios.map((s) => ({
  label: `${s.id}  ${s.endpoint}`.slice(0, 48),
  value: num(s.requests),
  color: '#0ea5e9',
}));
writeFileSync(
  join(RESULTS, 'chart-throughput.svg'),
  svgBarChart({
    title: 'Throughput per Scenario — Requests Handled',
    subtitle: `Total ${G.totalRequests} requests · ${G.requestsPerSecond.toFixed(1)} req/s overall · ${vus} VUs · ${durationLabel}`,
    items: tpItems,
    valueFmt: (v) => v.toFixed(0),
    unit: '',
    barColor: '#0ea5e9',
  })
);

// Global latency percentiles
const rt = G.responseTimeMs;
const pctItems = [
  { label: 'Min', value: num(rt.min), color: '#22c55e' },
  { label: 'Average', value: num(rt.avg), color: '#7c3aed' },
  { label: 'Median (P50)', value: num(rt.med), color: '#7c3aed' },
  { label: 'P90', value: num(rt.p90), color: '#f59e0b' },
  { label: 'P95', value: num(rt.p95), color: '#f59e0b' },
  { label: 'P99', value: num(rt.p99), color: '#dc2626' },
  { label: 'Max', value: num(rt.max), color: '#dc2626' },
];
writeFileSync(
  join(RESULTS, 'chart-percentiles.svg'),
  svgBarChart({
    title: 'Global Response-Time Distribution (ms)',
    subtitle: `${G.totalRequests} requests · error rate ${pct(G.errorRatePct)} · ${vus} VUs · ${durationLabel}`,
    items: pctItems,
    valueFmt: (v) => v.toFixed(1),
    unit: ' ms',
    width: 900,
  })
);

// --------------------------------------------------------------------------
// 2) Excel workbook
// --------------------------------------------------------------------------
const wb = new ExcelJS.Workbook();
wb.creator = 'SafeHer Load Testing';
wb.created = new Date();

const PURPLE = 'FF4C1D95';
const HDR = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
const fillHeader = { type: 'pattern', pattern: 'solid', fgColor: { argb: PURPLE } };
const statusFill = {
  PASS: 'FFDCFCE7',
  FAIL: 'FFFEE2E2',
  'NOT EXECUTED': 'FFF1F5F9',
};
const statusFont = {
  PASS: 'FF166534',
  FAIL: 'FF991B1B',
  'NOT EXECUTED': 'FF475569',
};
const thin = { style: 'thin', color: { argb: 'FFE2E8F0' } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

// ---- Sheet 1: Load Test Results ----
const ws = wb.addWorksheet('Load Test Results', {
  views: [{ state: 'frozen', ySplit: 1 }],
});
const columns = [
  { header: 'Test Case ID', key: 'id', width: 12 },
  { header: 'Test Scenario', key: 'scenario', width: 38 },
  { header: 'API Endpoint', key: 'endpoint', width: 40 },
  { header: 'HTTP Method', key: 'method', width: 12 },
  { header: 'Virtual Users', key: 'vus', width: 13 },
  { header: 'Duration', key: 'duration', width: 10 },
  { header: 'Expected Result', key: 'expected', width: 20 },
  { header: 'Actual Result', key: 'actual', width: 40 },
  { header: 'Execution Status', key: 'status', width: 16 },
  { header: 'Response Time', key: 'rt', width: 34 },
  { header: 'Remarks', key: 'remarks', width: 36 },
  // analytic helpers (after the required 11):
  { header: 'P95 (ms)', key: 'p95', width: 11 },
  { header: 'Requests', key: 'reqs', width: 11 },
];
ws.columns = columns;
ws.getRow(1).eachCell((c) => {
  c.font = HDR;
  c.fill = fillHeader;
  c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  c.border = border;
});
ws.getRow(1).height = 26;

for (const s of scenarios) {
  const authLabel = s.auth === 'none' ? 'public' : s.auth;
  const expected = `HTTP ${s.expect.join(' / ')}`;
  const checkRate = s.checkRate == null ? null : s.checkRate * 100;
  const actual =
    s.status === 'NOT EXECUTED'
      ? 'Not executed — no requests recorded'
      : `Expected status in ${checkRate.toFixed(1)}% of ${s.requests} requests`;
  const rtText =
    s.status === 'NOT EXECUTED'
      ? 'n/a'
      : `avg ${ms(s.duration.avg)} · p95 ${ms(s.duration.p95)} · p99 ${ms(s.duration.p99)} · max ${ms(s.duration.max)}`;
  const row = ws.addRow({
    id: s.id,
    scenario: s.scenario,
    endpoint: s.endpoint,
    method: s.method,
    vus,
    duration: durationLabel,
    expected,
    actual,
    status: s.status,
    rt: rtText,
    remarks: `${s.remark} [${authLabel}]`,
    p95: s.status === 'NOT EXECUTED' ? null : Number(num(s.duration.p95).toFixed(1)),
    reqs: s.requests,
  });
  row.eachCell((c) => {
    c.border = border;
    c.alignment = { vertical: 'middle', wrapText: true };
  });
  const st = row.getCell('status');
  st.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusFill[s.status] } };
  st.font = { bold: true, color: { argb: statusFont[s.status] } };
  st.alignment = { vertical: 'middle', horizontal: 'center' };
  row.getCell('method').alignment = { vertical: 'middle', horizontal: 'center' };
  row.getCell('vus').alignment = { vertical: 'middle', horizontal: 'center' };
  row.getCell('duration').alignment = { vertical: 'middle', horizontal: 'center' };
}
// in-cell data bars on P95 and Requests columns (visual mini-charts)
const lastRow = ws.rowCount;
ws.addConditionalFormatting({
  ref: `L2:L${lastRow}`,
  rules: [{ type: 'dataBar', cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FFF59E0B' } }],
});
ws.addConditionalFormatting({
  ref: `M2:M${lastRow}`,
  rules: [{ type: 'dataBar', cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FF0EA5E9' } }],
});

// ---- Sheet 2: Performance Summary ----
const ps = wb.addWorksheet('Performance Summary');
ps.columns = [
  { header: 'Metric', key: 'k', width: 34 },
  { header: 'Value', key: 'v', width: 34 },
];
ps.getRow(1).eachCell((c) => {
  c.font = HDR;
  c.fill = fillHeader;
  c.border = border;
  c.alignment = { horizontal: 'center' };
});
const passCount = scenarios.filter((s) => s.status === 'PASS').length;
const failCount = scenarios.filter((s) => s.status === 'FAIL').length;
const neCount = scenarios.filter((s) => s.status === 'NOT EXECUTED').length;
const rows = [
  ['Target environment', meta.target],
  ['Virtual users (concurrency)', vus],
  ['Configured duration', durationLabel],
  ['Actual run duration', `${(num(meta.testRunDurationMs) / 1000).toFixed(1)} s`],
  ['Generated at (UTC)', meta.generatedAt],
  ['User JWT obtained', meta.userTokenOk ? 'yes' : 'NO — protected scenarios would fail'],
  ['Admin JWT obtained', meta.adminTokenOk ? 'yes' : 'NO — admin scenarios would fail'],
  ['— Throughput —', ''],
  ['Total requests', G.totalRequests],
  ['Requests per second (avg)', G.requestsPerSecond.toFixed(1)],
  ['Iterations completed', G.iterations],
  ['— Outcomes —', ''],
  ['Successful requests', G.successfulRequests],
  ['Failed requests (unexpected)', G.failedRequests],
  ['Error rate', pct(G.errorRatePct)],
  ['Scenario checks pass rate', pct(G.checksPassRatePct)],
  ['— Latency —', ''],
  ['Average response time', ms(rt.avg)],
  ['Minimum response time', ms(rt.min)],
  ['Maximum response time', ms(rt.max)],
  ['Median (P50)', ms(rt.med)],
  ['P90', ms(rt.p90)],
  ['P95', ms(rt.p95)],
  ['P99', ms(rt.p99)],
  ['— Data transfer —', ''],
  ['Data received', `${(num(G.dataReceivedBytes) / 1048576).toFixed(2)} MB`],
  ['Data sent', `${(num(G.dataSentBytes) / 1048576).toFixed(2)} MB`],
  ['— Scenario coverage —', ''],
  ['Total scenarios', scenarios.length],
  ['Passed', passCount],
  ['Failed', failCount],
  ['Not executed', neCount],
];
for (const [k, v] of rows) {
  const r = ps.addRow({ k, v });
  const isSection = String(k).startsWith('—');
  r.getCell('k').font = { bold: true };
  if (isSection) {
    r.getCell('k').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDE9FE' } };
    r.getCell('v').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDE9FE' } };
    r.getCell('k').font = { bold: true, color: { argb: PURPLE } };
  }
  r.eachCell((c) => (c.border = border));
}

// ---- Sheet 3: Charts (embed PNGs if a rasterizer produced them) ----
const chartPngs = [
  ['chart-response-time.png', 'chart-response-time.svg', 'Response time (P95) per scenario'],
  ['chart-throughput.png', 'chart-throughput.svg', 'Requests handled per scenario'],
  ['chart-percentiles.png', 'chart-percentiles.svg', 'Global latency distribution'],
];
if (chartPngs.some(([f]) => existsSync(join(RESULTS, f)))) {
  const cs = wb.addWorksheet('Charts');
  cs.getColumn(1).width = 20;
  const DISPLAY_W = 760; // on-sheet display width (px); height scaled to aspect
  let anchorRow = 0;
  for (const [file, svgFile, caption] of chartPngs) {
    const p = join(RESULTS, file);
    if (!existsSync(p)) continue;
    // derive aspect ratio from the source SVG dimensions
    let w = 1100, h = 600;
    try {
      const dm = readFileSync(join(RESULTS, svgFile), 'utf8').match(/width="(\d+)" height="(\d+)"/);
      if (dm) { w = +dm[1]; h = +dm[2]; }
    } catch (_) {}
    const dispH = Math.round(DISPLAY_W * (h / w));
    const title = cs.getCell(`A${anchorRow + 1}`);
    title.value = caption;
    title.font = { bold: true, size: 12, color: { argb: PURPLE } };
    const imgId = wb.addImage({ buffer: readFileSync(p), extension: 'png' });
    cs.addImage(imgId, { tl: { col: 0, row: anchorRow + 1 }, ext: { width: DISPLAY_W, height: dispH } });
    anchorRow += Math.ceil(dispH / 18) + 3; // leave vertical room before next chart
  }
}

const xlsxPath = join(RESULTS, 'SafeHer-LoadTest-Report.xlsx');
await wb.xlsx.writeFile(xlsxPath);

// --------------------------------------------------------------------------
// 3) Markdown performance summary
// --------------------------------------------------------------------------
const md = `# SafeHer Route — Load Test Performance Summary

**Tool:** Grafana k6  ·  **Baseline:** ${vus} virtual users · ${durationLabel} continuous
**Target (authorized test env):** ${meta.target}  ·  **Generated:** ${meta.generatedAt}
**Auth:** user JWT ${meta.userTokenOk ? '✅' : '❌'} · admin JWT ${meta.adminTokenOk ? '✅' : '❌'}

## Headline metrics
| Metric | Value |
|---|---|
| Total requests | ${G.totalRequests} |
| Requests / second (avg) | ${G.requestsPerSecond.toFixed(1)} |
| Successful requests | ${G.successfulRequests} |
| Failed requests (unexpected) | ${G.failedRequests} |
| Error rate | ${pct(G.errorRatePct)} |
| Scenario checks pass rate | ${pct(G.checksPassRatePct)} |
| Avg response time | ${ms(rt.avg)} |
| Min / Max | ${ms(rt.min)} / ${ms(rt.max)} |
| P90 / P95 / P99 | ${ms(rt.p90)} / ${ms(rt.p95)} / ${ms(rt.p99)} |
| Actual run duration | ${(num(meta.testRunDurationMs) / 1000).toFixed(1)} s |
| Data received / sent | ${(num(G.dataReceivedBytes) / 1048576).toFixed(2)} MB / ${(num(G.dataSentBytes) / 1048576).toFixed(2)} MB |

## Scenario coverage
- **Total scenarios:** ${scenarios.length}
- **Passed:** ${passCount}
- **Failed:** ${failCount}
- **Not executed:** ${neCount}

${failCount || neCount ? '### Scenarios needing attention\n' + scenarios.filter((s) => s.status !== 'PASS').map((s) => `- \`${s.id}\` ${s.endpoint} — **${s.status}** (checks ${s.checkRate == null ? 'n/a' : (s.checkRate * 100).toFixed(1) + '%'}, ${s.requests} reqs)`).join('\n') + '\n' : 'All scenarios behaved as expected under load.\n'}

## Charts
- \`results/chart-response-time.svg\` — P95 response time per scenario
- \`results/chart-throughput.svg\` — requests handled per scenario
- \`results/chart-percentiles.svg\` — global latency distribution

## Notes
- Metrics are measured directly from the k6 run (\`results/summary.json\`); no values are fabricated.
- Negative/authorization scenarios intentionally expect 4xx responses; those are **not** counted as errors (per-request \`responseCallback\` declares each scenario's expected status set).
- Tests ran against the in-memory mock store, so no real user data was read, modified, or deleted. Delete scenarios target a nonexistent id; profile updates touch only a benign field.
`;
writeFileSync(join(RESULTS, 'PERFORMANCE-SUMMARY.md'), md);

console.log(`[report] Wrote:
  ${xlsxPath}
  ${join(RESULTS, 'PERFORMANCE-SUMMARY.md')}
  ${join(RESULTS, 'chart-response-time.svg')}
  ${join(RESULTS, 'chart-throughput.svg')}
  ${join(RESULTS, 'chart-percentiles.svg')}
[report] Scenarios: ${scenarios.length} total · ${passCount} PASS · ${failCount} FAIL · ${neCount} NOT EXECUTED`);
