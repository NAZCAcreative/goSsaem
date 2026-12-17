const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lessonPhase, canEnterLesson, canVisitClassroom, classroomDestination, minutesUntil, ENTRY_LEAD_MINUTES } = require('../src/lib/campus/classroom.ts');
const { classroomNoteColors } = require('../src/lib/campus/note-colors.ts');

test('classroom papers keep separate colours across both boards, including a full class and former students', () => {
  const members = Array.from({ length: 100 }, (_, i) => ({ id: 'student-' + i }));
  const notes = [
    { author: 'student-9', kind: 'wish' },
    { author: 'teacher', kind: 'guestbook', teacher: true },
    { author: 'former-student', kind: 'guestbook' },
    { author: 'student-9', kind: 'guestbook' },
  ];
  const colors = classroomNoteColors({ members, notes });
  assert.equal(colors.size, 102);
  assert.equal(new Set(colors.values()).size, colors.size);
  assert.deepEqual(classroomNoteColors({ members, notes: notes.toReversed() }), colors);
  const edited = classroomNoteColors({ members, notes: notes.slice(0, -1) });
  assert.deepEqual(edited, colors);
  const draftColors = classroomNoteColors({ members, notes }, 'pending-student');
  assert.equal(draftColors.size, colors.size + 1);
  assert.deepEqual(draftColors, classroomNoteColors({ members, notes: [...notes, { author: 'pending-student', kind: 'guestbook' }] }));
  const firstGroup = classroomNoteColors({ members: members.slice(0, 8), notes: [] });
  for (const [id, color] of firstGroup) assert.equal(colors.get(id), color);
});

const start = '2026-12-10T10:00:00.000Z';
const at = minutes => Date.parse(start) + minutes * 60000;

test('the campus room link follows the active reservation even when the live lesson is days away', () => {
  const now = at(-3 * 24 * 60);
  const booking = { status: 'pending_payment', sessionStatus: 'scheduled', scheduledAt: start, expiresAt: new Date(now + 15 * 60000).toISOString() };
  assert.equal(canVisitClassroom(booking, now), true);
  assert.equal(canVisitClassroom(booking, now + 15 * 60000), false);
  for (const change of [{ expiresAt: null }, { expiresAt: 'invalid' }, { status: 'cancelled' }, { sessionStatus: 'cancelled' }, { scheduledAt: new Date(now).toISOString() }]) {
    assert.equal(canVisitClassroom({ ...booking, ...change }, now), false);
  }
  assert.equal(canVisitClassroom({ ...booking, status: 'confirmed', expiresAt: null }, now), true);
});

test('the live lesson opens ten minutes before it starts and closes when it ends', () => {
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

test('a lesson is joined in its own classroom, in the live lesson window only, never by an outside link', () => {
  const open = {
    id: 'lesson-1', status: 'scheduled', scheduledAt: start, durationMinutes: 50,
    serverNow: new Date(at(-10)).toISOString(), canJoin: false, meetingUrl: 'https://meet.google.com/abc-defg-hij',
  };
  assert.deepEqual(classroomDestination(open), { url: '/student/campus/class/lesson-1' });
  assert.deepEqual(classroomDestination({ ...open, status: 'ongoing', meetingUrl: null }), { url: '/student/campus/class/lesson-1' });
  assert.equal(classroomDestination({ ...open, status: 'cancelled' }), null);
  assert.equal(classroomDestination({ ...open, serverNow: new Date(at(-11)).toISOString() }), null);
  assert.equal(classroomDestination({ ...open, serverNow: new Date(at(50)).toISOString() }), null);
});
