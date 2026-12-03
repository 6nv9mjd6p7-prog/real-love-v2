-- Ephemeral test data only; run on a fresh GitHub Actions Supabase instance.
\set ON_ERROR_STOP on
begin;
insert into public.country_eligibility(country_code,registration_enabled,discovery_enabled)
values ('US',true,true) on conflict(country_code)
do update set registration_enabled=true,discovery_enabled=true;
insert into public.general_locations(country_code,region,locality,reference_latitude,reference_longitude,resolution_status)
values ('US','TX','V2 API Test Locale',30.267,-97.743,'resolved')
on conflict (country_code,region,locality) do nothing;
insert into public.interests(slug,label) values
('v2-api-reading','V2 API Reading'),
('v2-api-music','V2 API Music'),
('v2-api-hiking','V2 API Hiking') on conflict (slug) do nothing;
insert into public.topics(slug,label) values
('v2-api-philosophy','V2 API Philosophy') on conflict (slug) do nothing;
commit;
\echo 'PASS: isolated Step 5 catalog fixtures inserted'
