const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lessonPhase, canEnterLesson, minutesUntil, CLASSROOM_LINK, ENTRY_LEAD_MINUTES } = require('../src/lib/campus/classroom.ts');

const start = '2026-12-10T10:00:00.000Z';
const at = minutes => Date.parse(start) + minutes * 60000;

test('a booked lesson opens for entry ten minutes before it starts and closes when it ends', () => {
  assert.equal(ENTRY_LEAD_MINUTES, 10);
  assert.equal(lessonPhase(start, 50, at(-11)), 'upcoming');
  assert.equal(lessonPhase(start, 50, at(-10)), 'soon');
  assert.equal(lessonPhase(start, 50, at(-1)), 'soon');
  assert.equal(lessonPhase(start, 50, at(0)), 'live');
  assert.equal(lessonPhase(start, 50, at(49)), 'live');
  assert.equal(lessonPhase(start, 50, at(50)), 'ended');
  assert.deepEqual(['upcoming', 'soon', 'live', 'ended'].map(canEnterLesson), [false, true, true, false]);
});

test('an unreadable start time never opens the classroom', () => {
  assert.equal(lessonPhase('not a date', 50, at(0)), 'ended');
});

test('the countdown rounds up and stops at zero', () => {
  assert.equal(minutesUntil(start, at(-10)), 10);
  assert.equal(minutesUntil(start, at(-0.5)), 1);
  assert.equal(minutesUntil(start, at(5)), 0);
});

test('the temporary classroom is an https link', () => {
  assert.equal(new URL(CLASSROOM_LINK).protocol, 'https:');
});
