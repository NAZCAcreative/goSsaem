begin;
-- A teacher's lesson and schedule lists are read a page at a time, filtered and ordered. With thousands of rows each
-- page must come from an index, not from sorting everything the teacher has.
create index if not exists lesson_sessions_teacher_time_idx on public.lesson_sessions(teacher_id, scheduled_at, id);
create index if not exists lesson_sessions_lesson_idx on public.lesson_sessions(teacher_lesson_id, scheduled_at);
create index if not exists teacher_lessons_teacher_created_idx on public.teacher_lessons(teacher_id, created_at desc, id);
commit;
