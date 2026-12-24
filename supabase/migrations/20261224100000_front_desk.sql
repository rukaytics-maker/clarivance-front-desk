-- Milestone 2: AI front desk (website chat), lead capture and inspection requests.
--
-- Website visitors are anonymous. They never touch tables directly: every
-- action goes through the widget_* functions below, which check a per-company
-- public widget key, a per-conversation secret token, and rate limits.

-- ---------------------------------------------------------------------------
-- Front desk settings (one row per company)
-- ---------------------------------------------------------------------------

create table public.front_desk_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  -- Public identifier used in the embed code. Not a secret, but hard to guess,
  -- so company slugs cannot be enumerated into working chat endpoints.
  widget_key text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  widget_enabled boolean not null default true,
  ai_enabled boolean not null default true,
  assistant_name text not null default 'Roofing Assistant' check (char_length(assistant_name) between 1 and 60),
  greeting text not null default 'Hi! I can answer questions about our roofing services and book a free inspection. How can I help?'
    check (char_length(greeting) between 1 and 500),
  business_hours text check (business_hours is null or char_length(business_hours) <= 500),
  services text check (services is null or char_length(services) <= 2000),
  emergency_phone text check (emergency_phone is null or char_length(emergency_phone) <= 32),
  extra_instructions text check (extra_instructions is null or char_length(extra_instructions) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger front_desk_settings_updated_at before update on public.front_desk_settings
  for each row execute function private.set_updated_at();
create trigger front_desk_settings_lock_org before update on public.front_desk_settings
  for each row execute function private.lock_organization_id();
create trigger front_desk_settings_audit after insert or update or delete on public.front_desk_settings
  for each row execute function private.audit_row();

alter table public.front_desk_settings enable row level security;
create policy front_desk_settings_select on public.front_desk_settings for select to authenticated
  using (public.has_permission(organization_id, 'conversations.read'));
create policy front_desk_settings_update on public.front_desk_settings for update to authenticated
  using (public.has_permission(organization_id, 'integrations.manage'))
  with check (public.has_permission(organization_id, 'integrations.manage'));

revoke all on public.front_desk_settings from anon;
revoke insert, delete on public.front_desk_settings from authenticated;
revoke update on public.front_desk_settings from authenticated;
grant update (widget_enabled, ai_enabled, assistant_name, greeting, business_hours, services,
              emergency_phone, extra_instructions) on public.front_desk_settings to authenticated;

-- Existing companies get settings now; new ones get them from seed_organization.
insert into public.front_desk_settings (organization_id)
select id from public.organizations on conflict do nothing;

create or replace function private.seed_front_desk()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.front_desk_settings (organization_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger organizations_seed_front_desk after insert on public.organizations
  for each row execute function private.seed_front_desk();

-- ---------------------------------------------------------------------------
-- Visitor sessions and rate limiting (private: no client access at all)
-- ---------------------------------------------------------------------------

create table private.widget_sessions (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  token_hash bytea not null,
  booked_at timestamptz,
  created_at timestamptz not null default now()
);

create table private.widget_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid,
  kind text not null check (kind in ('start','message','reply','book')),
  created_at timestamptz not null default now()
);
create index widget_events_org_idx on private.widget_events(organization_id, kind, created_at desc);
create index widget_events_conv_idx on private.widget_events(conversation_id, kind, created_at desc);

revoke all on private.widget_sessions, private.widget_events from public, anon, authenticated;

-- Raises 'rate_limited' when a limit is hit. Limits are deliberately generous
-- for real customers and tight enough to stop scripted abuse.
create or replace function private.widget_check_rate(p_org uuid, p_conv uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if p_kind = 'start' then
    select count(*) into v_count from private.widget_events
     where organization_id = p_org and kind = 'start' and created_at > now() - interval '1 hour';
    if v_count >= 120 then raise exception 'rate_limited'; end if;
  elsif p_kind in ('message','reply') then
    select count(*) into v_count from private.widget_events
     where conversation_id = p_conv and kind = p_kind and created_at > now() - interval '10 minutes';
    if v_count >= 25 then raise exception 'rate_limited'; end if;
    select count(*) into v_count from private.widget_events
     where organization_id = p_org and kind = p_kind and created_at > now() - interval '1 hour';
    if v_count >= 1500 then raise exception 'rate_limited'; end if;
  elsif p_kind = 'book' then
    select count(*) into v_count from private.widget_events
     where conversation_id = p_conv and kind = 'book' and created_at > now() - interval '1 day';
    if v_count >= 3 then raise exception 'rate_limited'; end if;
    select count(*) into v_count from private.widget_events
     where organization_id = p_org and kind = 'book' and created_at > now() - interval '1 hour';
    if v_count >= 60 then raise exception 'rate_limited'; end if;
  end if;
  insert into private.widget_events (organization_id, conversation_id, kind) values (p_org, p_conv, p_kind);
  -- Keep the table small.
  delete from private.widget_events where created_at < now() - interval '2 days';
end;
$$;

-- Returns the conversation's organization if the token matches, else raises.
create or replace function private.widget_auth(p_conversation uuid, p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  if p_conversation is null or p_token is null or char_length(p_token) <> 64 then
    raise exception 'invalid_session';
  end if;
  select s.organization_id into v_org
    from private.widget_sessions s
    join public.front_desk_settings f on f.organization_id = s.organization_id
    join public.organizations o on o.id = s.organization_id
   where s.conversation_id = p_conversation
     and s.token_hash = extensions.digest(p_token, 'sha256')
     and f.widget_enabled
     and o.status in ('trial','active');
  if v_org is null then raise exception 'invalid_session'; end if;
  return v_org;
end;
$$;

-- ---------------------------------------------------------------------------
-- Public widget functions (callable with the publishable key)
-- ---------------------------------------------------------------------------

-- What the chat window needs to draw itself. Returns nothing for unknown or
-- disabled widgets.
create or replace function public.widget_config(p_widget_key text)
returns table (company_name text, brand_color text, assistant_name text, greeting text,
               phone text, emergency_phone text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, o.brand_color, f.assistant_name, f.greeting, o.phone, f.emergency_phone
    from public.front_desk_settings f
    join public.organizations o on o.id = f.organization_id
   where f.widget_key = p_widget_key
     and f.widget_enabled
     and o.status in ('trial','active');
$$;

-- Starts a chat. Returns the conversation id and a secret token that the
-- visitor's browser keeps; the database stores only its hash.
create or replace function public.widget_start(p_widget_key text)
returns table (conversation_id uuid, token text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_conv uuid;
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_greeting text;
begin
  select f.organization_id, f.greeting into v_org, v_greeting
    from public.front_desk_settings f
    join public.organizations o on o.id = f.organization_id
   where f.widget_key = p_widget_key and f.widget_enabled and o.status in ('trial','active');
  if v_org is null then raise exception 'widget_not_found'; end if;
  perform private.widget_check_rate(v_org, null, 'start');

  insert into public.conversations (organization_id, channel, status, handled_by, last_message_at)
  values (v_org, 'website_chat', 'open', 'ai', now())
  returning id into v_conv;
  insert into private.widget_sessions (conversation_id, organization_id, token_hash)
  values (v_conv, v_org, extensions.digest(v_token, 'sha256'));
  insert into public.messages (organization_id, conversation_id, direction, sender_type, body)
  values (v_org, v_conv, 'outbound', 'ai', v_greeting);

  return query select v_conv, v_token;
end;
$$;

-- Everything the AI needs to answer in a conversation: company facts, the
-- owner's settings, the knowledge base and the recent messages.
create or replace function private.front_desk_context(v_org uuid, p_conversation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_conv public.conversations;
  v_settings public.front_desk_settings;
  v_org_row public.organizations;
  v_history jsonb;
  v_knowledge jsonb;
begin
  select * into v_conv from public.conversations where id = p_conversation and organization_id = v_org;
  select * into v_settings from public.front_desk_settings where organization_id = v_org;
  select * into v_org_row from public.organizations where id = v_org;

  select coalesce(jsonb_agg(jsonb_build_object('role', m.sender_type, 'body', m.body) order by m.created_at), '[]'::jsonb)
    into v_history
    from (select sender_type, body, created_at from public.messages
           where conversation_id = p_conversation and direction <> 'internal' and body is not null
           order by created_at desc limit 20) m;

  select coalesce(jsonb_agg(jsonb_build_object('category', k.category, 'title', k.title, 'content', k.content)), '[]'::jsonb)
    into v_knowledge
    from (select category, title, content from public.knowledge_base
           where organization_id = v_org and active order by category, title limit 40) k;

  return jsonb_build_object(
    'ai_should_reply', v_settings.ai_enabled and v_conv.handled_by = 'ai',
    'channel', v_conv.channel,
    'contact', v_conv.external_contact,
    'company', jsonb_build_object(
      'name', v_org_row.name, 'phone', v_org_row.phone, 'email', v_org_row.email::text,
      'website', v_org_row.website, 'city', v_org_row.city, 'state', v_org_row.state,
      'service_area', v_org_row.service_area, 'timezone', v_org_row.timezone),
    'settings', jsonb_build_object(
      'assistant_name', v_settings.assistant_name, 'business_hours', v_settings.business_hours,
      'services', v_settings.services, 'emergency_phone', v_settings.emergency_phone,
      'extra_instructions', v_settings.extra_instructions),
    'knowledge', v_knowledge,
    'history', v_history,
    'booked', v_conv.lead_id is not null
  );
end;
$$;

-- Saves a visitor message. Returns whether the AI should answer it, plus the
-- context the server needs to write that answer.
create or replace function public.widget_send(p_conversation uuid, p_token text, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.widget_auth(p_conversation, p_token);
  v_body text := btrim(coalesce(p_body, ''));
begin
  if char_length(v_body) = 0 then raise exception 'empty_message'; end if;
  if char_length(v_body) > 1000 then raise exception 'message_too_long'; end if;
  perform private.widget_check_rate(v_org, p_conversation, 'message');

  insert into public.messages (organization_id, conversation_id, direction, sender_type, body)
  values (v_org, p_conversation, 'inbound', 'customer', v_body);
  update public.conversations
     set last_message_at = now(), last_inbound_at = now(), unread_count = unread_count + 1,
         status = case when status = 'closed' then 'open' else status end
   where id = p_conversation;

  return private.front_desk_context(v_org, p_conversation);
end;
$$;

-- Saves the AI's answer. Only allowed while the AI is handling the chat, so a
-- staff takeover cannot be overwritten.
create or replace function public.widget_ai_reply(p_conversation uuid, p_token text, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.widget_auth(p_conversation, p_token);
  v_body text := btrim(coalesce(p_body, ''));
begin
  if char_length(v_body) = 0 or char_length(v_body) > 4000 then raise exception 'invalid_reply'; end if;
  perform private.widget_check_rate(v_org, p_conversation, 'reply');
  if not exists (select 1 from public.conversations c where c.id = p_conversation and c.handled_by = 'ai') then
    return;
  end if;
  insert into public.messages (organization_id, conversation_id, direction, sender_type, body)
  values (v_org, p_conversation, 'outbound', 'ai', v_body);
  update public.conversations set last_message_at = now() where id = p_conversation;
end;
$$;

-- Messages for the visitor's window (customer, AI and staff; never internal notes).
create or replace function public.widget_messages(p_conversation uuid, p_token text)
returns table (id uuid, sender_type text, body text, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := private.widget_auth(p_conversation, p_token);
begin
  return query
    select m.id, m.sender_type, m.body, m.created_at
      from public.messages m
     where m.organization_id = v_org and m.conversation_id = p_conversation
       and m.direction <> 'internal' and m.body is not null
     order by m.created_at
     limit 200;
end;
$$;

-- The visitor asks for an inspection. Creates (or reuses) the customer, a lead,
-- a *requested* appointment and inspection, links the conversation, and alerts
-- everyone who can see appointments. Nothing is confirmed until staff schedule it.
create or replace function private.book_inspection(
  v_org uuid, p_conversation uuid, p_full_name text, p_phone text, p_email text,
  p_address text, p_service_type text, p_preferred_time text, p_notes text, p_source text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_full_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_address text := nullif(btrim(coalesce(p_address, '')), '');
  v_service text := coalesce(nullif(p_service_type, ''), 'inspection');
  v_pref text := nullif(btrim(coalesce(p_preferred_time, '')), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_customer uuid;
  v_lead uuid;
  v_appt uuid;
  v_urgency text;
  v_summary text;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 160 then raise exception 'invalid_name'; end if;
  if v_phone is null and v_email is null then raise exception 'contact_required'; end if;
  if v_phone is not null and (char_length(v_phone) > 32 or v_phone !~ '^[0-9+()\-. ]{7,32}$') then raise exception 'invalid_phone'; end if;
  if v_email is not null and (char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then raise exception 'invalid_email'; end if;
  if v_address is null or char_length(v_address) > 255 then raise exception 'invalid_address'; end if;
  if v_service not in ('new_installation','replacement','repair','leak','inspection','storm_damage','maintenance','commercial','general') then
    raise exception 'invalid_service';
  end if;
  if v_pref is not null and char_length(v_pref) > 200 then raise exception 'invalid_preferred_time'; end if;
  if v_notes is not null and char_length(v_notes) > 2000 then raise exception 'invalid_notes'; end if;
  perform private.widget_check_rate(v_org, p_conversation, 'book');

  v_urgency := case when v_service in ('leak','storm_damage') then 'high' else 'normal' end;

  -- Reuse a customer with the same phone or email in this company.
  select c.id into v_customer from public.customers c
   where c.organization_id = v_org
     and ((v_phone is not null and c.phone = v_phone) or (v_email is not null and c.email = v_email::extensions.citext))
   order by c.created_at limit 1;
  if v_customer is null then
    insert into public.customers (organization_id, full_name, phone, email, address_line, source, category)
    values (v_org, v_name, v_phone, v_email::extensions.citext, v_address, p_source, 'prospect')
    returning id into v_customer;
  end if;

  v_summary := 'Inspection requested via ' || replace(p_source, '_', ' ') || '. Service: ' || replace(v_service, '_', ' ')
            || coalesce('. Preferred time: ' || v_pref, '') || coalesce('. Notes: ' || v_notes, '');

  insert into public.leads (organization_id, customer_id, status, service_type, urgency, source, summary)
  values (v_org, v_customer, 'inspection_requested', v_service, v_urgency, p_source, left(v_summary, 4000))
  returning id into v_lead;

  insert into public.appointments (organization_id, customer_id, lead_id, kind, title, status, location, notes)
  values (v_org, v_customer, v_lead, 'inspection', 'Roof inspection: ' || v_name, 'requested', v_address,
          left(coalesce('Preferred time: ' || v_pref || E'\n', '') || coalesce(v_notes, ''), 4000))
  returning id into v_appt;

  insert into public.inspections (organization_id, customer_id, lead_id, appointment_id, inspection_type,
                                  property_address, preferred_dates, status, notes)
  values (v_org, v_customer, v_lead, v_appt,
          case v_service when 'storm_damage' then 'storm_damage' when 'leak' then 'leak'
                         when 'commercial' then 'commercial' when 'maintenance' then 'maintenance' else 'general' end,
          v_address, case when v_pref is null then null else jsonb_build_array(v_pref) end, 'requested', v_notes);

  update public.conversations set customer_id = v_customer, lead_id = v_lead where id = p_conversation;
  update private.widget_sessions set booked_at = now() where conversation_id = p_conversation;

  insert into public.messages (organization_id, conversation_id, direction, sender_type, body)
  values (v_org, p_conversation, 'outbound', 'system',
          'Thanks ' || split_part(v_name, ' ', 1) || '! Your inspection request is in. Our team will contact you to confirm a time.');

  insert into public.notifications (organization_id, user_id, type, title, body, link)
  select v_org, m.user_id, 'inspection.requested', 'New inspection request: ' || left(v_name, 100),
         left(v_summary, 2000), '/appointments'
    from public.memberships m
   where m.organization_id = v_org and m.status = 'active'
     and exists (select 1 from public.role_permissions rp where rp.role_key = m.role_key and rp.permission = 'appointments.read');

  return jsonb_build_object('customer_id', v_customer, 'lead_id', v_lead, 'appointment_id', v_appt);
end;
$$;

create or replace function public.widget_book_inspection(
  p_conversation uuid, p_token text, p_full_name text, p_phone text, p_email text,
  p_address text, p_service_type text, p_preferred_time text, p_notes text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  return private.book_inspection(private.widget_auth(p_conversation, p_token), p_conversation, p_full_name, p_phone,
                                 p_email, p_address, p_service_type, p_preferred_time, p_notes, 'website_chat');
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff: reply in a chat (marks it as handled by a person)
-- ---------------------------------------------------------------------------

create or replace function public.staff_reply(p_conversation uuid, p_body text, p_internal boolean default false)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_id uuid;
  v_body text := btrim(coalesce(p_body, ''));
begin
  select organization_id into v_org from public.conversations where id = p_conversation;
  if v_org is null or not public.has_permission(v_org, 'conversations.write') then
    raise exception 'not_allowed';
  end if;
  if char_length(v_body) = 0 or char_length(v_body) > 4000 then raise exception 'invalid_message'; end if;
  insert into public.messages (organization_id, conversation_id, direction, sender_type, sender_user_id, body)
  values (v_org, p_conversation, case when p_internal then 'internal' else 'outbound' end, 'staff', (select auth.uid()), v_body)
  returning id into v_id;
  if not p_internal then
    update public.conversations
       set handled_by = 'human', last_message_at = now(), unread_count = 0,
           assigned_to = coalesce(assigned_to, (select auth.uid()))
     where id = p_conversation;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke all on function public.widget_config(text) from public;
revoke all on function public.widget_start(text) from public;
revoke all on function public.widget_send(uuid, text, text) from public;
revoke all on function public.widget_ai_reply(uuid, text, text) from public;
revoke all on function public.widget_messages(uuid, text) from public;
revoke all on function public.widget_book_inspection(uuid, text, text, text, text, text, text, text, text) from public;
revoke all on function public.staff_reply(uuid, text, boolean) from public, anon;

grant execute on function public.widget_config(text) to anon, authenticated;
grant execute on function public.widget_start(text) to anon, authenticated;
grant execute on function public.widget_send(uuid, text, text) to anon, authenticated;
grant execute on function public.widget_ai_reply(uuid, text, text) to anon, authenticated;
grant execute on function public.widget_messages(uuid, text) to anon, authenticated;
grant execute on function public.widget_book_inspection(uuid, text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.staff_reply(uuid, text, boolean) to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;
