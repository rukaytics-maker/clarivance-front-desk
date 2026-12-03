-- Clarivance Roofing Platform: foundation schema
-- Multi-tenant data model with Row Level Security on every tenant table.
--
-- Isolation rules:
--   * Every business row carries organization_id.
--   * RLS allows a row only to members of that organization whose role grants
--     the needed permission (public.has_permission), or to Clarivance super admins.
--   * Cross-tenant references are impossible: child rows reference parents through
--     composite foreign keys on (organization_id, id).
--   * Organizations, memberships and invitations are only changed through
--     SECURITY DEFINER functions that check permissions themselves.
--   * Secrets (WhatsApp access tokens) live in the "private" schema, which the
--     Supabase API does not expose and which no client role can read.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists citext with schema extensions;

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------------------
-- Shared trigger helpers
-- ---------------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- organization_id can never change after insert: a row cannot be moved between tenants.
create or replace function private.lock_organization_id()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'organization_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Roles and permissions (reference data, read-only for clients)
-- ---------------------------------------------------------------------------

create table public.roles (
  key text primary key,
  name text not null,
  description text not null,
  -- Higher rank = more authority. Used so people can only grant roles below their own.
  rank int not null,
  is_platform_role boolean not null default false
);

insert into public.roles (key, name, description, rank, is_platform_role) values
  ('super_admin', 'Super Administrator', 'Clarivance platform staff. Manages every company, plan and support case.', 100, true),
  ('owner',       'Business Owner',      'Full control of the company account, team, billing and integrations.', 50, false),
  ('manager',     'Manager',             'Runs day-to-day operations: team, leads, estimates, projects and automation.', 40, false),
  ('sales_rep',   'Sales Representative','Works customers, leads, conversations, appointments and estimates.', 30, false),
  ('inspector',   'Inspector',           'Sees assigned inspections and projects, adds notes and photos.', 20, false),
  ('employee',    'Employee',            'Read access to customers, schedule and projects.', 10, false);

create table public.role_permissions (
  role_key text not null references public.roles(key) on delete cascade,
  permission text not null,
  primary key (role_key, permission)
);

insert into public.role_permissions (role_key, permission)
select r.role_key, p.permission
from (values
  -- owner: everything
  ('owner', array['org.manage','team.manage','billing.manage','integrations.manage','automation.manage','audit.read',
                  'customers.read','customers.write','leads.read','leads.write','conversations.read','conversations.write',
                  'appointments.read','appointments.write','inspections.read','inspections.write',
                  'estimates.read','estimates.write','estimates.approve','projects.read','projects.write',
                  'analytics.read','knowledge.read','knowledge.write','notifications.read']),
  ('manager', array['team.manage','integrations.manage','automation.manage','audit.read',
                  'customers.read','customers.write','leads.read','leads.write','conversations.read','conversations.write',
                  'appointments.read','appointments.write','inspections.read','inspections.write',
                  'estimates.read','estimates.write','estimates.approve','projects.read','projects.write',
                  'analytics.read','knowledge.read','knowledge.write','notifications.read']),
  ('sales_rep', array['customers.read','customers.write','leads.read','leads.write','conversations.read','conversations.write',
                  'appointments.read','appointments.write','inspections.read','estimates.read','estimates.write',
                  'projects.read','knowledge.read','notifications.read']),
  ('inspector', array['customers.read','appointments.read','inspections.read','inspections.write',
                  'projects.read','projects.write','knowledge.read','notifications.read']),
  ('employee', array['customers.read','appointments.read','inspections.read','projects.read','knowledge.read','notifications.read'])
) as r(role_key, perms)
cross join lateral unnest(r.perms) as p(permission);

-- ---------------------------------------------------------------------------
-- Users (profile for each auth user)
-- ---------------------------------------------------------------------------

create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email extensions.citext not null,
  full_name text,
  phone text,
  avatar_url text,
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint users_full_name_len check (full_name is null or char_length(full_name) <= 120),
  constraint users_phone_len check (phone is null or char_length(phone) <= 32)
);
create trigger users_updated_at before update on public.users
  for each row execute function private.set_updated_at();

-- Create the profile when someone signs up.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

-- Keep the profile email in step with auth.
create or replace function private.handle_auth_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.users set email = coalesce(new.email, '') where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function private.handle_auth_user_email_change();

-- ---------------------------------------------------------------------------
-- Organizations (one per roofing company) and memberships
-- ---------------------------------------------------------------------------

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  logo_url text,
  brand_color text check (brand_color is null or brand_color ~ '^#[0-9a-fA-F]{6}$'),
  phone text check (phone is null or char_length(phone) <= 32),
  email extensions.citext,
  website text check (website is null or char_length(website) <= 255),
  address_line text check (address_line is null or char_length(address_line) <= 255),
  city text check (city is null or char_length(city) <= 120),
  state text check (state is null or char_length(state) <= 120),
  postal_code text check (postal_code is null or char_length(postal_code) <= 20),
  country text not null default 'US' check (char_length(country) = 2),
  timezone text not null default 'America/Chicago',
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  service_area text check (service_area is null or char_length(service_area) <= 500),
  -- Platform-controlled fields (clients cannot update these; see column grants below)
  status text not null default 'trial' check (status in ('trial','active','suspended','cancelled')),
  trial_ends_at timestamptz default (now() + interval '14 days'),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger organizations_updated_at before update on public.organizations
  for each row execute function private.set_updated_at();

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role_key text not null references public.roles(key),
  status text not null default 'active' check (status in ('active','disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id),
  constraint memberships_no_platform_role check (role_key <> 'super_admin')
);
create index memberships_user_idx on public.memberships(user_id);
create trigger memberships_updated_at before update on public.memberships
  for each row execute function private.set_updated_at();
create trigger memberships_lock_org before update on public.memberships
  for each row execute function private.lock_organization_id();

-- ---------------------------------------------------------------------------
-- Authorization helpers (used by RLS policies and functions)
-- ---------------------------------------------------------------------------

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select u.is_super_admin from public.users u where u.id = (select auth.uid())), false);
$$;

create or replace function public.is_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and o.status <> 'cancelled'
  );
$$;

create or replace function public.has_permission(org uuid, perm text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_super_admin() or exists (
    select 1
    from public.memberships m
    join public.organizations o on o.id = m.organization_id
    join public.role_permissions rp on rp.role_key = m.role_key
    where m.organization_id = org
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      -- A suspended or cancelled company keeps read access only.
      and (o.status in ('trial','active') or perm like '%.read')
      and o.status <> 'cancelled'
      and rp.permission = perm
  );
$$;

create or replace function public.role_rank_in(org uuid)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.is_super_admin() then 100 else coalesce((
    select r.rank from public.memberships m join public.roles r on r.key = m.role_key
    where m.organization_id = org and m.user_id = (select auth.uid()) and m.status = 'active'
  ), 0) end;
$$;

-- True when the signed-in user shares at least one company with target_user.
create or replace function public.shares_organization(target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships mine
    join public.memberships theirs on theirs.organization_id = mine.organization_id
    where mine.user_id = (select auth.uid()) and mine.status = 'active'
      and theirs.user_id = target_user
  );
$$;

revoke all on function public.is_super_admin() from public, anon;
revoke all on function public.is_member(uuid) from public, anon;
revoke all on function public.has_permission(uuid, text) from public, anon;
revoke all on function public.role_rank_in(uuid) from public, anon;
revoke all on function public.shares_organization(uuid) from public, anon;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_permission(uuid, text) to authenticated;
grant execute on function public.role_rank_in(uuid) to authenticated;
grant execute on function public.shares_organization(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Audit log (append-only; written by triggers and functions only)
-- ---------------------------------------------------------------------------

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid references public.organizations(id) on delete cascade,
  actor_user_id uuid references public.users(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  changes jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_org_created_idx on public.audit_logs(organization_id, created_at desc);

create or replace function private.write_audit(
  p_org uuid, p_action text, p_entity_type text, p_entity_id text, p_changes jsonb
) returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_logs (organization_id, actor_user_id, action, entity_type, entity_id, changes)
  values (p_org, (select auth.uid()), p_action, p_entity_type, p_entity_id, p_changes);
$$;

-- Generic row audit trigger: records who changed what. For updates only the
-- changed columns are stored, old and new.
create or replace function private.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_diff jsonb := '{}'::jsonb;
  v_key text;
  v_org uuid;
  v_id text;
begin
  if tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_org := (v_old ->> 'organization_id')::uuid;
    v_id := v_old ->> 'id';
    v_diff := jsonb_build_object('old', v_old);
  elsif tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_org := (v_new ->> 'organization_id')::uuid;
    v_id := v_new ->> 'id';
    v_diff := jsonb_build_object('new', v_new);
  else
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_org := (v_new ->> 'organization_id')::uuid;
    v_id := v_new ->> 'id';
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key not in ('updated_at') and (v_new -> v_key) is distinct from (v_old -> v_key) then
        v_diff := v_diff || jsonb_build_object(v_key, jsonb_build_object('old', v_old -> v_key, 'new', v_new -> v_key));
      end if;
    end loop;
    if v_diff = '{}'::jsonb then
      return new;
    end if;
  end if;

  if tg_table_name = 'organizations' then
    v_org := coalesce(v_org, (coalesce(v_new, v_old) ->> 'id')::uuid);
  end if;

  perform private.write_audit(v_org, lower(tg_op), tg_table_name, v_id, v_diff);
  return coalesce(new, old);
end;
$$;

create trigger organizations_audit after update or delete on public.organizations
  for each row execute function private.audit_row();
create trigger memberships_audit after insert or update or delete on public.memberships
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- Invitations
-- ---------------------------------------------------------------------------

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  email extensions.citext not null check (char_length(email::text) <= 254 and email::text ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role_key text not null references public.roles(key) check (role_key <> 'super_admin'),
  -- Only a SHA-256 hash of the token is stored; the plain token is shown once to the inviter.
  token_hash text not null unique,
  invited_by uuid references public.users(id) on delete set null,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references public.users(id) on delete set null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index invitations_org_idx on public.invitations(organization_id);
create unique index invitations_one_open_per_email on public.invitations(organization_id, email)
  where accepted_at is null and revoked_at is null;
create trigger invitations_audit after insert or update on public.invitations
  for each row execute function private.audit_row();

-- ---------------------------------------------------------------------------
-- Business tables
-- ---------------------------------------------------------------------------

-- Child tables reference parents through composite keys (organization_id, id),
-- so a row can never point at another tenant's record.

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 160),
  phone text check (phone is null or char_length(phone) <= 32),
  email extensions.citext check (email is null or char_length(email::text) <= 254),
  address_line text check (address_line is null or char_length(address_line) <= 255),
  city text check (city is null or char_length(city) <= 120),
  state text check (state is null or char_length(state) <= 120),
  postal_code text check (postal_code is null or char_length(postal_code) <= 20),
  property_type text check (property_type in ('residential','commercial','multi_family','industrial','other')),
  category text not null default 'prospect' check (category in ('prospect','customer','repeat_customer','partner','other')),
  source text check (source in ('website_chat','whatsapp','phone','referral','google','facebook','door_knocking','other')),
  roofing_requirements text check (roofing_requirements is null or char_length(roofing_requirements) <= 4000),
  assigned_to uuid,
  notes text check (notes is null or char_length(notes) <= 10000),
  whatsapp_opt_in_at timestamptz,
  whatsapp_opt_out_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, assigned_to) references public.memberships(organization_id, user_id) on delete set null (assigned_to)
);
create index customers_org_created_idx on public.customers(organization_id, created_at desc);
create index customers_org_phone_idx on public.customers(organization_id, phone);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  status text not null default 'new' check (status in (
    'new','contacted','qualified','inspection_requested','inspection_scheduled',
    'estimate_prepared','estimate_sent','negotiation','won','lost')),
  service_type text check (service_type in (
    'new_installation','replacement','repair','leak','inspection','storm_damage','maintenance','commercial','general')),
  urgency text not null default 'normal' check (urgency in ('low','normal','high','emergency')),
  qualification text not null default 'unknown' check (qualification in ('unknown','qualified','unqualified')),
  score int check (score between 0 and 100),
  source text check (source in ('website_chat','whatsapp','phone','referral','google','facebook','door_knocking','other')),
  assigned_to uuid,
  estimated_value_cents bigint check (estimated_value_cents is null or estimated_value_cents >= 0),
  next_follow_up_at timestamptz,
  lost_reason text check (lost_reason is null or char_length(lost_reason) <= 500),
  summary text check (summary is null or char_length(summary) <= 4000),
  won_at timestamptz,
  lost_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade,
  foreign key (organization_id, assigned_to) references public.memberships(organization_id, user_id) on delete set null (assigned_to)
);
create index leads_org_status_idx on public.leads(organization_id, status);
create index leads_org_created_idx on public.leads(organization_id, created_at desc);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid,
  lead_id uuid,
  channel text not null check (channel in ('website_chat','whatsapp')),
  status text not null default 'open' check (status in ('open','pending','closed')),
  handled_by text not null default 'ai' check (handled_by in ('ai','human')),
  assigned_to uuid,
  external_contact text check (external_contact is null or char_length(external_contact) <= 64),
  last_message_at timestamptz,
  last_inbound_at timestamptz,
  unread_count int not null default 0 check (unread_count >= 0),
  summary text check (summary is null or char_length(summary) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete set null (customer_id),
  foreign key (organization_id, lead_id) references public.leads(organization_id, id) on delete set null (lead_id),
  foreign key (organization_id, assigned_to) references public.memberships(organization_id, user_id) on delete set null (assigned_to)
);
create index conversations_org_last_idx on public.conversations(organization_id, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null,
  direction text not null check (direction in ('inbound','outbound','internal')),
  sender_type text not null check (sender_type in ('customer','ai','staff','system')),
  sender_user_id uuid references public.users(id) on delete set null,
  body text check (body is null or char_length(body) <= 8000),
  media jsonb,
  external_id text,
  delivery_status text check (delivery_status in ('queued','sent','delivered','read','failed')),
  error text,
  created_at timestamptz not null default now(),
  foreign key (organization_id, conversation_id) references public.conversations(organization_id, id) on delete cascade
);
create index messages_conversation_idx on public.messages(conversation_id, created_at);
create unique index messages_external_id_idx on public.messages(organization_id, external_id) where external_id is not null;

-- WhatsApp connection metadata. The access token is NOT here: see private.whatsapp_secrets.
create table public.whatsapp_integrations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  phone_number_id text check (phone_number_id is null or phone_number_id ~ '^[0-9]{5,32}$'),
  waba_id text check (waba_id is null or waba_id ~ '^[0-9]{5,32}$'),
  display_phone_number text check (display_phone_number is null or char_length(display_phone_number) <= 32),
  status text not null default 'disconnected' check (status in ('disconnected','pending','connected','error')),
  ai_enabled boolean not null default false,
  business_hours jsonb,
  welcome_message text check (welcome_message is null or char_length(welcome_message) <= 1024),
  out_of_hours_message text check (out_of_hours_message is null or char_length(out_of_hours_message) <= 1024),
  last_checked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index whatsapp_phone_number_id_idx on public.whatsapp_integrations(phone_number_id) where phone_number_id is not null;

create table private.whatsapp_secrets (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  -- Encrypted by the server with an application key before it is stored.
  access_token_ciphertext text not null,
  updated_at timestamptz not null default now()
);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid,
  lead_id uuid,
  kind text not null default 'inspection' check (kind in ('inspection','estimate_review','installation','repair','follow_up','other')),
  title text check (title is null or char_length(title) <= 200),
  starts_at timestamptz,
  ends_at timestamptz,
  -- 'requested' = the customer asked; only 'scheduled' means a slot was actually reserved.
  status text not null default 'requested' check (status in ('requested','scheduled','completed','cancelled','no_show')),
  assigned_to uuid,
  location text check (location is null or char_length(location) <= 255),
  notes text check (notes is null or char_length(notes) <= 4000),
  external_calendar_event_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  check (ends_at is null or starts_at is null or ends_at > starts_at),
  check (status <> 'scheduled' or starts_at is not null),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete set null (customer_id),
  foreign key (organization_id, lead_id) references public.leads(organization_id, id) on delete set null (lead_id),
  foreign key (organization_id, assigned_to) references public.memberships(organization_id, user_id) on delete set null (assigned_to)
);
create index appointments_org_starts_idx on public.appointments(organization_id, starts_at);

create table public.inspections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  lead_id uuid,
  appointment_id uuid,
  inspection_type text not null default 'general' check (inspection_type in ('general','storm_damage','leak','insurance','pre_purchase','maintenance','commercial')),
  property_address text check (property_address is null or char_length(property_address) <= 255),
  preferred_dates jsonb,
  inspector_id uuid,
  status text not null default 'requested' check (status in ('requested','scheduled','completed','cancelled')),
  notes text check (notes is null or char_length(notes) <= 10000),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade,
  foreign key (organization_id, lead_id) references public.leads(organization_id, id) on delete set null (lead_id),
  foreign key (organization_id, appointment_id) references public.appointments(organization_id, id) on delete set null (appointment_id),
  foreign key (organization_id, inspector_id) references public.memberships(organization_id, user_id) on delete set null (inspector_id)
);
create index inspections_org_status_idx on public.inspections(organization_id, status);

create table public.estimates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null,
  lead_id uuid,
  number text not null check (char_length(number) <= 40),
  -- AI-generated estimates are always created as 'draft' and need estimates.approve to move on.
  status text not null default 'draft' check (status in ('draft','in_review','approved','rejected','sent','accepted','declined','expired')),
  service_category text check (service_category in (
    'new_installation','replacement','repair','leak','inspection','storm_damage','maintenance','commercial','general')),
  description text check (description is null or char_length(description) <= 10000),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  subtotal_cents bigint not null default 0 check (subtotal_cents >= 0),
  discount_cents bigint not null default 0 check (discount_cents >= 0),
  tax_rate_bp int not null default 0 check (tax_rate_bp between 0 and 10000),
  tax_cents bigint not null default 0 check (tax_cents >= 0),
  total_cents bigint not null default 0 check (total_cents >= 0),
  valid_until date,
  terms text check (terms is null or char_length(terms) <= 20000),
  ai_generated boolean not null default false,
  created_by uuid references public.users(id) on delete set null,
  approved_by uuid references public.users(id) on delete set null,
  approved_at timestamptz,
  sent_at timestamptz,
  customer_responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, number),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade,
  foreign key (organization_id, lead_id) references public.leads(organization_id, id) on delete set null (lead_id)
);
create index estimates_org_status_idx on public.estimates(organization_id, status);

create table public.estimate_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  estimate_id uuid not null,
  kind text not null check (kind in ('material','labour','additional')),
  description text not null check (char_length(description) between 1 and 500),
  quantity numeric(12,3) not null default 1 check (quantity > 0),
  unit text check (unit is null or char_length(unit) <= 20),
  unit_price_cents bigint not null check (unit_price_cents >= 0),
  line_total_cents bigint generated always as ((round(quantity * unit_price_cents))::bigint) stored,
  sort_order int not null default 0,
  foreign key (organization_id, estimate_id) references public.estimates(organization_id, id) on delete cascade
);
create index estimate_items_estimate_idx on public.estimate_items(estimate_id, sort_order);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  reference text not null check (char_length(reference) <= 40),
  customer_id uuid not null,
  estimate_id uuid,
  category text check (category in (
    'new_installation','replacement','repair','leak','inspection','storm_damage','maintenance','commercial','general')),
  property_address text check (property_address is null or char_length(property_address) <= 255),
  status text not null default 'pending' check (status in ('pending','approved','scheduled','in_progress','on_hold','completed','cancelled')),
  start_date date,
  expected_completion_date date,
  completed_at timestamptz,
  estimated_cost_cents bigint check (estimated_cost_cents is null or estimated_cost_cents >= 0),
  actual_cost_cents bigint check (actual_cost_cents is null or actual_cost_cents >= 0),
  contract_value_cents bigint check (contract_value_cents is null or contract_value_cents >= 0),
  progress_percent int not null default 0 check (progress_percent between 0 and 100),
  notes text check (notes is null or char_length(notes) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, id),
  unique (organization_id, reference),
  foreign key (organization_id, customer_id) references public.customers(organization_id, id) on delete cascade,
  foreign key (organization_id, estimate_id) references public.estimates(organization_id, id) on delete set null (estimate_id)
);
create index projects_org_status_idx on public.projects(organization_id, status);

create table public.project_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null,
  user_id uuid not null,
  primary key (project_id, user_id),
  foreign key (organization_id, project_id) references public.projects(organization_id, id) on delete cascade,
  foreign key (organization_id, user_id) references public.memberships(organization_id, user_id) on delete cascade
);

create table public.project_updates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid not null,
  author_id uuid references public.users(id) on delete set null,
  body text not null check (char_length(body) between 1 and 4000),
  progress_percent int check (progress_percent between 0 and 100),
  created_at timestamptz not null default now(),
  foreign key (organization_id, project_id) references public.projects(organization_id, id) on delete cascade
);
create index project_updates_project_idx on public.project_updates(project_id, created_at desc);

create table public.knowledge_base (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  category text not null check (category in ('services','pricing','warranty','insurance','financing','hours','service_area','process','policy','other')),
  title text not null check (char_length(title) between 1 and 200),
  content text not null check (char_length(content) between 1 and 8000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index knowledge_base_org_idx on public.knowledge_base(organization_id, category);

create table public.media_files (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  bucket text not null,
  path text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes between 0 and 26214400),
  entity_type text check (entity_type in ('message','inspection','project','project_update','customer','estimate','organization')),
  entity_id uuid,
  uploaded_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (bucket, path),
  -- Storage paths always start with the organization id, so storage policies can isolate files.
  check (path like organization_id::text || '/%')
);

create table public.automation_workflows (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  key text not null,
  name text not null,
  description text,
  trigger_event text not null,
  enabled boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, key),
  unique (organization_id, id)
);

create table public.automation_logs (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  workflow_id uuid,
  status text not null check (status in ('success','skipped','failed')),
  detail jsonb,
  error text,
  created_at timestamptz not null default now(),
  foreign key (organization_id, workflow_id) references public.automation_workflows(organization_id, id) on delete set null (workflow_id)
);
create index automation_logs_org_idx on public.automation_logs(organization_id, created_at desc);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null,
  title text not null check (char_length(title) <= 200),
  body text check (body is null or char_length(body) <= 2000),
  link text check (link is null or link like '/%'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);

-- Plans: names and features only. Prices live in Stripe and are configured by
-- the platform owner, never hard-coded here.
create table public.plans (
  key text primary key,
  name text not null,
  description text,
  features jsonb not null default '[]'::jsonb,
  stripe_price_id_monthly text,
  stripe_price_id_yearly text,
  active boolean not null default true,
  sort_order int not null default 0
);

insert into public.plans (key, name, description, features, sort_order) values
  ('starter', 'Starter', 'AI receptionist on your website with basic lead capture.',
    '["AI receptionist","Website chat","Basic lead capture","Basic dashboard"]', 1),
  ('professional', 'Professional', 'WhatsApp, CRM, scheduling and estimates.',
    '["WhatsApp integration","CRM","Appointment management","Estimate generator","Automated follow-ups","Advanced analytics"]', 2),
  ('business', 'Business', 'Everything in Professional for larger teams.',
    '["Everything in Professional","Multiple employees","Advanced automation","Project management","Advanced reporting","Priority support"]', 3);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_key text references public.plans(key),
  status text not null default 'trialing' check (status in ('trialing','active','past_due','canceled','incomplete','unpaid','paused')),
  billing_interval text check (billing_interval in ('month','year')),
  stripe_customer_id text,
  stripe_subscription_id text unique,
  current_period_end timestamptz,
  trial_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- updated_at, tenant lock and audit triggers for business tables
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array['customers','leads','conversations','whatsapp_integrations','appointments','inspections',
                           'estimates','projects','knowledge_base','automation_workflows','subscriptions']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function private.set_updated_at()', t || '_updated_at', t);
  end loop;

  foreach t in array array['customers','leads','conversations','messages','whatsapp_integrations','appointments','inspections',
                           'estimates','estimate_items','projects','project_members','project_updates','knowledge_base',
                           'media_files','automation_workflows','automation_logs','notifications','subscriptions','invitations']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function private.lock_organization_id()', t || '_lock_org', t);
  end loop;

  -- Audit the records that matter for disputes and compliance. Messages and
  -- automation logs are records themselves and are not double-logged.
  foreach t in array array['customers','leads','whatsapp_integrations','appointments','inspections','estimates',
                           'estimate_items','projects','knowledge_base','automation_workflows','subscriptions']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.audit_row()', t || '_audit', t);
  end loop;
end;
$$;

-- An estimate can only leave draft/in_review/rejected through someone with estimates.approve.
create or replace function private.guard_estimate_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and new.status in ('approved','sent')
     and old.status in ('draft','in_review','rejected') then
    if (select auth.uid()) is not null and not public.has_permission(new.organization_id, 'estimates.approve') then
      raise exception 'Only an owner or manager can approve an estimate' using errcode = '42501';
    end if;
    if new.status = 'approved' then
      new.approved_by := (select auth.uid());
      new.approved_at := now();
    end if;
  end if;
  if new.status = 'sent' and old.status not in ('approved','sent') then
    raise exception 'An estimate must be approved before it is sent' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger estimates_guard_approval before update on public.estimates
  for each row execute function private.guard_estimate_approval();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.roles enable row level security;
alter table public.role_permissions enable row level security;
alter table public.users enable row level security;
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_logs enable row level security;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table private.whatsapp_secrets enable row level security;

-- Reference data: readable by signed-in users.
create policy roles_read on public.roles for select to authenticated using (true);
create policy role_permissions_read on public.role_permissions for select to authenticated using (true);
create policy plans_read on public.plans for select to authenticated using (active or public.is_super_admin());

-- Users: see yourself and people in your companies; edit only yourself.
create policy users_select on public.users for select to authenticated
  using (id = (select auth.uid()) or public.shares_organization(id) or public.is_super_admin());
create policy users_update_self on public.users for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Organizations
create policy organizations_select on public.organizations for select to authenticated
  using (public.is_member(id) or public.is_super_admin());
create policy organizations_update on public.organizations for update to authenticated
  using (public.has_permission(id, 'org.manage')) with check (public.has_permission(id, 'org.manage'));

-- Memberships: members see their colleagues. Changes go through functions only.
create policy memberships_select on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) or public.is_member(organization_id) or public.is_super_admin());

-- Invitations: team managers only.
create policy invitations_select on public.invitations for select to authenticated
  using (public.has_permission(organization_id, 'team.manage'));

-- Audit logs: read-only, owners and managers.
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (public.has_permission(organization_id, 'audit.read') or public.is_super_admin());

-- Subscriptions: billing managers can read; only the server (Stripe webhooks) writes.
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (public.has_permission(organization_id, 'billing.manage') or public.is_member(organization_id));

-- Generic tenant policies: (table, read permission, write permission).
do $$
declare
  r record;
begin
  for r in select * from (values
    ('customers',            'customers.read',     'customers.write'),
    ('leads',                'leads.read',         'leads.write'),
    ('conversations',        'conversations.read', 'conversations.write'),
    ('messages',             'conversations.read', 'conversations.write'),
    ('whatsapp_integrations','integrations.manage','integrations.manage'),
    ('appointments',         'appointments.read',  'appointments.write'),
    ('inspections',          'inspections.read',   'inspections.write'),
    ('estimates',            'estimates.read',     'estimates.write'),
    ('estimate_items',       'estimates.read',     'estimates.write'),
    ('projects',             'projects.read',      'projects.write'),
    ('project_members',      'projects.read',      'projects.write'),
    ('project_updates',      'projects.read',      'projects.write'),
    ('knowledge_base',       'knowledge.read',     'knowledge.write'),
    ('media_files',          'customers.read',     'customers.write'),
    ('automation_workflows', 'automation.manage',  'automation.manage'),
    ('automation_logs',      'automation.manage',  'automation.manage')
  ) as t(tbl, read_perm, write_perm)
  loop
    execute format('alter table public.%I enable row level security', r.tbl);
    execute format('create policy %I on public.%I for select to authenticated using (public.has_permission(organization_id, %L))',
                   r.tbl || '_select', r.tbl, r.read_perm);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.has_permission(organization_id, %L))',
                   r.tbl || '_insert', r.tbl, r.write_perm);
    execute format('create policy %I on public.%I for update to authenticated using (public.has_permission(organization_id, %L)) with check (public.has_permission(organization_id, %L))',
                   r.tbl || '_update', r.tbl, r.write_perm, r.write_perm);
    execute format('create policy %I on public.%I for delete to authenticated using (public.has_permission(organization_id, %L))',
                   r.tbl || '_delete', r.tbl, r.write_perm);
  end loop;
end;
$$;

-- Notifications: each person sees and marks only their own.
alter table public.notifications enable row level security;
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()) and public.is_member(organization_id));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Privileges: the anon role gets nothing; authenticated gets only what RLS and
-- the functions below allow; platform-controlled columns are not writable.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all tables in schema private from anon, authenticated;
revoke all on schema private from anon, authenticated;

revoke insert, update, delete on public.roles, public.role_permissions, public.plans from authenticated;
revoke insert, delete on public.users from authenticated;
revoke update on public.users from authenticated;
grant update (full_name, phone, avatar_url) on public.users to authenticated;

revoke insert, delete on public.organizations from authenticated;
revoke update on public.organizations from authenticated;
grant update (name, logo_url, brand_color, phone, email, website, address_line, city, state, postal_code,
              country, timezone, currency, service_area) on public.organizations to authenticated;

revoke insert, update, delete on public.memberships from authenticated;
revoke insert, update, delete on public.invitations from authenticated;
revoke insert, update, delete on public.audit_logs from authenticated;
revoke insert, update, delete on public.subscriptions from authenticated;
revoke insert, delete on public.notifications from authenticated;
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;
-- Automation logs are written by the server, not by users.
revoke insert, update, delete on public.automation_logs from authenticated;
-- Approval fields are set by the trigger, not by the client.
revoke update on public.estimates from authenticated;
grant update (customer_id, lead_id, number, status, service_category, description, currency, subtotal_cents,
              discount_cents, tax_rate_bp, tax_cents, total_cents, valid_until, terms) on public.estimates to authenticated;

-- ---------------------------------------------------------------------------
-- Functions callable by the app
-- ---------------------------------------------------------------------------

create or replace function private.slugify(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', '-', 'g'));
$$;

-- Default automation workflows (all off until the owner switches them on).
create or replace function private.seed_organization(p_org uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.automation_workflows (organization_id, key, name, description, trigger_event) values
    (p_org, 'new_enquiry',        'New customer enquiry',   'Greet new enquiries and create a customer record.', 'conversation.created'),
    (p_org, 'qualified_lead',     'New qualified lead',     'Notify the assigned person when a lead is qualified.', 'lead.qualified'),
    (p_org, 'missed_enquiry',     'Missed enquiry',         'Follow up when an enquiry gets no staff reply in time.', 'conversation.unanswered'),
    (p_org, 'inspection_request', 'Inspection request',     'Alert the team when a customer requests an inspection.', 'inspection.requested'),
    (p_org, 'appointment_reminder','Appointment reminder',  'Remind the customer before a scheduled appointment.', 'appointment.upcoming'),
    (p_org, 'estimate_follow_up', 'Estimate follow-up',     'Follow up on sent estimates with no response.', 'estimate.no_response'),
    (p_org, 'estimate_approval',  'Estimate approval',      'Notify managers when an estimate needs approval.', 'estimate.in_review'),
    (p_org, 'project_update',     'Project status update',  'Tell the customer when their project status changes.', 'project.status_changed'),
    (p_org, 'feedback_request',   'Customer feedback request','Ask for feedback after a completed project.', 'project.completed'),
    (p_org, 'employee_notification','Employee notification','Notify staff of assignments and handovers.', 'assignment.created')
  on conflict do nothing;
  insert into public.subscriptions (organization_id, status, trial_ends_at)
  values (p_org, 'trialing', now() + interval '14 days')
  on conflict do nothing;
  insert into public.whatsapp_integrations (organization_id) values (p_org) on conflict do nothing;
$$;

create or replace function public.create_organization(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_name text := btrim(coalesce(p_name, ''));
  v_base text;
  v_slug text;
  v_org uuid;
  v_owned int;
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if char_length(v_name) < 2 or char_length(v_name) > 120 then
    raise exception 'Company name must be 2 to 120 characters' using errcode = '22023';
  end if;
  select count(*) into v_owned from public.memberships where user_id = v_uid and role_key = 'owner';
  if v_owned >= 3 then
    raise exception 'You can own at most 3 companies. Contact Clarivance support for more.' using errcode = '54000';
  end if;

  v_base := nullif(private.slugify(v_name), '');
  v_base := left(coalesce(v_base, 'company'), 48);
  v_slug := v_base;
  while exists (select 1 from public.organizations where slug = v_slug) loop
    v_slug := v_base || '-' || substr(encode(extensions.gen_random_bytes(3), 'hex'), 1, 6);
  end loop;

  insert into public.organizations (name, slug, created_by) values (v_name, v_slug, v_uid)
  returning id into v_org;
  insert into public.memberships (organization_id, user_id, role_key) values (v_org, v_uid, 'owner');
  perform private.seed_organization(v_org);
  perform private.write_audit(v_org, 'create', 'organizations', v_org::text, jsonb_build_object('name', v_name));
  return v_org;
end;
$$;

-- Returns the plain invitation token once. Only its hash is stored.
create or replace function public.create_invitation(p_org uuid, p_email text, p_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_role_rank int;
  v_token text;
  v_open int;
begin
  if v_uid is null or not public.has_permission(p_org, 'team.manage') then
    raise exception 'You do not have permission to invite people' using errcode = '42501';
  end if;
  select rank into v_role_rank from public.roles where key = p_role and not is_platform_role;
  if v_role_rank is null then
    raise exception 'Unknown role' using errcode = '22023';
  end if;
  -- Owners may invite any role; everyone else only roles below their own.
  if public.role_rank_in(p_org) < 50 and v_role_rank >= public.role_rank_in(p_org) then
    raise exception 'You can only invite people to roles below your own' using errcode = '42501';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254 then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;
  if exists (select 1 from public.memberships m join public.users u on u.id = m.user_id
             where m.organization_id = p_org and u.email = v_email::extensions.citext) then
    raise exception 'That person is already on the team' using errcode = '23505';
  end if;
  select count(*) into v_open from public.invitations
   where organization_id = p_org and created_at > now() - interval '1 day';
  if v_open >= 50 then
    raise exception 'Too many invitations today. Try again tomorrow.' using errcode = '54000';
  end if;

  -- Replace any open invitation for the same address.
  update public.invitations set revoked_at = now()
   where organization_id = p_org and email = v_email::extensions.citext and accepted_at is null and revoked_at is null;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.invitations (organization_id, email, role_key, token_hash, invited_by)
  values (p_org, v_email, p_role, encode(extensions.digest(v_token, 'sha256'), 'hex'), v_uid);
  return v_token;
end;
$$;

create or replace function public.revoke_invitation(p_invitation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.invitations where id = p_invitation;
  if v_org is null or not public.has_permission(v_org, 'team.manage') then
    raise exception 'Invitation not found' using errcode = '42501';
  end if;
  update public.invitations set revoked_at = now()
   where id = p_invitation and accepted_at is null and revoked_at is null;
end;
$$;

-- Safe preview of an invitation for the accept page (no ids or hashes leak).
create or replace function public.get_invitation(p_token text)
returns table (organization_name text, role_name text, email text, expired boolean, usable boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, r.name, i.email::text,
         i.expires_at < now(),
         i.accepted_at is null and i.revoked_at is null and i.expires_at >= now()
  from public.invitations i
  join public.organizations o on o.id = i.organization_id
  join public.roles r on r.key = i.role_key
  where i.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_inv public.invitations%rowtype;
begin
  if v_uid is null then
    raise exception 'Sign in to accept the invitation' using errcode = '42501';
  end if;
  select * into v_inv from public.invitations
   where token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
   for update;
  if not found or v_inv.revoked_at is not null or v_inv.accepted_at is not null or v_inv.expires_at < now() then
    raise exception 'This invitation is no longer valid' using errcode = '22023';
  end if;
  select email::text into v_email from public.users where id = v_uid;
  if lower(v_email) <> lower(v_inv.email::text) then
    raise exception 'This invitation was sent to a different email address' using errcode = '42501';
  end if;

  insert into public.memberships (organization_id, user_id, role_key)
  values (v_inv.organization_id, v_uid, v_inv.role_key)
  on conflict (organization_id, user_id) do update set status = 'active', role_key = excluded.role_key;

  update public.invitations set accepted_at = now(), accepted_by = v_uid where id = v_inv.id;
  return v_inv.organization_id;
end;
$$;

create or replace function public.update_member_role(p_membership uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.memberships%rowtype;
  v_my_rank int;
  v_target_rank int;
  v_new_rank int;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.has_permission(v_m.organization_id, 'team.manage') then
    raise exception 'Member not found' using errcode = '42501';
  end if;
  if v_m.user_id = (select auth.uid()) then
    raise exception 'You cannot change your own role' using errcode = '42501';
  end if;
  select rank into v_new_rank from public.roles where key = p_role and not is_platform_role;
  if v_new_rank is null then
    raise exception 'Unknown role' using errcode = '22023';
  end if;
  v_my_rank := public.role_rank_in(v_m.organization_id);
  select rank into v_target_rank from public.roles where key = v_m.role_key;
  if v_my_rank < 50 and (v_target_rank >= v_my_rank or v_new_rank >= v_my_rank) then
    raise exception 'You can only manage people below your own role' using errcode = '42501';
  end if;
  if v_m.role_key = 'owner' and p_role <> 'owner' and (
       select count(*) from public.memberships
        where organization_id = v_m.organization_id and role_key = 'owner' and status = 'active') <= 1 then
    raise exception 'A company needs at least one owner' using errcode = '23514';
  end if;
  update public.memberships set role_key = p_role where id = p_membership;
end;
$$;

create or replace function public.set_member_status(p_membership uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.memberships%rowtype;
  v_my_rank int;
  v_target_rank int;
begin
  if p_status not in ('active','disabled') then
    raise exception 'Unknown status' using errcode = '22023';
  end if;
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.has_permission(v_m.organization_id, 'team.manage') then
    raise exception 'Member not found' using errcode = '42501';
  end if;
  if v_m.user_id = (select auth.uid()) then
    raise exception 'You cannot disable yourself' using errcode = '42501';
  end if;
  v_my_rank := public.role_rank_in(v_m.organization_id);
  select rank into v_target_rank from public.roles where key = v_m.role_key;
  if v_my_rank < 50 and v_target_rank >= v_my_rank then
    raise exception 'You can only manage people below your own role' using errcode = '42501';
  end if;
  if v_m.role_key = 'owner' and p_status = 'disabled' and (
       select count(*) from public.memberships
        where organization_id = v_m.organization_id and role_key = 'owner' and status = 'active') <= 1 then
    raise exception 'A company needs at least one active owner' using errcode = '23514';
  end if;
  update public.memberships set status = p_status where id = p_membership;
end;
$$;

create or replace function public.remove_member(p_membership uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_m public.memberships%rowtype;
  v_my_rank int;
  v_target_rank int;
begin
  select * into v_m from public.memberships where id = p_membership for update;
  if not found or not public.has_permission(v_m.organization_id, 'team.manage') then
    raise exception 'Member not found' using errcode = '42501';
  end if;
  if v_m.user_id = (select auth.uid()) then
    raise exception 'You cannot remove yourself' using errcode = '42501';
  end if;
  v_my_rank := public.role_rank_in(v_m.organization_id);
  select rank into v_target_rank from public.roles where key = v_m.role_key;
  if v_my_rank < 50 and v_target_rank >= v_my_rank then
    raise exception 'You can only manage people below your own role' using errcode = '42501';
  end if;
  if v_m.role_key = 'owner' and (
       select count(*) from public.memberships
        where organization_id = v_m.organization_id and role_key = 'owner') <= 1 then
    raise exception 'A company needs at least one owner' using errcode = '23514';
  end if;
  delete from public.memberships where id = p_membership;
end;
$$;

-- Dashboard counts computed from real records (respects RLS through has_permission).
create or replace function public.organization_overview(p_org uuid, p_from timestamptz default null, p_to timestamptz default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := coalesce(p_from, '-infinity'::timestamptz);
  v_to timestamptz := coalesce(p_to, 'infinity'::timestamptz);
  v jsonb := '{}'::jsonb;
begin
  if not public.is_member(p_org) and not public.is_super_admin() then
    raise exception 'Not a member of this company' using errcode = '42501';
  end if;

  if public.has_permission(p_org, 'leads.read') then
    v := v || jsonb_build_object(
      'enquiries', (select count(*) from public.conversations where organization_id = p_org and created_at between v_from and v_to),
      'new_leads', (select count(*) from public.leads where organization_id = p_org and status = 'new' and created_at between v_from and v_to),
      'qualified_leads', (select count(*) from public.leads where organization_id = p_org and qualification = 'qualified' and created_at between v_from and v_to),
      'unqualified_leads', (select count(*) from public.leads where organization_id = p_org and qualification = 'unqualified' and created_at between v_from and v_to),
      'total_leads', (select count(*) from public.leads where organization_id = p_org and created_at between v_from and v_to),
      'won_leads', (select count(*) from public.leads where organization_id = p_org and status = 'won' and created_at between v_from and v_to),
      'pipeline_cents', (select coalesce(sum(estimated_value_cents), 0) from public.leads
                          where organization_id = p_org and status not in ('won','lost')));
  end if;
  if public.has_permission(p_org, 'inspections.read') then
    v := v || jsonb_build_object(
      'pending_inspections', (select count(*) from public.inspections where organization_id = p_org and status in ('requested','scheduled')));
  end if;
  if public.has_permission(p_org, 'appointments.read') then
    v := v || jsonb_build_object(
      'upcoming_appointments', (select count(*) from public.appointments where organization_id = p_org and status = 'scheduled' and starts_at >= now()));
  end if;
  if public.has_permission(p_org, 'estimates.read') then
    v := v || jsonb_build_object(
      'pending_estimates', (select count(*) from public.estimates where organization_id = p_org and status in ('draft','in_review','sent')),
      'approved_estimates', (select count(*) from public.estimates where organization_id = p_org and status in ('approved','accepted') and created_at between v_from and v_to));
  end if;
  if public.has_permission(p_org, 'projects.read') then
    v := v || jsonb_build_object(
      'active_projects', (select count(*) from public.projects where organization_id = p_org and status in ('approved','scheduled','in_progress','on_hold')),
      'completed_projects', (select count(*) from public.projects where organization_id = p_org and status = 'completed' and completed_at between v_from and v_to),
      'revenue_cents', (select coalesce(sum(contract_value_cents), 0) from public.projects
                         where organization_id = p_org and status = 'completed' and completed_at between v_from and v_to));
  end if;
  return v;
end;
$$;

-- Lock down function execution: nothing is callable by anon.
revoke all on all functions in schema public from public, anon;
grant execute on function public.create_organization(text) to authenticated;
grant execute on function public.create_invitation(uuid, text, text) to authenticated;
grant execute on function public.revoke_invitation(uuid) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.update_member_role(uuid, text) to authenticated;
grant execute on function public.set_member_status(uuid, text) to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.organization_overview(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.is_super_admin() to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.has_permission(uuid, text) to authenticated;
grant execute on function public.role_rank_in(uuid) to authenticated;
grant execute on function public.shares_organization(uuid) to authenticated;
-- The invite preview is needed before sign-in.
grant execute on function public.get_invitation(text) to anon, authenticated;

revoke all on all functions in schema private from public, anon, authenticated;
