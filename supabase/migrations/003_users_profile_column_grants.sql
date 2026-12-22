-- Signed-in users may write only the four fields they enter at onboarding.
-- Billing and identity columns (subscription_status, stripe_*, email) are
-- written by the service role, which these grants do not affect.
-- Safe to re-run.

revoke update on public.users_profile from anon, authenticated;
grant update (name, medication, current_dose, start_date)
  on public.users_profile to authenticated;

-- Without this, a user with no profile row yet could INSERT one with
-- subscription_status = 'pro' and skip the update restriction.
revoke insert on public.users_profile from anon, authenticated;
grant insert (id, name, medication, current_dose, start_date)
  on public.users_profile to authenticated;
