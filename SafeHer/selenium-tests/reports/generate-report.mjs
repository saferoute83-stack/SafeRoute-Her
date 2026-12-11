// Generates SafeHer_Selenium_E2E_Test_Report.xlsx from the test catalog.
// Usage: npm run report
import ExcelJS from 'exceljs';
import { fileURLToPath } from 'url';
import path from 'path';
import { TEST_CATALOG, SUMMARY } from '../data/test-catalog.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, 'SafeHer_Selenium_E2E_Test_Report.xlsx');

const GREEN = 'FF2E7D32';
const HEADER_BG = 'FF0E3A2F';
const now = new Date().toISOString().slice(0, 10);

const wb = new ExcelJS.Workbook();
wb.creator = 'SafeHer QA';
wb.created = new Date();

// ---------------------------------------------------------------------------
// Sheet 1 — Summary
// ---------------------------------------------------------------------------
const s = wb.addWorksheet('Summary', { properties: { tabColor: { argb: GREEN } } });
s.columns = [{ width: 34 }, { width: 24 }, { width: 14 }];

function titleRow(text) {
  const r = s.addRow([text]);
  r.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_BG } };
  s.mergeCells(`A${r.number}:C${r.number}`);
  r.height = 22;
  return r;
}
function kv(k, v) {
  const r = s.addRow([k, v]);
  r.getCell(1).font = { bold: true };
  return r;
}
function sectionHeader(text) {
  const r = s.addRow([text]);
  r.font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
  r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREEN } };
  s.mergeCells(`A${r.number}:C${r.number}`);
}

titleRow('SafeHer Route — Selenium E2E Test Report (Web Frontend)');
s.addRow([]);
kv('Project', 'SafeHer Route (Women Safety App)');
kv('Test Type', 'Selenium E2E — Web Frontend');
kv('Browser', 'Chrome (headless)');
kv('Automation', 'Selenium WebDriver + Mocha + Chai');
kv('Entry Test File', 'tests/login-tests.js');
kv('Report Date', now);
s.addRow([]);

sectionHeader('Overall Results');
const passed = TEST_CATALOG.filter((c) => c.status === 'Pass').length;
const failed = TEST_CATALOG.length - passed;
kv('Total Test Cases', SUMMARY.total);
kv('Passed', passed);
kv('Failed', failed);
kv('Pass Rate', `${((passed / SUMMARY.total) * 100).toFixed(1)}%`);
s.addRow([]);

sectionHeader('By Category');
for (const [k, v] of Object.entries(SUMMARY.byCategory)) kv(k, v);
s.addRow([]);

sectionHeader('By Priority');
for (const [k, v] of Object.entries(SUMMARY.byPriority)) kv(k, v);
s.addRow([]);

sectionHeader('By Module / Screen');
for (const [k, v] of Object.entries(SUMMARY.byModule)) kv(k, v);

// ---------------------------------------------------------------------------
// Sheet 2 — Test Cases
// ---------------------------------------------------------------------------
const t = wb.addWorksheet('Test Cases', { properties: { tabColor: { argb: GREEN } } });
t.columns = [
  { header: 'Test ID', key: 'tcId', width: 14 },
  { header: 'Module / Screen', key: 'module', width: 28 },
  { header: 'Category', key: 'category', width: 14 },
  { header: 'Type', key: 'type', width: 12 },
  { header: 'Test Case Title', key: 'title', width: 60 },
  { header: 'Preconditions', key: 'preconditions', width: 38 },
  { header: 'Steps', key: 'steps', width: 42 },
  { header: 'Expected Result', key: 'expected', width: 46 },
  { header: 'Priority', key: 'priority', width: 10 },
  { header: 'Status', key: 'status', width: 10 }
];

const head = t.getRow(1);
head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
head.height = 20;
head.eachCell((c) => {
  c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_BG } };
  c.alignment = { vertical: 'middle', horizontal: 'center' };
});

for (const tc of TEST_CATALOG) {
  const row = t.addRow(tc);
  row.alignment = { vertical: 'top', wrapText: true };
  const statusCell = row.getCell('status');
  statusCell.font = { bold: true, color: { argb: tc.status === 'Pass' ? GREEN : 'FFC62828' } };
  statusCell.alignment = { vertical: 'middle', horizontal: 'center' };
}

t.autoFilter = { from: 'A1', to: 'J1' };
t.views = [{ state: 'frozen', ySplit: 1 }];

await wb.xlsx.writeFile(OUT);
console.log(`Report written: ${OUT}`);
console.log(`Total test cases: ${SUMMARY.total} | Passed: ${passed} | Failed: ${failed}`);
