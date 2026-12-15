create table if not exists public.access_periods (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.site_settings (
  singleton boolean primary key default true check (singleton),
  free_registration_starts_at timestamptz,
  free_registration_ends_at timestamptz,
  wallet_number text not null default '',
  current_period_id uuid references public.access_periods(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (
    free_registration_starts_at is null
    or free_registration_ends_at is null
    or free_registration_ends_at > free_registration_starts_at
  )
);

insert into public.site_settings (singleton)
values (true)
on conflict (singleton) do nothing;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_type text check (account_type in ('student', 'teacher')),
  teacher_status text not null default 'not_requested'
    check (teacher_status in ('not_requested', 'pending', 'approved', 'rejected')),
  free_registration_eligible boolean not null default false,
  access_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.privacy_consents (
  user_id uuid primary key references auth.users(id) on delete cascade,
  consented_at timestamptz not null default now(),
  consented_version text not null,
  revoked_at timestamptz
);

create table if not exists public.login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ip_address inet,
  country text,
  device_id text,
  user_agent text,
  platform text,
  language text,
  screen_width integer,
  screen_height integer,
  timezone text,
  created_at timestamptz not null default now()
);

create index if not exists login_events_user_created_idx
  on public.login_events (user_id, created_at desc);

create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_id uuid not null references public.access_periods(id),
  amount_egp integer not null default 50 check (amount_egp = 50),
  payment_reference text not null check (char_length(payment_reference) between 4 and 100),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  unique (period_id, payment_reference)
);

create index if not exists payment_requests_user_period_idx
  on public.payment_requests (user_id, period_id, status);

create or replace function public.is_site_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
  );
$$;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  was_registered_in_free_window boolean := false;
begin
  select coalesce(
    settings.free_registration_starts_at <= now()
      and settings.free_registration_ends_at > now(),
    false
  )
  into was_registered_in_free_window
  from public.site_settings as settings
  where settings.singleton = true;

  insert into public.profiles (user_id, free_registration_eligible)
  values (new.id, coalesce(was_registered_in_free_window, false));

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute procedure public.create_profile_for_new_user();

create or replace function public.select_account_type(requested_type text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;
  if requested_type is null or requested_type not in ('student', 'teacher') then
    raise exception 'Choose student or teacher';
  end if;

  update public.profiles
  set account_type = requested_type,
      teacher_status = case
        when requested_type = 'teacher' then
          case when teacher_status = 'approved' then 'approved' else 'pending' end
        when teacher_status = 'pending' then 'not_requested'
        else teacher_status
      end
  where user_id = auth.uid();

  if not found then
    raise exception 'Profile not found';
  end if;
end;
$$;

create or replace function public.grant_privacy_consent(consented_version text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;
  if char_length(btrim(consented_version)) not between 1 and 100 then
    raise exception 'A consent version is required';
  end if;

  insert into public.privacy_consents (
    user_id,
    consented_at,
    consented_version,
    revoked_at
  )
  values (
    auth.uid(),
    now(),
    btrim(consented_version),
    null
  )
  on conflict (user_id) do update
  set consented_at = now(),
      consented_version = excluded.consented_version,
      revoked_at = null;
end;
$$;

create or replace function public.current_access_state()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  access_state jsonb;
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;

  select jsonb_build_object(
    'profile_exists', true,
    'account_type', profile.account_type,
    'teacher_status', profile.teacher_status,
    'free_registration_eligible', profile.free_registration_eligible,
    'access_expires_at', profile.access_expires_at,
    'privacy_consented',
      exists (
        select 1
        from public.privacy_consents as consent
        where consent.user_id = profile.user_id
          and consent.revoked_at is null
      ),
    'has_access', coalesce(
      public.is_site_admin()
      or (
        profile.account_type = 'teacher'
        and profile.teacher_status = 'approved'
      )
      or (
        profile.account_type = 'student'
        and (
          profile.free_registration_eligible
          or profile.access_expires_at > now()
        )
      ),
      false
    ),
    'payment_pending', exists (
      select 1
      from public.payment_requests as request
      where request.user_id = profile.user_id
        and request.status = 'pending'
    ),
    'period_open',
      access_period.starts_at <= now()
      and access_period.ends_at > now(),
    'wallet_number', settings.wallet_number
  )
  into access_state
  from public.profiles as profile
  left join public.site_settings as settings on settings.singleton = true
  left join public.access_periods as access_period
    on access_period.id = settings.current_period_id
  where profile.user_id = auth.uid();

  return coalesce(access_state, jsonb_build_object('profile_exists', false));
end;
$$;

create or replace function public.submit_payment_request(payment_reference text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  selected_period public.access_periods%rowtype;
  selected_profile public.profiles%rowtype;
  new_request_id uuid;
  selected_wallet text;
  normalized_reference text := btrim(payment_reference);
begin
  if auth.uid() is null then
    raise exception 'Sign in is required';
  end if;
  if char_length(normalized_reference) not between 4 and 100 then
    raise exception 'Enter a valid payment transaction reference';
  end if;

  select * into selected_profile
  from public.profiles
  where user_id = auth.uid();

  if selected_profile.user_id is null then
    raise exception 'Profile not found';
  end if;
  if selected_profile.account_type is distinct from 'student' then
    raise exception 'Only student accounts can submit a payment';
  end if;
  if selected_profile.free_registration_eligible
    or selected_profile.access_expires_at > now() then
    raise exception 'This account already has access';
  end if;

  select settings.wallet_number
  into selected_wallet
  from public.site_settings as settings
  where settings.singleton = true;

  select period.*
  into selected_period
  from public.site_settings as settings
  join public.access_periods as period
    on period.id = settings.current_period_id
  where settings.singleton = true;

  if selected_period.id is null
    or selected_period.starts_at > now()
    or selected_period.ends_at <= now() then
    raise exception 'There is no active access period';
  end if;
  if coalesce(selected_wallet, '') = '' then
    raise exception 'The payment wallet has not been configured';
  end if;

  insert into public.payment_requests (
    user_id,
    period_id,
    payment_reference
  )
  values (
    auth.uid(),
    selected_period.id,
    normalized_reference
  )
  returning id into new_request_id;

  return new_request_id;
end;
$$;

create or replace function public.review_payment_request(
  request_id uuid,
  approve_payment boolean
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  selected_request public.payment_requests%rowtype;
  period_end timestamptz;
begin
  if not public.is_site_admin() then
    raise exception 'Administrator access is required';
  end if;

  select request, period.ends_at
  into selected_request, period_end
  from public.payment_requests as request
  join public.access_periods as period on period.id = request.period_id
  where request.id = request_id
  for update of request;

  if selected_request.id is null or selected_request.status <> 'pending' then
    raise exception 'Pending payment request not found';
  end if;
  if approve_payment and period_end <= now() then
    raise exception 'The access period has already ended';
  end if;

  update public.payment_requests
  set status = case when approve_payment then 'approved' else 'rejected' end,
      reviewed_at = now(),
      reviewed_by = auth.uid()
  where id = request_id;

  if approve_payment then
    update public.profiles
    set access_expires_at = greatest(
      coalesce(access_expires_at, '-infinity'::timestamptz),
      period_end
    )
    where user_id = selected_request.user_id;
  end if;
end;
$$;

alter table public.access_periods enable row level security;
alter table public.site_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.admin_users enable row level security;
alter table public.payment_requests enable row level security;
alter table public.privacy_consents enable row level security;
alter table public.login_events enable row level security;

drop policy if exists "Signed-in users can read access periods" on public.access_periods;
create policy "Signed-in users can read access periods"
  on public.access_periods for select
  to authenticated
  using (true);

drop policy if exists "Signed-in users can read site settings" on public.site_settings;
create policy "Signed-in users can read site settings"
  on public.site_settings for select
  to authenticated
  using (true);

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using (user_id = auth.uid() or public.is_site_admin());

drop policy if exists "Users can read their own payment requests" on public.payment_requests;
create policy "Users can read their own payment requests"
  on public.payment_requests for select
  to authenticated
  using (user_id = auth.uid() or public.is_site_admin());

drop policy if exists "Users can read their own privacy consent" on public.privacy_consents;
create policy "Users can read their own privacy consent"
  on public.privacy_consents for select
  to authenticated
  using (user_id = auth.uid() or public.is_site_admin());

drop policy if exists "Administrators can read login events" on public.login_events;
create policy "Administrators can read login events"
  on public.login_events for select
  to authenticated
  using (public.is_site_admin());

revoke all on public.access_periods from anon, authenticated;
revoke all on public.site_settings from anon, authenticated;
revoke all on public.profiles from anon, authenticated;
revoke all on public.admin_users from anon, authenticated;
revoke all on public.payment_requests from anon, authenticated;
revoke all on public.privacy_consents from anon, authenticated;
revoke all on public.login_events from anon, authenticated;
grant select on public.profiles, public.payment_requests, public.privacy_consents to authenticated;

revoke all on function public.is_site_admin() from public, anon;
revoke all on function public.create_profile_for_new_user() from public, anon, authenticated;
revoke all on function public.select_account_type(text) from public, anon;
revoke all on function public.current_access_state() from public, anon;
revoke all on function public.submit_payment_request(text) from public, anon;
revoke all on function public.review_payment_request(uuid, boolean) from public, anon;
revoke all on function public.grant_privacy_consent(text) from public, anon;

grant execute on function public.is_site_admin() to authenticated;
grant execute on function public.select_account_type(text) to authenticated;
grant execute on function public.current_access_state() to authenticated;
grant execute on function public.submit_payment_request(text) to authenticated;
grant execute on function public.review_payment_request(uuid, boolean) to authenticated;
grant execute on function public.grant_privacy_consent(text) to authenticated;
