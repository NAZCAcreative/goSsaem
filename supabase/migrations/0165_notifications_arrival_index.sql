begin;
-- Pages ask every few seconds whether anything new has arrived for the person. That question — this person's
-- notifications after a moment in time — is answered from this index however many old notifications they have.
create index if not exists notifications_user_created_idx on public.notifications(user_id, created_at desc);
commit;
