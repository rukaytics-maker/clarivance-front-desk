-- Tenant isolation and permission tests. Run with scripts/test-db.sh.
-- Each check raises an exception on failure, so the run stops at the first problem.
\set ON_ERROR_STOP on
\set QUIET on
\o /dev/null

create schema t;
create table t.ids (name text primary key, id uuid);
create table t.results (n serial, name text, passed boolean, error text);
grant usage on schema t to authenticated, anon;
grant select, insert, update on t.ids, t.results to authenticated, anon;
grant usage on sequence t.results_n_seq to authenticated, anon;

create function t.id(p text) returns uuid language sql stable as $$ select id from t.ids where name = p $$;
grant execute on function t.id(text) to authenticated, anon;
create function t.ok(p_name text, p_cond boolean) returns void language plpgsql as $$
begin
  insert into t.results(name, passed) values (p_name, coalesce(p_cond, false));
  if not coalesce(p_cond, false) then raise exception 'FAILED: %', p_name; end if;
end $$;
grant execute on function t.ok(text, boolean) to authenticated, anon;
-- Runs SQL and passes only if it raises an error.
create function t.fails(p_name text, p_sql text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    insert into t.results(name, passed, error) values (p_name, true, sqlerrm);
    return;
  end;
  insert into t.results(name, passed) values (p_name, false);
  raise exception 'FAILED (no error raised): %', p_name;
end $$;
grant execute on function t.fails(text, text) to authenticated, anon;

-- People
insert into t.ids values
  ('alice', gen_random_uuid()), ('bob', gen_random_uuid()), ('carol', gen_random_uuid()),
  ('dave', gen_random_uuid()), ('eve', gen_random_uuid()), ('sam', gen_random_uuid()), ('mona', gen_random_uuid());
insert into auth.users (id, email, raw_user_meta_data) values
  (t.id('alice'), 'alice@acme.test', '{"full_name":"Alice Owner"}'),
  (t.id('bob'),   'bob@bravo.test',  '{"full_name":"Bob Owner"}'),
  (t.id('carol'), 'carol@acme.test', '{"full_name":"Carol Sales"}'),
  (t.id('dave'),  'dave@acme.test',  '{"full_name":"Dave Inspector"}'),
  (t.id('eve'),   'eve@else.test',   '{"full_name":"Eve Outsider"}'),
  (t.id('sam'),   'sam@clarivance.test', '{"full_name":"Sam Admin"}'),
  (t.id('mona'),  'mona@acme.test',  '{"full_name":"Mona Manager"}');
update public.users set is_super_admin = true where id = t.id('sam');
select t.ok('profile row created for each sign-up', (select count(*) = 7 from public.users));

-- Helper to act as a user (psql variables keep it readable)
\set as_alice 'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''alice''))::text, false);'
\set as_bob   'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''bob''))::text, false);'
\set as_carol 'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''carol''))::text, false);'
\set as_dave  'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''dave''))::text, false);'
\set as_eve   'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''eve''))::text, false);'
\set as_sam   'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''sam''))::text, false);'
\set as_mona  'set role authenticated; select set_config(''request.jwt.claims'', json_build_object(''sub'', t.id(''mona''))::text, false);'
\set as_anon  'set role anon; select set_config(''request.jwt.claims'', ''{}'', false);'
\set as_root  'reset role;'

-- Companies -------------------------------------------------------------------
:as_alice
insert into t.ids select 'orgA', public.create_organization('Acme Roofing');
:as_bob
insert into t.ids select 'orgB', public.create_organization('Bravo Roofing');
:as_alice
select t.ok('owner sees only own company', (select count(*) = 1 from public.organizations));
select t.ok('new company seeded with 10 workflows, all off',
  (select count(*) = 10 and bool_and(not enabled) from public.automation_workflows where organization_id = t.id('orgA')));
select t.fails('anonymous-style call without login cannot create company',
  $$ select set_config('request.jwt.claims', '{}', false); select public.create_organization('X Roofing') $$);
select set_config('request.jwt.claims', json_build_object('sub', t.id('alice'))::text, false);

-- Customers in A, B ------------------------------------------------------------
with x as (insert into public.customers (organization_id, full_name, phone)
  values (t.id('orgA'), 'Homeowner A', '817-555-0101') returning id) insert into t.ids select 'custA', id from x;
select t.fails('cannot insert a customer into another company',
  format($$ insert into public.customers (organization_id, full_name) values (%L, 'Sneaky') $$, t.id('orgB')));
:as_bob
with x as (insert into public.customers (organization_id, full_name)
  values (t.id('orgB'), 'Homeowner B') returning id) insert into t.ids select 'custB', id from x;
select t.ok('company B cannot see company A customers', (select count(*) = 0 from public.customers where organization_id = t.id('orgA')));
select t.ok('company B sees its own customer', (select count(*) = 1 from public.customers));
with u as (update public.customers set full_name = 'Hacked' where id = t.id('custA') returning 1)
select t.ok('company B cannot update company A customer', (select count(*) = 0 from u));
with d as (delete from public.customers where id = t.id('custA') returning 1)
select t.ok('company B cannot delete company A customer', (select count(*) = 0 from d));
select t.fails('cannot link a lead to another company''s customer',
  format($$ insert into public.leads (organization_id, customer_id) values (%L, %L) $$, t.id('orgB'), t.id('custA')));
select t.fails('company B cannot read company A dashboard numbers',
  format($$ select public.organization_overview(%L) $$, t.id('orgA')));
select t.ok('company B sees no audit entries of company A', (select count(*) = 0 from public.audit_logs where organization_id = t.id('orgA')));
select t.ok('company B cannot see company A profiles', (select count(*) = 0 from public.users where id = t.id('alice')));

-- Moving a row to another tenant is blocked
:as_alice
select t.fails('organization_id cannot be changed on update',
  format($$ update public.customers set organization_id = %L where id = %L $$, t.id('orgB'), t.id('custA')));

-- Invitations -----------------------------------------------------------------
insert into t.ids values ('dummy', null);
create temp table tok (name text, token text);
grant all on tok to authenticated, anon;
insert into tok select 'carol', public.create_invitation(t.id('orgA'), 'carol@acme.test', 'sales_rep');
insert into tok select 'dave',  public.create_invitation(t.id('orgA'), 'Dave@Acme.test', 'inspector');
insert into tok select 'mona',  public.create_invitation(t.id('orgA'), 'mona@acme.test', 'manager');
select t.ok('only a hash of the token is stored',
  (select count(*) = 0 from public.invitations i join tok on i.token_hash = tok.token));
select t.fails('invalid email is rejected', format($$ select public.create_invitation(%L, 'not-an-email', 'employee') $$, t.id('orgA')));
select t.fails('super_admin cannot be invited as a company role', format($$ select public.create_invitation(%L, 'x@y.test', 'super_admin') $$, t.id('orgA')));
:as_anon
select t.ok('invitation preview works before sign-in',
  (select organization_name = 'Acme Roofing' and usable from public.get_invitation((select token from tok where name = 'carol'))));
select t.fails('anon cannot read customers', $$ select * from public.customers $$);
select t.fails('anon cannot accept an invitation', format($$ select public.accept_invitation(%L) $$, (select token from tok where name = 'carol')));
:as_eve
select t.fails('someone else cannot accept an invitation sent to another email',
  format($$ select public.accept_invitation(%L) $$, (select token from tok where name = 'dave')));
select t.ok('outsider sees no companies', (select count(*) = 0 from public.organizations));
:as_carol
select public.accept_invitation((select token from tok where name = 'carol'));
select t.fails('an invitation cannot be used twice', format($$ select public.accept_invitation(%L) $$, (select token from tok where name = 'carol')));
:as_dave
select public.accept_invitation((select token from tok where name = 'dave'));
:as_mona
select public.accept_invitation((select token from tok where name = 'mona'));

-- Role permissions -------------------------------------------------------------
:as_carol
select t.ok('sales rep sees company A customers', (select count(*) = 1 from public.customers));
select t.ok('sales rep cannot see company B customers', (select count(*) = 0 from public.customers where organization_id = t.id('orgB')));
with x as (insert into public.leads (organization_id, customer_id, status)
  values (t.id('orgA'), t.id('custA'), 'new') returning id) insert into t.ids select 'leadA', id from x;
select t.ok('sales rep cannot read WhatsApp settings', (select count(*) = 0 from public.whatsapp_integrations));
select t.ok('sales rep cannot read the audit log', (select count(*) = 0 from public.audit_logs));
select t.ok('sales rep cannot read invitations', (select count(*) = 0 from public.invitations));
select t.fails('sales rep cannot invite people', format($$ select public.create_invitation(%L, 'z@acme.test', 'employee') $$, t.id('orgA')));
select t.fails('sales rep cannot add memberships directly',
  format($$ insert into public.memberships (organization_id, user_id, role_key) values (%L, %L, 'owner') $$, t.id('orgA'), t.id('eve')));
select t.fails('nobody can make themselves super admin', $$ update public.users set is_super_admin = true $$);

-- Estimates: drafts need an owner or manager to approve
with x as (insert into public.estimates (organization_id, customer_id, number, ai_generated)
  values (t.id('orgA'), t.id('custA'), 'EST-0001', true) returning id) insert into t.ids select 'estA', id from x;
select t.ok('new estimate starts as draft', (select status = 'draft' from public.estimates where id = t.id('estA')));
select t.fails('sales rep cannot approve an estimate', format($$ update public.estimates set status = 'approved' where id = %L $$, t.id('estA')));
select t.fails('estimate cannot be sent before approval', format($$ update public.estimates set status = 'sent' where id = %L $$, t.id('estA')));
select t.fails('approval fields cannot be written directly', format($$ update public.estimates set approved_by = %L where id = %L $$, t.id('carol'), t.id('estA')));
:as_dave
select t.fails('inspector cannot create customers', format($$ insert into public.customers (organization_id, full_name) values (%L, 'X') $$, t.id('orgA')));
select t.ok('inspector can read customers', (select count(*) = 1 from public.customers));
select t.ok('inspector cannot read leads', (select count(*) = 0 from public.leads));
:as_alice
update public.estimates set status = 'approved' where id = t.id('estA');
select t.ok('owner approval records who and when',
  (select approved_by = t.id('alice') and approved_at is not null from public.estimates where id = t.id('estA')));
select t.ok('owner can see team profiles', (select count(*) = 4 from public.users));

-- Team management rules
:as_mona
select t.fails('manager cannot invite an owner', format($$ select public.create_invitation(%L, 'o@acme.test', 'owner') $$, t.id('orgA')));
select t.fails('manager cannot invite another manager', format($$ select public.create_invitation(%L, 'm2@acme.test', 'manager') $$, t.id('orgA')));
select t.ok('manager can invite an employee', (select length(public.create_invitation(t.id('orgA'), 'emp@acme.test', 'employee')) = 64));
select t.fails('manager cannot demote the owner',
  format($$ select public.update_member_role((select id from public.memberships where user_id = %L and organization_id = %L), 'employee') $$, t.id('alice'), t.id('orgA')));
select public.update_member_role((select id from public.memberships where user_id = t.id('dave') and organization_id = t.id('orgA')), 'employee');
select t.ok('manager can change an inspector to employee',
  (select role_key = 'employee' from public.memberships where user_id = t.id('dave') and organization_id = t.id('orgA')));
:as_alice
select t.fails('owner cannot change their own role',
  format($$ select public.update_member_role((select id from public.memberships where user_id = %L and organization_id = %L), 'manager') $$, t.id('alice'), t.id('orgA')));
select t.fails('owner cannot remove themselves (last owner)',
  format($$ select public.remove_member((select id from public.memberships where user_id = %L and organization_id = %L)) $$, t.id('alice'), t.id('orgA')));
select t.fails('owner cannot change platform-controlled company status',
  format($$ update public.organizations set status = 'active' where id = %L $$, t.id('orgA')));
update public.organizations set phone = '817-555-0000' where id = t.id('orgA');
select t.ok('owner can edit company profile', (select phone = '817-555-0000' from public.organizations where id = t.id('orgA')));
select t.fails('owner cannot read the secrets schema', $$ select * from private.whatsapp_secrets $$);
select t.fails('users cannot write audit entries', format($$ insert into public.audit_logs (organization_id, action, entity_type) values (%L, 'fake', 'x') $$, t.id('orgA')));
select t.fails('users cannot edit subscriptions', format($$ update public.subscriptions set status = 'active' where organization_id = %L $$, t.id('orgA')));
select t.ok('audit log recorded customer, membership and estimate changes',
  (select count(distinct entity_type) >= 3 from public.audit_logs where organization_id = t.id('orgA')));
select t.ok('audit log records the actor', (select bool_and(actor_user_id is not null) from public.audit_logs where organization_id = t.id('orgA')));
select t.ok('overview counts come from real rows',
  (select (v ->> 'total_leads')::int = 1 and (v ->> 'approved_estimates')::int = 1
     from (select public.organization_overview(t.id('orgA')) v) x));

-- Disabled member loses access
select public.set_member_status((select id from public.memberships where user_id = t.id('carol') and organization_id = t.id('orgA')), 'disabled');
:as_carol
select t.ok('disabled member sees nothing', (select count(*) = 0 from public.customers));
:as_alice
select public.set_member_status((select id from public.memberships where user_id = t.id('carol') and organization_id = t.id('orgA')), 'active');

-- Suspended company is read-only
:as_root
update public.organizations set status = 'suspended' where id = t.id('orgA');
:as_carol
select t.ok('suspended company can still read', (select count(*) = 1 from public.customers));
select t.fails('suspended company cannot write', format($$ insert into public.customers (organization_id, full_name) values (%L, 'Y') $$, t.id('orgA')));
:as_root
update public.organizations set status = 'trial' where id = t.id('orgA');

-- Super admin
:as_sam
select t.ok('super admin sees every company', (select count(*) = 2 from public.organizations));
select t.ok('super admin sees every customer', (select count(*) = 2 from public.customers));

:as_root
\set QUIET off
\o
select name, error from t.results where error is not null order by n;
select count(*) filter (where passed) as passed, count(*) filter (where not passed) as failed from t.results;
