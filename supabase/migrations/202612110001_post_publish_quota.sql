begin;

create table public.post_publish_quota (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  window_ends_at timestamptz not null,
  published_count integer not null check (published_count > 0)
);

alter table public.post_publish_quota enable row level security;
revoke all on public.post_publish_quota from public, anon, authenticated;

create function public.enforce_post_publish_quota()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  published_at constant timestamptz := pg_catalog.clock_timestamp();
  posts_per_window constant integer := 10;
begin
  insert into public.post_publish_quota as quota (user_id, window_ends_at, published_count)
  values (new.author_id, published_at + interval '10 minutes', 1)
  on conflict (user_id) do update
  set window_ends_at = case when quota.window_ends_at <= published_at
      then excluded.window_ends_at else quota.window_ends_at end,
    published_count = case when quota.window_ends_at <= published_at
      then 1 else quota.published_count + 1 end
  where quota.window_ends_at <= published_at or quota.published_count < posts_per_window;

  if not found then
    raise sqlstate 'PT429' using message = 'Post publish limit reached';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_post_publish_quota() from public, anon, authenticated;

-- Feed posts, community posts and new reposts share this insert boundary.
create trigger posts_enforce_publish_quota
after insert on public.posts
for each row execute function public.enforce_post_publish_quota();

commit;
