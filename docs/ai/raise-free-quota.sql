-- Apply in the production Supabase SQL Editor after checking the project and current limits.
-- Match the release environment: AI_DAILY_USER_LIMIT=30, AI_DAILY_GLOBAL_LIMIT=140.
begin;
set local lock_timeout = '5s';

do $$
begin
  update public.ai_quota_settings
  set user_limit = 30, global_limit = 140
  where singleton and (user_limit, global_limit) in ((20, 100), (30, 140));

  if not found then
    raise exception 'Unexpected NEXUS AI quota settings. Check the current limits before applying.';
  end if;
end;
$$;

commit;

select user_limit, global_limit from public.ai_quota_settings where singleton;
