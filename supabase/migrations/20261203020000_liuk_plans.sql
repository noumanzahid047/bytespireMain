-- Plans: each entitlement carries the mock tests it adds and how many people it covers.
-- liuk_v1 (just me) and liuk_duo (me + partner) give access; liuk_partner is the partner's
-- access from a duo order; liuk_mocks10 is a top-up of extra mocks.
alter table public.entitlements
  add column mocks integer not null default 10 check (mocks >= 0),
  add column seats integer not null default 1 check (seats between 1 and 2),
  add column granted_by uuid references public.entitlements (id) on delete cascade;
create unique index entitlements_one_partner_idx on public.entitlements (granted_by) where granted_by is not null;
