begin;
-- 0023 granted admin rights to fixed email addresses without checking that the address
-- was ever confirmed. If email confirmation is disabled, or the original account is
-- deleted, anyone signing up with that address would become an admin. Require a
-- confirmed email for the email-based path; admin_members is unchanged.
create or replace function public.admin_is_authorized() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  is_admin boolean;
begin
  if auth.uid() is null then
    return false;
  end if;

  select exists(
    select 1 from public.admin_members where profile_id = auth.uid()
  ) or exists(
    select 1 from auth.users
    where id = auth.uid()
      and email_confirmed_at is not null
      and lower(email) in ('nazca4902@naver.com', 'parkdaegun@gmail.com')
  ) or exists(
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) into is_admin;

  return coalesce(is_admin, false);
end;
$$;

revoke all on function public.admin_is_authorized() from public, anon;
grant execute on function public.admin_is_authorized() to authenticated;

commit;
