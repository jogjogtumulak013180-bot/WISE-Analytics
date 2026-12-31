-- Website inquiries: anonymous visitors may insert only.
-- Only signed-in admins may read or update. Nobody deletes through the API.
-- Existing rows are not modified.

alter table public.inquiries enable row level security;

drop policy if exists "anon can submit an inquiry" on public.inquiries;
drop policy if exists "authenticated can read inquiries" on public.inquiries;
drop policy if exists "authenticated can update inquiries" on public.inquiries;
drop policy if exists "authenticated can delete inquiries" on public.inquiries;

create policy "anon can submit an inquiry"
  on public.inquiries
  for insert
  to anon
  with check (
    source = 'website'
    and status = 'new'
    and quoted_amount is null
    and decided_on is null
  );

create policy "admins can read inquiries"
  on public.inquiries
  for select
  to authenticated
  using ( (select private.is_admin()) );

create policy "admins can update inquiries"
  on public.inquiries
  for update
  to authenticated
  using ( (select private.is_admin()) )
  with check ( (select private.is_admin()) );

revoke select, update, delete, truncate on public.inquiries from anon;
revoke delete, truncate on public.inquiries from authenticated;
grant insert on public.inquiries to anon;
grant select, update on public.inquiries to authenticated;

alter table public.inquiries
  drop constraint if exists inquiries_status_check;

alter table public.inquiries
  add constraint inquiries_status_check
  check (status in ('new', 'contacted', 'quoted', 'won', 'lost'));

create index if not exists inquiries_created_at_idx
  on public.inquiries (created_at desc);

create index if not exists inquiries_status_idx
  on public.inquiries (status);
