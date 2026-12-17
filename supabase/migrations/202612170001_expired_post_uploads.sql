begin;

create table public.post_upload_states (
  path text primary key,
  uploaded_at timestamptz not null,
  state text not null check (state in ('pending', 'published', 'expired'))
);

alter table public.post_upload_states enable row level security;
revoke all on public.post_upload_states from public, anon, authenticated;

create function public.record_post_upload()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.bucket_id = old.bucket_id and new.name = old.name
    and new.version is not distinct from old.version and old.metadata->>'size' is not null then
    return new;
  end if;

  insert into public.post_upload_states as upload (path, uploaded_at, state)
  values (new.name, pg_catalog.clock_timestamp(), 'pending')
  on conflict (path) do update set uploaded_at = excluded.uploaded_at
  where upload.state <> 'expired';

  if not found then
    raise sqlstate 'PT410' using message = 'Post attachment expired';
  end if;
  return new;
end;
$$;

create trigger storage_objects_record_post_upload
after insert or update of bucket_id, name, version, metadata on storage.objects
for each row
when (new.bucket_id = 'post-files' and new.metadata->>'size' is not null)
execute function public.record_post_upload();

create function public.keep_published_post_uploads()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  file_path text;
begin
  if tg_op = 'UPDATE' and new.attachments = old.attachments and new.author_id = old.author_id then
    return new;
  end if;

  for file_path in
    select value->>'path' from jsonb_array_elements(new.attachments) order by value->>'path'
  loop
    insert into public.post_upload_states as upload (path, uploaded_at, state)
    values (file_path, pg_catalog.clock_timestamp(), 'published')
    on conflict (path) do update set state = 'published'
    where upload.state <> 'expired';

    if not found then
      raise sqlstate 'PT410' using message = 'Post attachment expired';
    end if;
  end loop;
  return new;
end;
$$;

-- PostgreSQL runs the existing attachment validator first by trigger name.
create trigger posts_validate_uploaded_files
before insert or update of attachments, author_id on public.posts
for each row execute function public.keep_published_post_uploads();

create function public.list_expired_post_uploads()
returns table (object_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id
  from storage.objects o
  join storage.buckets b on b.id = o.bucket_id
  left join public.post_upload_states upload on upload.path = o.name
  where o.bucket_id = 'post-files'
    and coalesce(to_jsonb(b)->>'versioning_status', 'DISABLED') = 'DISABLED'
    and o.owner_id = split_part(o.name, '/', 1)
    and o.metadata->>'size' is not null
    and upload.state is distinct from 'published'
    and coalesce(upload.uploaded_at, greatest(o.created_at, o.updated_at))
      < pg_catalog.statement_timestamp() - interval '7 days'
    and not exists (
      select 1 from public.posts p
      where p.attachments @> jsonb_build_array(jsonb_build_object('path', o.name))
    )
  order by coalesce(upload.uploaded_at, greatest(o.created_at, o.updated_at)), o.id
  limit 50;
$$;

create function public.claim_expired_post_upload(p_object_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff constant timestamptz := pg_catalog.statement_timestamp() - interval '7 days';
  file_path text;
  uploaded_at timestamptz;
begin
  select o.name, coalesce(upload.uploaded_at, greatest(o.created_at, o.updated_at))
  into file_path, uploaded_at
  from storage.objects o
  join storage.buckets b on b.id = o.bucket_id
  left join public.post_upload_states upload on upload.path = o.name
  where o.id = p_object_id and o.bucket_id = 'post-files'
    and coalesce(to_jsonb(b)->>'versioning_status', 'DISABLED') = 'DISABLED'
    and o.owner_id = split_part(o.name, '/', 1)
    and o.metadata->>'size' is not null
    and upload.state is distinct from 'published'
    and coalesce(upload.uploaded_at, greatest(o.created_at, o.updated_at)) < cutoff
  for update of o;

  if not found or exists (
    select 1 from public.posts p
    where p.attachments @> jsonb_build_array(jsonb_build_object('path', file_path))
  ) then
    return null;
  end if;

  -- The same path is reserved by publication and cleanup. An expired path
  -- stays reserved after deletion so a retried Storage request stays safe.
  insert into public.post_upload_states as upload (path, uploaded_at, state)
  values (file_path, uploaded_at, 'expired')
  on conflict (path) do update set state = 'expired'
  where upload.state <> 'published' and upload.uploaded_at < cutoff;

  if not found then return null; end if;
  return file_path;
end;
$$;

revoke all on function public.record_post_upload() from public, anon, authenticated;
revoke all on function public.keep_published_post_uploads() from public, anon, authenticated;
revoke all on function public.list_expired_post_uploads() from public, anon, authenticated;
revoke all on function public.claim_expired_post_upload(uuid) from public, anon, authenticated;
grant execute on function public.list_expired_post_uploads() to service_role;
grant execute on function public.claim_expired_post_upload(uuid) to service_role;

commit;
