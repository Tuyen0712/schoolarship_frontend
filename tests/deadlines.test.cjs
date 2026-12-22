const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const ts = require('typescript');
const context = { exports: {}, Date };
vm.createContext(context);
vm.runInContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/utils/deadlines.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, context);
const { addDays, daysBetween, calendarDays, buildDeadlineEvents, deadlineTone } = context.exports;
const scholarship = (patch = {}) => ({ id: 's1', name: 'Scholarship', deadline: '2027-01-10', bookmarked: true, stage: 'not_started', keyDates: [], ...patch });
const milestone = (patch = {}) => ({ id: 'm1', scholarshipId: 's1', dueDate: '2027-01-07', title: 'Write essay', completed: false, ownerNote: '', priority: 'medium', ...patch });

test('calendar spans leap day and year boundary with Monday-first weeks', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(calendarDays('2027-01-01', 'month').length, 42);
  assert.equal(calendarDays('2027-01-01', 'month')[0], '2026-12-28');
  assert.equal(calendarDays('2027-01-03', 'week')[0], '2026-12-28');
  assert.equal(calendarDays('2027-01-03', 'week')[6], '2027-01-03');
  assert.equal(calendarDays('2027-01-03', 'day').join(), '2027-01-03');
  assert.equal(daysBetween('2027-03-15', '2027-03-13'), 2);
});
test('official dates appear without importing milestones; unrelated scholarships stay hidden', () => {
  const events = buildDeadlineEvents([scholarship(), scholarship({ id: 'hidden', bookmarked: false })], []);
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, 'official');
  assert.equal(events[0].date, '2027-01-10');
  assert.equal(events[0].time, undefined);
});
test('official key dates and their saved copies are not duplicated', () => {
  const key = { date: '2027-01-10', title: 'Apply', time: '17:00', timeZone: 'Europe/London' };
  const events = buildDeadlineEvents([scholarship({ keyDates: [key, key] })], [milestone({ dueDate: key.date, title: key.title })]);
  assert.equal(events.length, 1);
  assert.equal(events[0].milestone.id, 'm1');
  assert.equal(events[0].time, '17:00');
  assert.equal(events[0].timeZone, 'Europe/London');
});
test('submitted application completes main deadline but not later tasks', () => {
  const events = buildDeadlineEvents([scholarship({ stage: 'submitted', keyDates: [{ date: '2027-01-15', title: 'Send transcript' }] })], [milestone()]);
  assert.equal(events.find((e) => e.main).completed, true);
  assert.equal(events.find((e) => e.title === 'Send transcript').completed, false);
  assert.equal(events.find((e) => e.kind === 'personal').completed, false);
});
test('saved completion of a secondary official task is preserved', () => {
  const events = buildDeadlineEvents([scholarship({ keyDates: [{ date: '2027-01-07', title: 'Interview' }] })], [milestone({ title: 'Interview', completed: true })]);
  assert.equal(events.find((e) => e.title === 'Interview').completed, true);
});
test('personal work stays visible after unfollowing and is not merged with official deadlines', () => {
  const events = buildDeadlineEvents([scholarship({ bookmarked: false })], [milestone({ dueDate: '2027-01-10' })]);
  assert.equal(events.length, 2);
  assert.equal(events.filter((e) => e.kind === 'personal').length, 1);
  assert.equal(events.find((e) => e.kind === 'personal').main, false);
});
test('color boundaries include today and exactly seven days; completion overrides expiry', () => {
  const event = { date: '2027-01-10', completed: false };
  assert.equal(deadlineTone(event, '2027-01-10'), 'urgent');
  assert.equal(deadlineTone(event, '2027-01-03'), 'urgent');
  assert.equal(deadlineTone(event, '2027-01-02'), 'future');
  assert.equal(deadlineTone(event, '2027-01-11'), 'expired');
  assert.equal(deadlineTone({ ...event, completed: true }, '2027-01-11'), 'completed');
});
test('events are chronologically sorted and orphan records cannot crash the calendar', () => {
  const events = buildDeadlineEvents([scholarship()], [milestone(), milestone({ id: 'orphan', scholarshipId: 'missing' })]);
  assert.equal(events.length, 2);
  assert.equal(events[0].date, '2027-01-07');
});