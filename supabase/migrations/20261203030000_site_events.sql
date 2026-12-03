-- First-party, cookieless funnel counting. One row per page view or step. No IP, no user id,
-- nothing stored on the visitor's device: only the page, a coarse traffic source and the time.
create table public.site_events (
  id bigint generated always as identity primary key,
  name text not null check (name in ('view', 'free_start', 'free_finish', 'quiz_start', 'quiz_finish', 'checkout_open')),
  path text not null default '' check (char_length(path) <= 120),
  source text not null default 'direct' check (char_length(source) <= 40),
  detail text check (char_length(detail) <= 40),
  created_at timestamptz not null default now()
);
create index site_events_created_idx on public.site_events (created_at);
alter table public.site_events enable row level security; -- no policies: server (secret key) only

-- Aggregates for the admin page and weekly email. Server only.
create or replace function public.admin_stats(since timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'events', (select coalesce(jsonb_agg(x order by x.name, x.detail), '[]') from (
      select name, coalesce(detail, '') as detail, count(*) as n from site_events where created_at >= since group by 1, 2) x),
    'viewsBySource', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (
      select source, count(*) as n from site_events where name = 'view' and created_at >= since group by 1) x),
    'checkoutsBySource', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (
      select source, count(*) as n from site_events where name = 'checkout_open' and created_at >= since group by 1) x),
    'topPages', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (
      select path, count(*) as n from site_events where name = 'view' and created_at >= since group by 1 order by 2 desc limit 15) x),
    'daily', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
      select (created_at at time zone 'Europe/London')::date as day,
        count(*) filter (where name = 'view') as views,
        count(*) filter (where name = 'free_start') as free_starts,
        count(*) filter (where name = 'checkout_open') as checkouts
      from site_events where created_at >= since group by 1) x),
    'purchases', (select coalesce(jsonb_agg(x), '[]') from (
      select product, count(*) as n from entitlements
      where created_at >= since and product <> 'liuk_partner' group by 1) x),
    'dailyPurchases', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
      select (created_at at time zone 'Europe/London')::date as day, count(*) as n from entitlements
      where created_at >= since and product in ('liuk_v1', 'liuk_duo') group by 1) x),
    'partnersAdded', (select count(*) from entitlements where product = 'liuk_partner' and created_at >= since),
    'activeCustomers', (select count(distinct customer_id) from entitlements
      where expires_at > now() and product in ('liuk_v1', 'liuk_duo', 'liuk_partner')),
    'subscribers', (select count(*) from email_subscribers where consent_at >= since and unsubscribed_at is null),
    'unsubscribes', (select count(*) from email_subscribers where unsubscribed_at >= since),
    'mocks', (select jsonb_build_object('taken', count(*), 'avg', round(avg(score), 1), 'passRate', round(100.0 * avg((score >= 18)::int)))
      from liuk_attempts where mode = 'mock' and total = 24 and created_at >= since),
    'firstMocks', (select jsonb_build_object('n', count(*), 'avg', round(avg(score), 1)) from (
      select distinct on (customer_id) customer_id, score, created_at from liuk_attempts
      where mode = 'mock' and total = 24 order by customer_id, created_at) f where f.created_at >= since),
    'openReports', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (
      select question_id, count(*) as n from question_reports where resolved_at is null group by 1) x)
  );
$$;
revoke all on function public.admin_stats(timestamptz) from public, anon, authenticated;
