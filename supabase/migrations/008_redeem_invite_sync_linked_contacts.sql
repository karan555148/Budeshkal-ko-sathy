-- After a successful invite redemption, populate public.contacts for both users.
-- Depends on 005_contacts.sql (ensure_bidirectional_linked_contacts).

create or replace function public.redeem_invite_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inv public.invite_codes%rowtype;
  v_link_id uuid;
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  select * into v_inv from public.invite_codes
  where code = trim(upper(p_code))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  if v_inv.is_used then
    return jsonb_build_object('ok', false, 'error', 'used');
  end if;

  if v_inv.expires_at < now() then
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;

  if exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role <> 'family'
  ) then
    return jsonb_build_object('ok', false, 'error', 'not_family_role');
  end if;

  if exists (
    select 1 from public.family_links fl
    where fl.elderly_user_id = v_inv.elderly_user_id
      and fl.family_user_id = auth.uid()
      and fl.status = 'active'
  ) then
    return jsonb_build_object('ok', false, 'error', 'already_linked');
  end if;

  insert into public.family_links (elderly_user_id, family_user_id, relationship, status)
  values (v_inv.elderly_user_id, auth.uid(), v_inv.relationship, 'active')
  returning id into v_link_id;

  update public.invite_codes
  set is_used = true, used_by_family_user_id = auth.uid()
  where id = v_inv.id;

  -- Safe if 005_contacts.sql is not applied yet (function/table missing).
  begin
    perform public.ensure_bidirectional_linked_contacts(v_inv.elderly_user_id, auth.uid());
  exception
    when undefined_function then
      null;
    when undefined_table then
      null;
  end;

  return jsonb_build_object(
    'ok', true,
    'link_id', v_link_id,
    'elderly_user_id', v_inv.elderly_user_id
  );
end;
$$;

grant execute on function public.redeem_invite_code(text) to authenticated;
