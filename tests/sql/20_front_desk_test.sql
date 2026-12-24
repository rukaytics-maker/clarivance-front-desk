-- Website chat widget and front desk tests. Runs after 10_tenant_isolation_test.sql
-- (reuses its people, companies and the t schema).
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null

\set as_alice 'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''alice''))::text, false);'
\set as_bob   'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''bob''))::text, false);'
\set as_carol 'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''carol''))::text, false);'
\set as_dave  'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''dave''))::text, false);'
\set as_eve   'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''eve''))::text, false);'
\set as_anon  'set role anon; select set_config(''request.jwt.claims'', ''{}'', false);'
\set as_root  'reset role;'

:as_root
create table t.kv (k text primary key, v text);
grant select, insert, update on t.kv to anon, authenticated;
select t.ok('every company gets front desk settings', (select count(*) = 2 from public.front_desk_settings));
insert into t.kv select 'keyA', widget_key from public.front_desk_settings where organization_id = t.id('orgA');
insert into t.kv select 'keyB', widget_key from public.front_desk_settings where organization_id = t.id('orgB');
create function t.v(p text) returns text language sql stable as $$ select v from t.kv where k = p $$;
grant execute on function t.v(text) to anon, authenticated;

-- Anonymous visitor
:as_anon
select t.fails('anon cannot read settings table', 'select * from public.front_desk_settings');
select t.fails('anon cannot read conversations', 'select * from public.conversations');
select t.fails('anon cannot read messages', 'select * from public.messages');
select t.ok('widget config for a real key', (select company_name = 'Acme Roofing' from public.widget_config(t.v('keyA'))));
select t.ok('widget config empty for unknown key', (select count(*) = 0 from public.widget_config('nope')));
select t.fails('cannot start chat with unknown key', $$ select public.widget_start('nope') $$);

with s as (select * from public.widget_start(t.v('keyA')))
insert into t.kv select 'convA', conversation_id::text from s union all select 'tokA', token from s;

select t.ok('greeting is the first message',
  (select count(*) = 1 and min(sender_type) = 'ai' from public.widget_messages(t.v('convA')::uuid, t.v('tokA'))));
select t.fails('wrong token is rejected',
  format($$ select public.widget_messages(%L, %L) $$, t.v('convA'), repeat('a', 64)));
select t.fails('short token is rejected',
  format($$ select public.widget_send(%L, 'x', 'hello') $$, t.v('convA')));
select t.fails('empty message is rejected',
  format($$ select public.widget_send(%L, %L, '   ') $$, t.v('convA'), t.v('tokA')));
select t.fails('very long message is rejected',
  format($$ select public.widget_send(%L, %L, %L) $$, t.v('convA'), t.v('tokA'), repeat('x', 1001)));

select t.ok('send returns AI context',
  (select (r ->> 'ai_should_reply')::boolean and r -> 'company' ->> 'name' = 'Acme Roofing'
          and jsonb_array_length(r -> 'history') = 2
     from (select public.widget_send(t.v('convA')::uuid, t.v('tokA'), 'Do you fix leaks?') r) x));
select public.widget_ai_reply(t.v('convA')::uuid, t.v('tokA'), 'Yes, we repair leaks. Want to book a free inspection?');
select t.ok('AI reply stored', (select count(*) = 3 from public.widget_messages(t.v('convA')::uuid, t.v('tokA'))));

-- Booking validation
select t.fails('booking needs phone or email',
  format($$ select public.widget_book_inspection(%L, %L, 'Jane Doe', '', '', '1 Main St', 'leak', '', '') $$, t.v('convA'), t.v('tokA')));
select t.fails('booking rejects bad phone',
  format($$ select public.widget_book_inspection(%L, %L, 'Jane Doe', 'abc', '', '1 Main St', 'leak', '', '') $$, t.v('convA'), t.v('tokA')));
select t.fails('booking rejects bad service',
  format($$ select public.widget_book_inspection(%L, %L, 'Jane Doe', '555-123-4567', '', '1 Main St', 'hack', '', '') $$, t.v('convA'), t.v('tokA')));
select t.fails('booking needs an address',
  format($$ select public.widget_book_inspection(%L, %L, 'Jane Doe', '555-123-4567', '', '', 'leak', '', '') $$, t.v('convA'), t.v('tokA')));

select public.widget_book_inspection(t.v('convA')::uuid, t.v('tokA'), 'Jane Doe', '555-123-4567', 'jane@example.test',
  '1 Main St, Austin', 'leak', 'Tuesday morning', 'Water in the attic');

-- Staff side
:as_alice
select t.ok('booking created a website customer',
  (select count(*) = 1 from public.customers where full_name = 'Jane Doe' and source = 'website_chat'));
select t.ok('booking created an inspection_requested lead with high urgency',
  (select count(*) = 1 from public.leads where status = 'inspection_requested' and urgency = 'high' and source = 'website_chat'));
select t.ok('booking created a requested (not scheduled) appointment',
  (select count(*) = 1 from public.appointments where status = 'requested' and kind = 'inspection' and starts_at is null));
select t.ok('booking created a requested inspection',
  (select count(*) = 1 from public.inspections where status = 'requested' and inspection_type = 'leak'));
select t.ok('conversation linked to customer and lead',
  (select customer_id is not null and lead_id is not null from public.conversations where id = t.v('convA')::uuid));
select t.ok('owner got a notification', (select count(*) = 1 from public.notifications where type = 'inspection.requested'));
:as_dave
select t.ok('inspector (can read appointments) got a notification',
  (select count(*) = 1 from public.notifications where type = 'inspection.requested'));

-- Same contact books again: customer reused
:as_anon
with s as (select * from public.widget_start(t.v('keyA')))
insert into t.kv select 'convA2', conversation_id::text from s union all select 'tokA2', token from s;
select public.widget_book_inspection(t.v('convA2')::uuid, t.v('tokA2'), 'Jane Doe', '555-123-4567', '', '1 Main St', 'repair', '', '');
:as_alice
select t.ok('returning contact reuses the customer', (select count(*) = 1 from public.customers where full_name = 'Jane Doe'));

-- Other tenant sees none of it
:as_bob
select t.ok('other company sees no Acme conversations', (select count(*) = 0 from public.conversations));
select t.ok('other company sees no Acme leads', (select count(*) = 0 from public.leads where source = 'website_chat'));
select t.fails('other company cannot reply in Acme chat',
  format($$ select public.staff_reply(%L, 'hi') $$, t.v('convA')));
:as_anon
select t.fails('Acme token does not open a Bravo chat',
  format($$ select public.widget_send(%L, %L, 'hi') $$,
         (select conversation_id from public.widget_start(t.v('keyB'))), t.v('tokA')));

-- Staff takeover
:as_dave
select t.fails('inspector cannot reply to chats', format($$ select public.staff_reply(%L, 'hi') $$, t.v('convA')));
:as_carol
select public.staff_reply(t.v('convA')::uuid, 'Hi Jane, this is Carol. I can come Tuesday at 10.');
select public.staff_reply(t.v('convA')::uuid, 'Internal: check gutter too', true);
select t.ok('staff reply hands chat to a human', (select handled_by = 'human' from public.conversations where id = t.v('convA')::uuid));
:as_anon
select t.ok('visitor sees staff reply but not internal note',
  (select bool_or(sender_type = 'staff') and not bool_or(body like 'Internal:%')
     from public.widget_messages(t.v('convA')::uuid, t.v('tokA'))));
select t.ok('AI stops replying after takeover',
  (select not (r ->> 'ai_should_reply')::boolean from (select public.widget_send(t.v('convA')::uuid, t.v('tokA'), 'Great thanks') r) x));
select public.widget_ai_reply(t.v('convA')::uuid, t.v('tokA'), 'should not be saved');
select t.ok('late AI reply is dropped after takeover',
  (select count(*) = 0 from public.widget_messages(t.v('convA')::uuid, t.v('tokA')) where body = 'should not be saved'));

-- Settings permissions
:as_carol
update public.front_desk_settings set greeting = 'hacked' where organization_id = t.id('orgA');
select t.ok('sales rep cannot change front desk settings',
  (select greeting <> 'hacked' from public.front_desk_settings where organization_id = t.id('orgA')));
select t.fails('nobody can change the widget key',
  format($$ update public.front_desk_settings set widget_key = 'x' where organization_id = %L $$, t.id('orgA')));
:as_alice
update public.front_desk_settings set greeting = 'Hello from Acme' where organization_id = t.id('orgA');
select t.ok('owner can change the greeting',
  (select greeting = 'Hello from Acme' from public.front_desk_settings where organization_id = t.id('orgA')));

-- Disabled widget and suspended company stop the chat
update public.front_desk_settings set widget_enabled = false where organization_id = t.id('orgA');
:as_anon
select t.fails('disabled widget rejects messages',
  format($$ select public.widget_send(%L, %L, 'hi') $$, t.v('convA'), t.v('tokA')));
select t.ok('disabled widget has no config', (select count(*) = 0 from public.widget_config(t.v('keyA'))));
:as_alice
update public.front_desk_settings set widget_enabled = true where organization_id = t.id('orgA');

-- Rate limit: a single chat cannot flood
:as_anon
with s as (select * from public.widget_start(t.v('keyA')))
insert into t.kv select 'convA3', conversation_id::text from s union all select 'tokA3', token from s;
select public.widget_send(t.v('convA3')::uuid, t.v('tokA3'), 'msg ' || g) from generate_series(1, 25) g;
select t.fails('26th message in 10 minutes is rate limited',
  format($$ select public.widget_send(%L, %L, 'one more') $$, t.v('convA3'), t.v('tokA3')));

-- New companies get settings automatically
:as_eve
select public.create_organization('Eve Roofing');
:as_root
select t.ok('new company gets front desk settings',
  (select count(*) = 1 from public.front_desk_settings f join public.organizations o on o.id = f.organization_id where o.name = 'Eve Roofing'));

:as_root
\set QUIET off
\o
select name, error from t.results where error is not null and n > (select coalesce(max(n),0) from t.results) - 60 order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from t.results;
