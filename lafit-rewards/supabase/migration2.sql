alter table redemptions add column credit_note_value numeric(14,2), add column credit_note_no text;
insert into settings values('min_redeem_points','null') on conflict do nothing; -- admin sets after launch
