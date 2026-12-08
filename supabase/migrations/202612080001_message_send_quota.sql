begin;

create table public.message_send_quota (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_ends_at timestamptz not null,
  sent_count integer not null check (sent_count > 0)
);

alter table public.message_send_quota enable row level security;
revoke all on public.message_send_quota from public, anon, authenticated;

create function public.enforce_message_send_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  sent_at constant timestamptz := pg_catalog.clock_timestamp();
  messages_per_window constant integer := 30;
begin
  insert into public.message_send_quota as quota (user_id, window_ends_at, sent_count)
  values (new.sender_id, sent_at + interval '1 minute', 1)
  on conflict (user_id) do update
  set window_ends_at = case when quota.window_ends_at <= sent_at
      then excluded.window_ends_at else quota.window_ends_at end,
    sent_count = case when quota.window_ends_at <= sent_at
      then 1 else quota.sent_count + 1 end
  where quota.window_ends_at <= sent_at or quota.sent_count < messages_per_window;

  if not found then
    raise sqlstate 'PT429' using message = 'Message send limit reached';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_message_send_quota() from public, anon, authenticated;

-- Only actual inserts count, including direct writes. Replays return the original row.
create trigger messages_enforce_send_quota
after insert on public.messages
for each row execute function public.enforce_message_send_quota();

commit;
