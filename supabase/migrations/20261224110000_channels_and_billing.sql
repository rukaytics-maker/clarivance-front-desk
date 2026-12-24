-- Text message (SMS) and Facebook Messenger channels for the AI front desk,
-- the "first month free" trial, and the "pay only when 3+ inspections are
-- booked" billing rule.

-- ---------------------------------------------------------------------------
-- New channel and source values
-- ---------------------------------------------------------------------------

alter table public.conversations drop constraint conversations_channel_check;
alter table public.conversations add constraint conversations_channel_check
  check (channel in ('website_chat','whatsapp','sms','messenger'));

alter table public.customers drop constraint customers_source_check;
alter table public.customers add constraint customers_source_check
  check (source in ('website_chat','whatsapp','sms','messenger','phone','referral','google','facebook','door_knocking','other'));

alter table public.leads drop constraint leads_source_check;
alter table public.leads add constraint leads_source_check
  check (source in ('website_chat','whatsapp','sms','messenger','phone','referral','google','facebook','door_knocking','other'));

create index conversations_contact_idx on public.conversations(organization_id, channel, external_contact, last_message_at desc)
  where external_contact is not null;

-- ---------------------------------------------------------------------------
-- Channel connections (which phone number / Facebook Page belongs to which company)
-- ---------------------------------------------------------------------------

create table public.channel_integrations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  channel text not null check (channel in ('sms','messenger')),
  -- SMS: the company's Twilio number in E.164 form (+15125550100). Messenger: the Facebook Page id.
  external_id text not null check (
    (channel = 'sms' and external_id ~ '^\+[1-9][0-9]{6,14}$') or (channel = 'messenger' and external_id ~ '^[0-9]{5,32}$')),
  display_name text check (display_name is null or char_length(display_name) <= 120),
  enabled boolean not null default true,
  status text not null default 'pending' check (status in ('pending','connected','error')),
  last_error text check (last_error is null or char_length(last_error) <= 500),
  last_inbound_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, channel),
  unique (channel, external_id)
);
create trigger channel_integrations_updated_at before update on public.channel_integrations
  for each row execute function private.set_updated_at();
create trigger channel_integrations_lock_org before update on public.channel_integrations
  for each row execute function private.lock_organization_id();
create trigger channel_integrations_audit after insert or update or delete on public.channel_integrations
  for each row execute function private.audit_row();

alter table public.channel_integrations enable row level security;
create policy channel_integrations_select on public.channel_integrations for select to authenticated
  using (public.has_permission(organization_id, 'integrations.manage'));
create policy channel_integrations_insert on public.channel_integrations for insert to authenticated
  with check (public.has_permission(organization_id, 'integrations.manage'));
create policy channel_integrations_update on public.channel_integrations for update to authenticated
  using (public.has_permission(organization_id, 'integrations.manage'))
  with check (public.has_permission(organization_id, 'integrations.manage'));
create policy channel_integrations_delete on public.channel_integrations for delete to authenticated
  using (public.has_permission(organization_id, 'integrations.manage'));
revoke all on public.channel_integrations from anon;
-- Only the server (after checking the connection works) marks a channel connected.
revoke update on public.channel_integrations from authenticated;
grant update (external_id, display_name, enabled) on public.channel_integrations to authenticated;
revoke insert on public.channel_integrations from authenticated;
grant insert (organization_id, channel, external_id, display_name, enabled) on public.channel_integrations to authenticated;

-- Facebook Page access tokens, encrypted by the server (AES-256-GCM) before
-- they are stored. Only the server's secret key can read or write this table.
create table private.channel_secrets (
  integration_id uuid primary key references public.channel_integrations(id) on delete cascade,
  token_ciphertext text not null,
  updated_at timestamptz not null default now()
);
revoke all on private.channel_secrets from public, anon, authenticated;

-- The private schema isn't exposed over the API, so the server reads and
-- writes the (already encrypted) token through these two functions.
create or replace function public.channel_set_secret(p_integration uuid, p_ciphertext text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.channel_secrets (integration_id, token_ciphertext) values (p_integration, p_ciphertext)
  on conflict (integration_id) do update set token_ciphertext = excluded.token_ciphertext, updated_at = now();
$$;
create or replace function public.channel_get_secret(p_integration uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select token_ciphertext from private.channel_secrets where integration_id = p_integration;
$$;
create or replace function public.channel_mark(p_integration uuid, p_status text, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.channel_integrations set status = p_status, last_error = left(p_error, 500) where id = p_integration;
$$;
revoke all on function public.channel_set_secret(uuid, text) from public, anon, authenticated;
revoke all on function public.channel_get_secret(uuid) from public, anon, authenticated;
revoke all on function public.channel_mark(uuid, text, text) from public, anon, authenticated;
grant execute on function public.channel_set_secret(uuid, text) to service_role;
grant execute on function public.channel_get_secret(uuid) to service_role;
grant execute on function public.channel_mark(uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Server-only functions (service_role): receive a message, save the AI's
-- answer, book an inspection. Called by the Twilio and Meta webhooks after
-- their signatures are verified.
-- ---------------------------------------------------------------------------

create or replace function public.channel_receive(
  p_channel text, p_external_id text, p_contact text, p_body text, p_external_message_id text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_int public.channel_integrations;
  v_conv uuid;
  v_body text := left(btrim(coalesce(p_body, '')), 4000);
  v_new boolean := false;
  v_greeting text;
begin
  select * into v_int from public.channel_integrations
   where channel = p_channel and external_id = p_external_id and enabled;
  if v_int.id is null then return jsonb_build_object('ignored', 'no_integration'); end if;
  if not exists (select 1 from public.organizations o where o.id = v_int.organization_id and o.status in ('trial','active')) then
    return jsonb_build_object('ignored', 'inactive_company');
  end if;
  if p_contact is null or char_length(p_contact) > 64 or char_length(v_body) = 0 then
    return jsonb_build_object('ignored', 'empty');
  end if;
  -- Providers retry webhooks: a message id we already stored is ignored.
  if p_external_message_id is not null and exists (
       select 1 from public.messages where organization_id = v_int.organization_id and external_id = p_external_message_id) then
    return jsonb_build_object('ignored', 'duplicate');
  end if;
  -- Continue the contact's recent conversation, or start a new one.
  select id into v_conv from public.conversations
   where organization_id = v_int.organization_id and channel = p_channel and external_contact = p_contact
     and last_message_at > now() - interval '30 days'
   order by last_message_at desc limit 1;
  if v_conv is null then
    perform private.widget_check_rate(v_int.organization_id, null, 'start');
    insert into public.conversations (organization_id, channel, status, handled_by, external_contact, last_message_at)
    values (v_int.organization_id, p_channel, 'open', 'ai', p_contact, now())
    returning id into v_conv;
    v_new := true;
  end if;
  perform private.widget_check_rate(v_int.organization_id, v_conv, 'message');

  insert into public.messages (organization_id, conversation_id, direction, sender_type, body, external_id)
  values (v_int.organization_id, v_conv, 'inbound', 'customer', v_body, p_external_message_id);
  update public.conversations
     set last_message_at = now(), last_inbound_at = now(), unread_count = unread_count + 1,
         status = case when status = 'closed' then 'open' else status end
   where id = v_conv;
  update public.channel_integrations set last_inbound_at = now(), status = 'connected', last_error = null where id = v_int.id;

  return private.front_desk_context(v_int.organization_id, v_conv)
         || jsonb_build_object('conversation_id', v_conv, 'organization_id', v_int.organization_id,
                               'integration_id', v_int.id, 'new_conversation', v_new);
end;
$$;

create or replace function public.channel_save_reply(p_conversation uuid, p_body text, p_external_message_id text, p_error text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.conversations where id = p_conversation;
  if v_org is null then raise exception 'not_found'; end if;
  insert into public.messages (organization_id, conversation_id, direction, sender_type, body, external_id, delivery_status, error)
  values (v_org, p_conversation, 'outbound', 'ai', left(p_body, 8000), p_external_message_id,
          case when p_error is null then 'sent' else 'failed' end, left(p_error, 500));
  update public.conversations set last_message_at = now() where id = p_conversation;
end;
$$;

create or replace function public.channel_book_inspection(
  p_conversation uuid, p_full_name text, p_phone text, p_email text, p_address text,
  p_service_type text, p_preferred_time text, p_notes text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.conversations;
begin
  select * into v_conv from public.conversations where id = p_conversation;
  if v_conv.id is null then raise exception 'not_found'; end if;
  return private.book_inspection(v_conv.organization_id, p_conversation, p_full_name, p_phone, p_email, p_address,
                                 p_service_type, p_preferred_time, p_notes, v_conv.channel);
end;
$$;

-- Staff replies on SMS/Messenger are delivered by the server; this tells it where.
create or replace function public.conversation_delivery(p_conversation uuid)
returns table (channel text, contact text, external_id text, integration_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select c.channel, c.external_contact, i.external_id, i.id
    from public.conversations c
    join public.channel_integrations i on i.organization_id = c.organization_id and i.channel = c.channel
   where c.id = p_conversation;
$$;

revoke all on function public.channel_receive(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.channel_save_reply(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.channel_book_inspection(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.conversation_delivery(uuid) from public, anon, authenticated;
grant execute on function public.channel_receive(text, text, text, text, text) to service_role;
grant execute on function public.channel_save_reply(uuid, text, text, text) to service_role;
grant execute on function public.channel_book_inspection(uuid, text, text, text, text, text, text, text) to service_role;
grant execute on function public.conversation_delivery(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- First month free
-- ---------------------------------------------------------------------------

alter table public.organizations alter column trial_ends_at set default (now() + interval '30 days');
update public.organizations set trial_ends_at = created_at + interval '30 days'
 where status = 'trial' and (trial_ends_at is null or trial_ends_at < created_at + interval '30 days');
update public.subscriptions s set trial_ends_at = o.created_at + interval '30 days'
  from public.organizations o
 where o.id = s.organization_id and s.status = 'trialing'
   and (s.trial_ends_at is null or s.trial_ends_at < o.created_at + interval '30 days');

create or replace function private.seed_subscription_trial()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'trialing' then
    new.trial_ends_at := greatest(coalesce(new.trial_ends_at, now()), now() + interval '30 days');
  end if;
  return new;
end;
$$;
create trigger subscriptions_trial_30_days before insert on public.subscriptions
  for each row execute function private.seed_subscription_trial();

-- ---------------------------------------------------------------------------
-- Pay only when it works: a billing month is chargeable only if the front
-- desk booked at least 3 inspection requests in it.
-- ---------------------------------------------------------------------------

create or replace function public.billing_usage(p_org uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_trial_end timestamptz;
  v_start timestamptz;
  v_end timestamptz;
  v_booked int;
  v_months jsonb;
begin
  if not public.has_permission(p_org, 'billing.manage') then raise exception 'not_allowed'; end if;
  select coalesce(s.trial_ends_at, o.trial_ends_at, o.created_at + interval '30 days')
    into v_trial_end
    from public.organizations o left join public.subscriptions s on s.organization_id = o.id
   where o.id = p_org;

  if now() < v_trial_end then
    v_start := v_trial_end - interval '30 days';
    v_end := v_trial_end;
  else
    -- Monthly periods that start when the free month ends.
    v_start := v_trial_end + (floor(extract(epoch from now() - v_trial_end) / extract(epoch from interval '30 days')) * interval '30 days');
    v_end := v_start + interval '30 days';
  end if;

  select count(*) into v_booked from public.leads
   where organization_id = p_org and source in ('website_chat','sms','messenger','whatsapp')
     and created_at >= v_start and created_at < v_end;

  select coalesce(jsonb_agg(jsonb_build_object('start', p.s, 'end', p.s + interval '30 days', 'booked', p.n,
                                                'chargeable', p.n >= 3) order by p.s desc), '[]'::jsonb)
    into v_months
    from (select g.s, (select count(*) from public.leads l
                        where l.organization_id = p_org and l.source in ('website_chat','sms','messenger','whatsapp')
                          and l.created_at >= g.s and l.created_at < g.s + interval '30 days') as n
            from generate_series(v_trial_end, now() - interval '30 days', interval '30 days') as g(s)
           order by g.s desc limit 12) p;

  return jsonb_build_object(
    'in_free_month', now() < v_trial_end,
    'free_month_ends', v_trial_end,
    'period_start', v_start,
    'period_end', v_end,
    'booked_this_period', v_booked,
    'threshold', 3,
    'chargeable_this_period', now() >= v_trial_end and v_booked >= 3,
    'past_periods', v_months
  );
end;
$$;
revoke all on function public.billing_usage(uuid) from public, anon;
grant execute on function public.billing_usage(uuid) to authenticated;
