-- Hide a question only when two different paying customers have open reports on it,
-- so one person (or an anonymous visitor) can't hide questions by reporting repeatedly.
create or replace view public.liuk_hidden_questions with (security_invoker = true) as
  select question_id from public.question_reports
  where resolved_at is null and customer_id is not null
  group by question_id having count(distinct customer_id) >= 2;
