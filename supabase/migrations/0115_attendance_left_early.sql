-- A fourth attendance mark: the student came but left before the lesson was over (조퇴).
alter type public.attendance_status add value if not exists 'left_early';
