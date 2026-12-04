-- Feedback from the free mock result page: a 1-5 rating, an optional comment, and opt-in
-- permission to show the comment on the site with a first name. Written only by the API.
create table public.mock_feedback (
  id uuid primary key default gen_random_uuid(),
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  can_quote boolean not null default false,
  first_name text check (char_length(first_name) <= 40),
  score smallint check (score between 0 and 24),
  created_at timestamptz not null default now()
);
create index mock_feedback_created_idx on public.mock_feedback (created_at desc);
alter table public.mock_feedback enable row level security;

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
      where created_at >= since and product <> 'liuk_partner' and coalesce(stripe_session_id, '') not like 'manual:%' group by 1) x),
    'dailyPurchases', (select coalesce(jsonb_agg(x order by x.day), '[]') from (
      select (created_at at time zone 'Europe/London')::date as day, count(*) as n from entitlements
      where created_at >= since and product in ('liuk_v1', 'liuk_duo', 'english_v1') and coalesce(stripe_session_id, '') not like 'manual:%' group by 1) x),
    'partnersAdded', (select count(*) from entitlements where product = 'liuk_partner' and created_at >= since),
    'activeCustomers', (select count(distinct customer_id) from entitlements
      where expires_at > now() and product in ('liuk_v1', 'liuk_duo', 'liuk_partner', 'english_v1') and coalesce(stripe_session_id, '') not like 'manual:%'),
    'englishActive', (select count(distinct customer_id) from entitlements
      where expires_at > now() and product = 'english_v1' and coalesce(stripe_session_id, '') not like 'manual:%'),
    'speaking', (select jsonb_build_object('attempts', count(*), 'customers', count(distinct customer_id))
      from english_speaking_attempts where created_at >= since),
    'subscribers', (select count(*) from email_subscribers where consent_at >= since and unsubscribed_at is null),
    'unsubscribes', (select count(*) from email_subscribers where unsubscribed_at >= since),
    'mocks', (select jsonb_build_object('taken', count(*), 'avg', round(avg(score), 1), 'passRate', round(100.0 * avg((score >= 18)::int)))
      from liuk_attempts where mode = 'mock' and total = 24 and created_at >= since),
    'firstMocks', (select jsonb_build_object('n', count(*), 'avg', round(avg(score), 1)) from (
      select distinct on (customer_id) customer_id, score, created_at from liuk_attempts
      where mode = 'mock' and total = 24 order by customer_id, created_at) f where f.created_at >= since),
    'feedback', (select jsonb_build_object('n', count(*), 'avg', round(avg(rating), 1),
      'latest', (select coalesce(jsonb_agg(x order by x.created_at desc), '[]') from (
        select rating, comment, can_quote, first_name, score, created_at from mock_feedback
        where created_at >= since order by created_at desc limit 20) x))
      from mock_feedback where created_at >= since),
    'openReports', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (
      select question_id, count(*) as n from question_reports where resolved_at is null group by 1) x)
  );
$$;
revoke all on function public.admin_stats(timestamptz) from public, anon, authenticated;
