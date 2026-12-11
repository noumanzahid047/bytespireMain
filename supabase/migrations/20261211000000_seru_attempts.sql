-- SERU pack: mock tests, topic practice and mistakes reviews, kept apart from Life in the UK attempts.
create table public.seru_attempts (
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
create index seru_attempts_customer_idx on public.seru_attempts (customer_id, created_at desc);
alter table public.seru_attempts enable row level security;
create policy "own seru attempts" on public.seru_attempts
  for select to authenticated using (
    customer_id in (select id from public.customers where user_id = (select auth.uid()))
  );
