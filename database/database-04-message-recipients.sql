-- Run once in Supabase > SQL Editor. Only the sender, admins and moderators can list recipients.
create or replace function public.message_recipient_list(p_id text)
returns table(name text, email text, read_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from opportunity_messages m where m.id::text = p_id and m.sender_id = auth.uid())
     and not exists (select 1 from profiles where profiles.id = auth.uid() and role::text in ('admin','moderator')) then
    raise exception 'Not allowed';
  end if;
  return query
    select p.full_name::text, u.email::text, r.read_at::timestamptz
    from message_recipients r
    cross join lateral (select coalesce(to_jsonb(r)->>'user_id', to_jsonb(r)->>'recipient_id')::uuid as uid) k
    left join profiles p on p.id = k.uid
    left join auth.users u on u.id = k.uid
    where r.message_id::text = p_id
    order by p.full_name;
end $$;
revoke execute on function public.message_recipient_list(text) from public, anon;
grant execute on function public.message_recipient_list(text) to authenticated;
