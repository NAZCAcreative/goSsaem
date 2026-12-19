begin;
-- An administrator can give administrator rights to an approved teacher on the member page, and take them back.
-- Nobody else can be given them here: not a student, and not a teacher who is still under review.
-- The accounts that are administrators by their own address or role are not changed here, and nobody takes their own rights away.
create function public.admin_role(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare listed boolean; fixed boolean;
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  listed := exists(select 1 from public.admin_members where profile_id=p_id);
  fixed := exists(select 1 from auth.users where id=p_id and email_confirmed_at is not null and lower(email) in ('nazca4902@naver.com','parkdaegun@gmail.com'))
    or exists(select 1 from public.profiles where id=p_id and role='admin');
  return jsonb_build_object('admin', listed or fixed, 'fixed', fixed, 'self', p_id=auth.uid(),
    'teacher', exists(select 1 from public.teacher_applications where profile_id=p_id and status='approved'));
end $$;

create function public.admin_role_set(p_id uuid, p_on boolean, p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare was jsonb; why text := trim(coalesce(p_reason,''));
begin
  if not public.admin_is_authorized() then raise exception 'Admin required' using errcode='42501'; end if;
  if p_id is null or p_on is null or length(why) not between 3 and 500 then raise exception 'Invalid request' using errcode='22023'; end if;
  -- One at a time for a member, so two administrators pressing together leave one clear record.
  perform 1 from public.profiles where id=p_id for update;
  if not found then raise exception 'No such member' using errcode='22023'; end if;
  was := public.admin_role(p_id);
  if (was->>'self')::boolean then raise exception 'Your own rights cannot be changed here' using errcode='42501'; end if;
  if (was->>'fixed')::boolean then raise exception 'This administrator cannot be changed here' using errcode='42501'; end if;
  if (was->>'admin')::boolean = p_on then return was; end if;
  if p_on then
    if not (was->>'teacher')::boolean then raise exception 'Only an approved teacher can be an administrator' using errcode='42501'; end if;
    if not public.account_is_active(p_id) then raise exception 'A restricted account cannot be an administrator' using errcode='42501'; end if;
    insert into public.admin_members(profile_id) values(p_id) on conflict do nothing;
  else
    delete from public.admin_members where profile_id=p_id;
  end if;
  insert into public.admin_audit_logs(actor_id,action,target_id,reason,before_data,after_data)
    values(auth.uid(),'admin_role',p_id,why,jsonb_build_object('admin',not p_on),jsonb_build_object('admin',p_on));
  return public.admin_role(p_id);
end $$;

revoke all on function public.admin_role(uuid), public.admin_role_set(uuid,boolean,text) from public, anon;
grant execute on function public.admin_role(uuid), public.admin_role_set(uuid,boolean,text) to authenticated;
notify pgrst, 'reload schema';
commit;
