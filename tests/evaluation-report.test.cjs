const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const context = { exports: {}, Date, Intl, window: {} };
vm.createContext(context);
vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/utils/evaluationReport.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, context);
const input = {
  studentName: 'Student <script>alert(1)</script>', generatedAt: new Date('2026-12-22T12:00:00Z'),
  scholarship: { name: 'Test Scholarship', code: 'TEST', organization: 'University', country: 'VN', deadline: '2027-01-10', fundingValue: 'Full', officialUrl: 'javascript:alert(1)', approvedAt: '2026-12-01' },
  assessment: { overallScore: 75, status: 'partial', verdictLabel: '', metCount: 1, partialCount: 1, missingCount: 0, missingDocs: ['CV'], topActionItems: ['Upload <CV>'], evaluatedCriteria: [{ label: 'Language', status: 'met', studentValue: '7.0', reasoning: 'Meets threshold', requiredSummary: 'IELTS 6.5', quoteText: '<img src=x onerror=alert(1)>', quoteSource: 'Provider' }] },
};
test('report escapes untrusted text and rejects non-HTTP sources', () => {
  const html = context.exports.buildEvaluationReport(input);
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(!html.includes('href="javascript:'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('Upload &lt;CV&gt;'));
  assert.ok(html.includes('75%'));
  assert.ok(html.includes('IELTS 6.5'));
  assert.ok(html.includes('size:A4'));
});
test('an unevaluated scholarship does not display misleading scores', () => {
  const html = context.exports.buildEvaluationReport({ ...input, assessment: { ...input.assessment, evaluatedCriteria: [] } });
  assert.ok(!html.includes('75%'));
  assert.ok(html.includes('lang="vi"'));
});
test('popup blocking is reported to caller', () => {
  context.window.open = () => null;
  assert.throws(() => context.exports.exportEvaluationReport(input));
});
test('export opens a report, isolates opener and supports printing again', () => {
  let written = '', printCount = 0, click;
  const popup = { opener: {}, closed: false, focus() {}, print() { printCount++; }, close() {}, setTimeout(fn) { fn(); }, document: { open() {}, write(html) { written = html; }, close() {}, getElementById() { return { addEventListener(event, callback) { click = callback; } }; } } };
  context.window.open = () => popup;
  context.exports.exportEvaluationReport(input);
  assert.equal(popup.opener, null);
  assert.ok(written.includes('Test Scholarship'));
  assert.equal(printCount, 1);
  click();
  assert.equal(printCount, 2);
});