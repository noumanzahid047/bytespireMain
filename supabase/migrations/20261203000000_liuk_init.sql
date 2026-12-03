-- Life in the UK test practice: customers, access, progress, email list, question reports.
-- Row Level Security is on for every table. Signed-in customers can only read their
-- own rows. All writes go through server code using the secret key (bypasses RLS).

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users (id) on delete set null,
  email text not null unique check (email = lower(email)),
  created_at timestamptz not null default now()
);

create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  product text not null,
  stripe_session_id text unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index entitlements_customer_idx on public.entitlements (customer_id, expires_at desc);

create table public.liuk_attempts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  mode text not null check (mode in ('mock', 'topic', 'mistakes')),
  question_ids text[] not null,
  answers jsonb not null,
  score integer not null,
  total integer not null,
  duration_seconds integer,
  created_at timestamptz not null default now()
);
create index liuk_attempts_customer_idx on public.liuk_attempts (customer_id, created_at desc);

create table public.email_subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  consent_at timestamptz not null default now(),
  source text not null,
  unsubscribe_token uuid not null default gen_random_uuid(),
  unsubscribed_at timestamptz
);

create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  question_id text not null,
  comment text not null check (char_length(comment) <= 1000),
  customer_id uuid references public.customers (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index question_reports_open_idx on public.question_reports (question_id) where resolved_at is null;

alter table public.customers enable row level security;
alter table public.entitlements enable row level security;
alter table public.liuk_attempts enable row level security;
alter table public.email_subscribers enable row level security;
alter table public.question_reports enable row level security;

create policy "own customer row" on public.customers
  for select to authenticated using (user_id = (select auth.uid()));

create policy "own entitlements" on public.entitlements
  for select to authenticated using (
    customer_id in (select id from public.customers where user_id = (select auth.uid()))
  );

create policy "own attempts" on public.liuk_attempts
  for select to authenticated using (
    customer_id in (select id from public.customers where user_id = (select auth.uid()))
  );
-- email_subscribers and question_reports: no policies, so only server code can touch them.

-- When someone signs in for the first time with a magic link, link their login to the
-- customer row the Stripe webhook created for the same email.
create function public.link_customer_to_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.customers set user_id = new.id
  where email = lower(new.email) and user_id is null;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.link_customer_to_user();

-- Questions with two or more open reports are hidden until reviewed.
create view public.liuk_hidden_questions with (security_invoker = true) as
  select question_id from public.question_reports
  where resolved_at is null
  group by question_id having count(*) >= 2;
