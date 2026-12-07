import { redirect } from 'next/navigation';
import { userClient, me } from '@/lib/supabase';
import { balance } from '@/lib/engine.mjs';
import { toCfg, getSettings, signed } from '@/lib/recalc';
import { logout, requestRedeem } from './actions';
const inr = n => '₹' + Number(n).toLocaleString('en-IN');
export default async function Dash({ searchParams }) {
  const d = await me(); if (!d) redirect('/login'); if (d.role === 'admin') redirect('/admin');
  const u = userClient(); const [{ data: inv }, { data: led }, { data: red }, s] = await Promise.all([u.from('invoices').select().order('invoice_date', { ascending: false }), u.from('points_ledger').select(), u.from('redemptions').select().order('requested_at', { ascending: false }), getSettings(u)]);
  const cfg = toCfg(s), today = new Date().toISOString().slice(0, 10), month = today.slice(0, 7);
  const b = balance(led.map(l => ({ points: l.points, date: l.credit_date, expires: l.expires_on })), red.filter(r => r.status !== 'rejected').map(r => ({ points: r.points, date: (r.decided_at || r.requested_at).slice(0, 10), status: r.status })), today);
  const live = inv.filter(i => !i.cancelled).map(signed); const cum = live.reduce((x, i) => x + i.net, 0), mTotal = live.filter(i => i.date.startsWith(month)).reduce((x, i) => x + i.net, 0);
  const into = cum % cfg.slabSize, upcoming = led.filter(l => l.points > 0 && l.expires_on > today).sort((x, y) => x.expires_on.localeCompare(y.expires_on)).slice(0, 8);
  const pv = +s.point_value_inr > 0 ? +s.point_value_inr : null;
  return <><header><b>LAFIT REWARDS</b><form action={logout}><span>{d.name} ({d.dealer_code}) </span><button className="s">Sign out</button></form></header><main>
    {searchParams.msg && <div className="msg">{searchParams.msg}</div>}
    <div className="grid">{[['Available', b.available], ['Earned', b.earned], ['Redeemed', b.redeemed], ['Pending', b.pending], ['Expired', b.expired]].map(([k, v]) => <div className="card" key={k}><div className="k">{k} points</div><div className="v">{v}</div></div>)}</div>
    {pv && <p>Current value: {inr(b.available * pv)} ({inr(pv)}/point)</p>}
    <div className="card"><h3>Slab progress</h3>Cumulative eligible purchase {inr(cum)} · {inr(into)} of {inr(cfg.slabSize)} towards next {cfg.slabPoints} points<div className="bar"><i style={{ width: `${into / cfg.slabSize * 100}%` }} /></div></div>
    <div className="card"><h3>This month ({month})</h3>{inr(mTotal)} of {inr(cfg.bonusThreshold)} — {mTotal >= cfg.bonusThreshold ? `Bonus of ${cfg.bonusPoints} points earned` : `${inr(cfg.bonusThreshold - mTotal)} more to earn ${cfg.bonusPoints} bonus points`}<div className="bar"><i style={{ width: `${Math.min(100, Math.max(0, mTotal) / cfg.bonusThreshold * 100)}%` }} /></div></div>
    <div className="card"><h3>Upcoming expiries</h3>{b.expiringWithin30d > 0 && <p><b>{b.expiringWithin30d} points expire within 30 days.</b> Expiry is applied to the oldest points first.</p>}<table><tbody>{upcoming.map(l => <tr key={l.id}><td>{l.points} pts</td><td>credited {l.credit_date}</td><td>expires {l.expires_on}</td></tr>)}</tbody></table></div>
    <div className="card"><h3>Redeem for credit note</h3><form className="row" action={requestRedeem}><input name="points" type="number" min="1" placeholder="Points" required /><button>Request</button></form>
      <table><tbody>{red.map(r => <tr key={r.id}><td>{r.requested_at.slice(0, 10)}</td><td>{r.points} pts</td><td>{r.status}</td><td>{r.credit_note_no || ''}</td></tr>)}</tbody></table></div>
    <div className="card"><h3>Invoice history</h3><table><thead><tr><th>Date</th><th>No.</th><th>Type</th><th>Net (ex-GST)</th><th>Status</th></tr></thead><tbody>{inv.map(i => <tr key={i.id}><td>{i.invoice_date}</td><td>{i.invoice_no}</td><td>{i.kind}</td><td>{inr(i.net_amount)}</td><td>{i.cancelled ? 'Cancelled' : 'Counted'}</td></tr>)}</tbody></table></div></main></>; }
