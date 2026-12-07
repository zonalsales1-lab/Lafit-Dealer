-- Lafit Dealer Rewards: run in Supabase SQL editor. Nothing commercial is hard-coded: see settings/rewards.
create extension if not exists pgcrypto;
create table settings(key text primary key, value jsonb not null);
insert into settings values('slab_size','50000'),('slab_points','2'),('bonus_threshold','500000'),('bonus_points','50'),('expiry_months','12'),
 ('point_value_inr','null'); -- point->rupee rate intentionally NULL: admin must set it

create table dealers(id uuid primary key references auth.users on delete cascade, dealer_code text unique not null,
 name text not null, role text not null default 'dealer' check(role in('dealer','admin')), active boolean default true, created_at timestamptz default now());
create function is_admin() returns boolean language sql security definer stable as
 $$ select exists(select 1 from dealers where id=auth.uid() and role='admin' and active) $$;

create table invoices(id uuid primary key default gen_random_uuid(), dealer_id uuid not null references dealers,
 invoice_no text not null, kind text not null default 'invoice' check(kind in('invoice','credit_note')),
 invoice_date date not null, net_amount numeric(14,2) not null check(net_amount>0), -- ex-GST; credit_note is subtracted by the engine
 cancelled boolean default false, source text default 'manual', created_by uuid, created_at timestamptz default now(),
 unique(dealer_id, invoice_no, kind)); -- blocks duplicate uploads

create table points_ledger(id uuid primary key default gen_random_uuid(), dealer_id uuid not null references dealers,
 key text not null, type text not null check(type in('slab','bonus','adjustment')), points int not null,
 credit_date date not null, expires_on date, reason text, created_at timestamptz default now());
create index on points_ledger(dealer_id,key);

create table rewards(id uuid primary key default gen_random_uuid(), name text not null, points_cost int not null check(points_cost>0), active boolean default true);
create table redemptions(id uuid primary key default gen_random_uuid(), dealer_id uuid not null references dealers,
 reward_id uuid references rewards, points int not null check(points>0), status text not null default 'pending' check(status in('pending','approved','rejected')),
 requested_at timestamptz default now(), decided_at timestamptz, decided_by uuid, note text);
create table audit_log(id bigserial primary key, actor uuid, action text, entity text, entity_id text, before jsonb, after jsonb, at timestamptz default now());

-- audit trail on invoices
create function audit_invoice() returns trigger language plpgsql security definer as $$
begin insert into audit_log(actor,action,entity,entity_id,before,after) values(auth.uid(),tg_op,'invoice',coalesce(new.id,old.id)::text,to_jsonb(old),to_jsonb(new)); return coalesce(new,old); end $$;
create trigger t_audit after insert or update or delete on invoices for each row execute function audit_invoice();

-- RLS: dealers read only their own rows; all writes via admin or server (service role) only
alter table dealers enable row level security; alter table invoices enable row level security; alter table points_ledger enable row level security;
alter table redemptions enable row level security; alter table rewards enable row level security; alter table settings enable row level security; alter table audit_log enable row level security;
create policy d_self on dealers for select using(id=auth.uid() or is_admin());
create policy d_admin on dealers for all using(is_admin()) with check(is_admin());
create policy i_read on invoices for select using(dealer_id=auth.uid() or is_admin());
create policy i_admin on invoices for all using(is_admin()) with check(is_admin());
create policy l_read on points_ledger for select using(dealer_id=auth.uid() or is_admin());
create policy l_admin on points_ledger for all using(is_admin()) with check(is_admin());
create policy r_read on redemptions for select using(dealer_id=auth.uid() or is_admin());
create policy r_insert on redemptions for insert with check(dealer_id=auth.uid() and status='pending');
create policy r_admin on redemptions for update using(is_admin()) with check(is_admin());
create policy rw_read on rewards for select using(active or is_admin());
create policy rw_admin on rewards for all using(is_admin()) with check(is_admin());
create policy s_read on settings for select using(auth.uid() is not null);
create policy s_admin on settings for all using(is_admin()) with check(is_admin());
create policy a_admin on audit_log for select using(is_admin());
