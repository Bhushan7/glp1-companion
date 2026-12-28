-- Users may read their own insights; only the service role writes them. Deleting
-- rows would otherwise reset the 7-day limit in /api/insights. Safe to re-run.
-- The revoke holds even if 006 is run again and restores its broader policy.

revoke insert, update, delete, truncate on public.weekly_insights from anon, authenticated;

drop policy if exists "Users can read their own insights" on public.weekly_insights;
drop policy if exists "Users can view own insights" on public.weekly_insights;
create policy "Users can view own insights" on public.weekly_insights
  for select using (auth.uid() = user_id);
