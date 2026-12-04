-- English pack: AI speaking feedback attempts. The audio itself is not stored, only the
-- transcript and the feedback. Rows go when the customer is deleted (purge job).
create table public.english_speaking_attempts (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  task_id text not null check (char_length(task_id) <= 20),
  transcript text not null check (char_length(transcript) <= 20000),
  feedback jsonb not null,
  created_at timestamptz not null default now()
);
create index english_speaking_attempts_customer_idx on public.english_speaking_attempts (customer_id, created_at desc);
alter table public.english_speaking_attempts enable row level security;
create policy "own speaking attempts" on public.english_speaking_attempts
  for select to authenticated using (
    customer_id in (select id from public.customers where user_id = (select auth.uid()))
  );
