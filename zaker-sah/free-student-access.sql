alter table public.profiles
  alter column free_registration_eligible set default true;

update public.profiles
set free_registration_eligible = true
where free_registration_eligible = false;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (user_id, free_registration_eligible)
  values (new.id, true);

  return new;
end;
$$;
