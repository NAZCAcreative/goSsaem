begin;
-- A student's card: the nickname they go by on campus, a short introduction, what they love about Korea
-- and the look of their student ID. The student decides whether other students may see it.
create table if not exists public.student_cards (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  nickname text check (nickname is null or (char_length(btrim(nickname)) between 2 and 16 and nickname !~ '[[:cntrl:]<>]')),
  intro text not null default '' check (char_length(intro) <= 120 and intro !~ '[<>]'),
  favorite_word text not null default '' check (char_length(favorite_word) <= 16 and favorite_word !~ '[<>]'),
  interests text[] not null default '{}' check (
    cardinality(interests) <= 6 and interests <@ array[
      'kpop','kdrama','kmovie','webtoon','variety','kfood','streetfood','kbbq','cafe','kbeauty','kfashion','hanbok',
      'hangul','calligraphy','history','palace','templestay','travel','seoul','busan','jeju','hiking','blossom',
      'noraebang','taekwondo','esports','topik','study','work','friends'
    ]::text[]),
  theme text not null default 'blossom' check (theme in ('blossom','hanbok','palace','seoul','jeju','maple')),
  is_public boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.student_cards enable row level security;
revoke all on table public.student_cards from public, anon;
grant select, insert, update on table public.student_cards to authenticated;

drop policy if exists student_cards_select on public.student_cards;
create policy student_cards_select on public.student_cards for select to authenticated
  using (student_id = auth.uid() or is_public);
drop policy if exists student_cards_insert on public.student_cards;
create policy student_cards_insert on public.student_cards for insert to authenticated
  with check (student_id = auth.uid() and exists (select 1 from public.profiles where id = auth.uid() and role = 'student'));
drop policy if exists student_cards_update on public.student_cards;
create policy student_cards_update on public.student_cards for update to authenticated
  using (student_id = auth.uid()) with check (student_id = auth.uid());

-- What goes on the front of a public card besides the card itself: the year the student joined and their level.
-- profiles is not readable between students, so this returns only those two facts, and only for a public card.
create or replace function public.student_card_facts(p_student uuid) returns table (joined date, korean_level text)
language sql stable security definer set search_path = '' as $$
  select p.created_at::date, p.korean_level::text
  from public.profiles p
  where p.id = p_student and p.role = 'student' and auth.uid() is not null
    and (p.id = auth.uid() or exists (select 1 from public.student_cards c where c.student_id = p.id and c.is_public));
$$;
revoke all on function public.student_card_facts(uuid) from public, anon;
grant execute on function public.student_card_facts(uuid) to authenticated;

commit;
