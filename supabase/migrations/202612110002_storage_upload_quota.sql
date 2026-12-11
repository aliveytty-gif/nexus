begin;

create table public.storage_upload_quota (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_ends_at timestamptz not null,
  uploaded_count integer not null check (uploaded_count > 0),
  uploaded_bytes bigint not null check (uploaded_bytes >= 0)
);

alter table public.storage_upload_quota enable row level security;
revoke all on public.storage_upload_quota from public, anon, authenticated;

create function public.enforce_storage_upload_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uploaded_at constant timestamptz := pg_catalog.clock_timestamp();
  max_files constant integer := 20;
  max_bytes constant bigint := 100 * 1024 * 1024;
  file_bytes constant bigint := (new.metadata->>'size')::bigint;
begin
  -- Updates to existing metadata do not add another upload.
  if tg_op = 'UPDATE' and new.version is not distinct from old.version
      and old.metadata->>'size' is not null then
    return new;
  end if;

  if file_bytes < 0 or file_bytes > max_bytes then
    raise sqlstate 'PT429' using message = 'Storage upload limit reached';
  end if;

  insert into public.storage_upload_quota as quota
    (user_id, window_ends_at, uploaded_count, uploaded_bytes)
  values (new.owner_id::uuid, uploaded_at + interval '24 hours', 1, file_bytes)
  on conflict (user_id) do update
  set window_ends_at = case when quota.window_ends_at <= uploaded_at
      then excluded.window_ends_at else quota.window_ends_at end,
    uploaded_count = case when quota.window_ends_at <= uploaded_at
      then 1 else quota.uploaded_count + 1 end,
    uploaded_bytes = case when quota.window_ends_at <= uploaded_at
      then file_bytes else quota.uploaded_bytes + file_bytes end
  where quota.window_ends_at <= uploaded_at
    or (quota.uploaded_count < max_files and quota.uploaded_bytes + file_bytes <= max_bytes);

  if not found then
    raise sqlstate 'PT429' using message = 'Storage upload limit reached';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_storage_upload_quota() from public, anon, authenticated;

-- Storage supplies the owner and byte size when it finalizes an object.
create trigger storage_objects_enforce_upload_quota
after insert or update of version, metadata on storage.objects
for each row
when (
  new.bucket_id in ('avatars', 'post-media', 'post-files', 'message-files', 'audio', 'dating-photos')
  and new.owner_id is not null
  and new.metadata->>'size' is not null
)
execute function public.enforce_storage_upload_quota();

-- Use after a Storage failure to explain which limit applies to this file.
create function public.get_storage_upload_block(p_file_bytes integer)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when quota.uploaded_count >= 20 then 'count'
    when quota.uploaded_bytes + p_file_bytes > 100 * 1024 * 1024 then 'bytes'
  end
  from public.storage_upload_quota quota
  where quota.user_id = (select auth.uid())
    and quota.window_ends_at > pg_catalog.statement_timestamp();
$$;

revoke all on function public.get_storage_upload_block(integer) from public, anon, authenticated;
grant execute on function public.get_storage_upload_block(integer) to authenticated;

commit;
