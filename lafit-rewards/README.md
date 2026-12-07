# Lafit Dealer Rewards
Next.js 14 + Supabase. Engine tested (`npm test`). UI/server actions written but NOT yet compiled or run — run `npm run build` first and fix any errors.
## Deploy
1. Supabase (Mumbai region): SQL Editor -> run `supabase/schema.sql`, then `supabase/migration2.sql`.
2. Settings > API: copy Project URL, anon key, service_role key.
3. Create admin: Auth > Users > Add user (email admin@dealers.lafit.in, password, auto-confirm). SQL: `insert into dealers(id,dealer_code,name,role) values('<that user id>','ADMIN','Admin','admin');`
4. Local: `cp .env.example .env.local`, fill values, `npm i && npm run build && npm run dev`. Log in with Dealer ID `ADMIN`.
5. In Admin > Settings set point value (₹/point) and min redemption; add rewards.
6. Push to GitHub -> vercel.com Import -> add the 3 env vars (service key as server-only) -> Deploy.
7. Vercel > Domains: add rewards.lafit.in; add the CNAME it shows at your DNS provider.
## Rules implemented
Credit on invoice date; negative balances allowed after reversals; redemption = credit note (value = points x rate at approval); reserve on request, deduct on approval; reversals are audited ledger adjustments.
