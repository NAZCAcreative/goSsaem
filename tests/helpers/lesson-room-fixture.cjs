const { createTestDb } = require('./local-db.cjs');

const calls = {
  public_lesson_catalog: ['p_filters', 'p_lesson'],
  lesson_booking_slots: ['p_lesson', 'p_day'],
  reserve_lesson: ['p_lesson', 'p_start'],
  checkout_free_booking: ['p_enrollment', 'p_coupon'],
  session_access: ['p_session'],
  lesson_room: ['p_session'],
  lesson_room_write: ['p_session', 'p_kind', 'p_body'],
  lesson_room_erase: ['p_note'],
};

/** A private, in-memory Postgres with the same migrations and RPCs as the app. */
async function openLessonRoomFixture({ teacher, students }) {
  const db = await createTestDb();
  const sessions = [];
  async function asAccount(id, fn) {
    return db.transaction(async tx => {
      await tx.exec(id ? 'set local role authenticated' : 'set local role anon');
      await tx.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.role',$2,true)",
        [id ?? '', id ? 'authenticated' : 'anon']);
      return fn(tx);
    });
  }

  try {
    for (const account of [teacher, ...students]) {
      await db.query('insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)',
        [account.id, account.email, { role: account.role, name: account.name }]);
    }
    for (const status of ['review_pending', 'approved']) {
      await db.query('update public.teacher_applications set status=$1 where profile_id=$2', [status, teacher.id]);
    }
    // The administrators let teachers open group lessons of four.
    await db.query('update public.platform_settings set lesson_capacity=4');
    for (const [title, minutes] of [['Korean at the market', 8], ['Korean at the cafe', 3 * 24 * 60]]) {
      const start = new Date(Math.floor(Date.now() / 60000) * 60000 + minutes * 60000).toISOString();
      const { rows } = await asAccount(teacher.id, tx => tx.query('select public.create_teacher_lesson($1) as lesson', [{
        title, scheduledAt: start, type: 'group', category: '회화', price: 0, capacity: 4, durationMinutes: 50,
      }]));
      const { sessionId: id, lessonId } = rows[0].lesson;
      const meetingUrl = sessions.length ? null : 'https://meet.google.com/local-classroom-fixture';
      if (meetingUrl) {
        await asAccount(teacher.id, tx => tx.query('select public.set_session_meeting($1,$2)', [id, meetingUrl]));
      }
      sessions.push({ title, start, id, lessonId, meetingUrl });
    }
  } catch (error) {
    await db.close();
    throw error;
  }

  return {
    db, sessions, close: () => db.close(),
    async rpc(id, name, body = {}) {
      if (!Object.hasOwn(calls, name)) throw new Error('Unknown lesson room fixture RPC ' + name);
      const args = calls[name].map(key => body[key] ?? (key === 'p_filters' ? {} : null));
      const parameters = args.map((_, i) => '$' + (i + 1)).join(',');
      const { rows } = await asAccount(id, tx => tx.query('select public.' + name + '(' + parameters + ') as value', args));
      return rows[0].value;
    },
  };
}

module.exports = { openLessonRoomFixture };
