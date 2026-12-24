-- SMS / Messenger channel and billing tests. Runs after 20_front_desk_test.sql.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null

\set as_alice 'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''alice''))::text, false);'
\set as_bob   'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''bob''))::text, false);'
\set as_carol 'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''carol''))::text, false);'
\set as_anon  'set role anon; select set_config(''request.jwt.claims'', ''{}'', false);'
\set as_server 'set role service_role; select set_config(''request.jwt.claims'', ''{}'', false);'
\set as_root  'reset role;'
:as_root
grant usage on schema t to service_role;
grant select, insert, update on t.ids, t.results to service_role;
grant usage on sequence t.results_n_seq to service_role;
grant execute on all functions in schema t to service_role;

-- Connecting channels
:as_carol
select t.fails('sales rep cannot connect a channel',
  format($$ insert into public.channel_integrations (organization_id, channel, external_id) values (%L, 'sms', '+15125550100') $$, t.id('orgA')));
:as_alice
select t.fails('sms number must be E.164',
  format($$ insert into public.channel_integrations (organization_id, channel, external_id) values (%L, 'sms', '512-555-0100') $$, t.id('orgA')));
insert into public.channel_integrations (organization_id, channel, external_id) values (t.id('orgA'), 'sms', '+15125550100');
insert into public.channel_integrations (organization_id, channel, external_id) values (t.id('orgA'), 'messenger', '1234567890');
select t.fails('owner cannot mark a channel connected',
  format($$ update public.channel_integrations set status = 'connected' where organization_id = %L $$, t.id('orgA')));
:as_bob
select t.fails('another company cannot claim the same number',
  format($$ insert into public.channel_integrations (organization_id, channel, external_id) values (%L, 'sms', '+15125550100') $$, t.id('orgB')));
select t.ok('other company cannot see Acme channels', (select count(*) = 0 from public.channel_integrations));

-- Only the server can feed messages in
:as_anon
select t.fails('anon cannot inject SMS', $$ select public.channel_receive('sms', '+15125550100', '+15125559999', 'hi', 'SM1') $$);
:as_alice
select t.fails('signed-in user cannot inject SMS', $$ select public.channel_receive('sms', '+15125550100', '+15125559999', 'hi', 'SM1') $$);

:as_server
create temp table r as select public.channel_receive('sms', '+15125550100', '+15125559999', 'My roof is leaking', 'SM1') as v;
select t.ok('inbound SMS creates a conversation and asks for an AI reply',
  (select (v ->> 'ai_should_reply')::boolean and (v ->> 'new_conversation')::boolean and v ->> 'channel' = 'sms'
          and jsonb_array_length(v -> 'history') = 1 from r));
select t.ok('duplicate webhook is ignored',
  (select public.channel_receive('sms', '+15125550100', '+15125559999', 'My roof is leaking', 'SM1') ->> 'ignored' = 'duplicate'));
select t.ok('second SMS continues the same conversation',
  (select not (public.channel_receive('sms', '+15125550100', '+15125559999', '12 Oak St', 'SM2') ->> 'new_conversation')::boolean));
select t.ok('unknown number is ignored',
  (select public.channel_receive('sms', '+15125550199', '+15125559999', 'hi', 'SM3') ->> 'ignored' = 'no_integration'));
select public.channel_save_reply((select (v ->> 'conversation_id')::uuid from r), 'Sorry to hear that! What is the address?', 'SMout1', null);
select public.channel_book_inspection((select (v ->> 'conversation_id')::uuid from r), 'Tom Lee', '+15125559999', '', '12 Oak St', 'leak', '', 'Roof age: 15 years');
select t.ok('delivery info for staff replies',
  (select contact = '+15125559999' and external_id = '+15125550100' from public.conversation_delivery((select (v ->> 'conversation_id')::uuid from r))));
create temp table m as select public.channel_receive('messenger', '1234567890', '99887766', 'Do you do inspections?', 'mid.1') as v;
:as_root
grant select on r, m to authenticated;

:as_alice
select t.ok('SMS booking creates an sms lead', (select count(*) = 1 from public.leads where source = 'sms' and status = 'inspection_requested'));
select t.ok('messenger conversation visible to staff', (select count(*) = 1 from public.conversations where channel = 'messenger'));
select t.ok('AI SMS reply stored as sent', (select count(*) = 1 from public.messages where external_id = 'SMout1' and delivery_status = 'sent'));
:as_bob
select t.ok('other company sees no SMS conversations', (select count(*) = 0 from public.conversations where channel = 'sms'));

-- Disabled channel stops processing
:as_alice
update public.channel_integrations set enabled = false where channel = 'sms';
:as_server
select t.ok('disabled channel ignores messages',
  (select public.channel_receive('sms', '+15125550100', '+15125559999', 'hello?', 'SM9') ->> 'ignored' = 'no_integration'));

-- Billing
:as_root
select t.ok('companies get a 30-day free month',
  (select bool_and(trial_ends_at >= created_at + interval '29 days') from public.organizations where status = 'trial'));
select t.ok('subscriptions get a 30-day free month',
  (select bool_and(s.trial_ends_at >= o.created_at + interval '29 days') from public.subscriptions s join public.organizations o on o.id = s.organization_id where s.status = 'trialing'));
:as_alice
select t.ok('usage counts AI-booked leads this period',
  (select (u ->> 'in_free_month')::boolean and (u ->> 'booked_this_period')::int = 3 and not (u ->> 'chargeable_this_period')::boolean
     from (select public.billing_usage(t.id('orgA')) u) x));
:as_carol
select t.fails('only billing managers see usage', format($$ select public.billing_usage(%L) $$, t.id('orgA')));
:as_bob
select t.fails('other company cannot see usage', format($$ select public.billing_usage(%L) $$, t.id('orgA')));

-- After the free month: 3+ bookings makes the month chargeable
:as_root
update public.organizations set trial_ends_at = now() - interval '5 days', created_at = now() - interval '35 days' where id = t.id('orgA');
update public.subscriptions set trial_ends_at = now() - interval '5 days' where organization_id = t.id('orgA');
update public.leads set created_at = now() - interval '10 days' where organization_id = t.id('orgA');
:as_alice
select t.ok('fewer than 3 bookings after the free month is not chargeable',
  (select not (u ->> 'in_free_month')::boolean and (u ->> 'booked_this_period')::int = 0 and not (u ->> 'chargeable_this_period')::boolean
     from (select public.billing_usage(t.id('orgA')) u) x));
:as_root
update public.leads set created_at = now() - interval '1 day' where organization_id = t.id('orgA') and source in ('website_chat','sms');
:as_alice
select t.ok('3 or more bookings makes the month chargeable',
  (select (u ->> 'booked_this_period')::int >= 3 and (u ->> 'chargeable_this_period')::boolean
     from (select public.billing_usage(t.id('orgA')) u) x));

:as_root
\set QUIET off
\o
select name, error from t.results where error is not null and n > (select coalesce(max(n),0) from t.results) - 25 order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from t.results;
